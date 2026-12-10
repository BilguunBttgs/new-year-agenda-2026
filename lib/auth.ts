// Pinecone Auth, student SMS sign-in. The browser keeps the 90-day session token in localStorage.
// Only origins listed in the auth service's APP_ORIGINS get answers (localhost gets 403):
// point NEXT_PUBLIC_AUTH_ORIGIN at a local pinecone-auth when developing.
const AUTH = process.env.NEXT_PUBLIC_AUTH_ORIGIN ?? "https://auth.pinecone.mn";
const APP = process.env.NEXT_PUBLIC_AUTH_APP ?? "student-web";
const KEY = "pinecone-session";

export class AuthError extends Error {
  constructor(public code: string, public triesLeft?: number) {
    super(code);
  }
}

async function post(path: string, body: object) {
  const res = await fetch(AUTH + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  }).catch(() => null);
  const data = await res?.json().catch(() => ({}));
  if (!res?.ok) throw new AuthError(String(data?.code ?? data?.error ?? (res ? res.status : "network")), data?.triesLeft);
  return data;
}

export const sessionToken = () => localStorage.getItem(KEY);

export const sendCode = (phone: string) => post("/auth/signin/sms/start", { phone });

export async function verifyCode(phone: string, code: string) {
  const { token } = await post("/auth/signin/sms/verify", { phone, code, app: APP, device: navigator.userAgent.slice(0, 120) });
  localStorage.setItem(KEY, token);
}

/** true only when the auth service confirms the stored session; an ended one is forgotten. */
export async function checkSession() {
  const token = sessionToken();
  if (!token) return false;
  const res = await fetch(AUTH + "/auth/session", { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  if (res?.status === 401) localStorage.removeItem(KEY);
  return !!res?.ok;
}

/** fetch() to this app's API with a fresh 5-minute token. Never sends `Bearer null`: no token, no header. */
export async function apiFetch(path: string, init: RequestInit = {}) {
  const session = sessionToken();
  const res = session ? await fetch(AUTH + "/auth/session/token", { headers: { authorization: `Bearer ${session}` } }).catch(() => null) : null;
  if (res?.status === 401) localStorage.removeItem(KEY);
  const token = res?.ok ? (await res.json()).token : null;
  const headers = new Headers(init.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  return fetch(path, { ...init, headers });
}
