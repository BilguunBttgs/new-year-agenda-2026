// Pinecone Auth, student SMS sign-in. The browser keeps the 90-day session token in localStorage.
// Only origins listed in the auth service's APP_ORIGINS get answers (localhost gets 403):
// point NEXT_PUBLIC_AUTH_ORIGIN at a local pinecone-auth when developing.
const AUTH = process.env.NEXT_PUBLIC_AUTH_ORIGIN ?? "https://auth.pinecone.mn";
const APP = process.env.NEXT_PUBLIC_AUTH_APP ?? "student-web";
const KEY = "pinecone-session";

/** code: the auth service's answer (wrong_code, code_expired, too_many, sms_failed, bad_phone…) or "network". */
export class AuthError extends Error {
  constructor(public code: string, public triesLeft?: number, public retryAfter?: number) {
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
  if (!res?.ok) throw new AuthError(String(data?.code ?? data?.error ?? (res ? res.status : "network")), data?.triesLeft, data?.retryAfter);
  return data;
}

export const sessionToken = () => localStorage.getItem(KEY);

export const sendCode = (phone: string) => post("/auth/signin/sms/start", { phone });

export async function verifyCode(phone: string, code: string) {
  const { token } = await post("/auth/signin/sms/verify", { phone, code, app: APP, device: navigator.userAgent.slice(0, 120) });
  localStorage.setItem(KEY, token);
}

const DEV_KEY = "dev-student";

/**
 * `next dev` only, because Pinecone Auth refuses localhost: the students.id this tab plays as, picked with ?as=<id>
 * (one tab per student; see db/dev-seed.sql). The API trusts it only under `next dev`. Always null in production.
 */
export function devStudent() {
  if (process.env.NODE_ENV !== "development" || typeof window === "undefined") return null;
  const as = new URLSearchParams(location.search).get("as");
  if (as) sessionStorage.setItem(DEV_KEY, as);
  return sessionStorage.getItem(DEV_KEY);
}

/** true when there's a session the auth service doesn't refuse; an ended one is forgotten. */
export async function checkSession() {
  if (devStudent()) return true;
  const token = sessionToken();
  if (!token) return false;
  const res = await fetch(AUTH + "/auth/session", { headers: { authorization: `Bearer ${token}` } }).catch(() => null);
  if (res?.status === 401) localStorage.removeItem(KEY);
  // no answer (weak Wi-Fi): keep the student in; asking them to sign in again would fail the same way
  return res ? res.ok : true;
}

// The 5-minute API token is reused until 30 s before it ends: pages that poll (the icebreaker game) would otherwise
// ask the auth service for a new one on every call.
let apiToken: { token: string; until: number } | null = null;

/** When a JWT ends (ms), from its `exp`; a minute from now if it can't be read. */
function tokenEnd(jwt: string) {
  try {
    return JSON.parse(atob(jwt.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))).exp * 1000;
  } catch {
    return Date.now() + 60_000;
  }
}

async function freshToken(): Promise<string | null> {
  if (apiToken && apiToken.until > Date.now()) return apiToken.token;
  const session = sessionToken();
  const res = session ? await fetch(AUTH + "/auth/session/token", { headers: { authorization: `Bearer ${session}` } }).catch(() => null) : null;
  if (res?.status === 401) localStorage.removeItem(KEY);
  const token: string | null = res?.ok ? (await res.json()).token : null;
  apiToken = token ? { token, until: tokenEnd(token) - 30_000 } : null;
  return token;
}

/** fetch() to this app's API with a valid 5-minute token. Never sends `Bearer null`: no token, no header. */
export async function apiFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const headers = new Headers(init.headers);
  const dev = devStudent();
  if (dev) {
    headers.set("x-dev-student", encodeURIComponent(dev)); // headers are ASCII; some ids are Cyrillic
    return fetch(path, { ...init, headers });
  }
  const reused = !!apiToken && apiToken.until > Date.now();
  const token = await freshToken();
  if (token) headers.set("authorization", `Bearer ${token}`);
  const res = await fetch(path, { ...init, headers });
  if (res.status !== 401 || !reused) return res;
  apiToken = null; // the reused token was refused (clock skew, ended session): try once with a new one
  return apiFetch(path, init);
}

/** Forgets this phone's sign-in (e.g. someone used a number that isn't on the student list) and starts over. */
export function signOut() {
  localStorage.removeItem(KEY);
  apiToken = null;
  try {
    sessionStorage.removeItem(DEV_KEY);
  } catch {}
  // a full reload, not router.push: it also drops what this tab remembered about the previous student
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  window.location.assign("/");
}
