import { getCloudflareContext } from "@opennextjs/cloudflare";
import { same, sign } from "@/lib/server/sign";

// The admin page (/admin) is opened with ADMIN_CODE. A right code gets a signed 12-hour cookie; changing ADMIN_CODE
// or GAME_SECRET signs everyone out.
const COOKIE = "ny-admin";
const SESSION_MS = 12 * 60 * 60_000;

export const error = (status: number, code: string, extra: object = {}) => Response.json({ code, ...extra }, { status });

function secrets() {
  const { env } = getCloudflareContext();
  return env.GAME_SECRET && env.ADMIN_CODE ? { secret: env.GAME_SECRET, code: env.ADMIN_CODE, env } : null;
}

const sessionSig = (secret: string, code: string, exp: string) => sign(secret, `admin|${exp}|${code}`);

/** Checks a sign-in try. Answers the Set-Cookie value for a right code, or why not. */
export async function signIn(req: Request, tried: string): Promise<{ cookie: string } | { status: number; code: string }> {
  const s = secrets();
  if (!s) return { status: 503, code: "not_configured" };
  const ip = req.headers.get("cf-connecting-ip") ?? "local";
  const limit = await s.env.ADMIN_LOGIN_LIMIT?.limit({ key: `admin-login:${ip}` }).catch(() => ({ success: true }));
  if (limit && !limit.success) return { status: 429, code: "too_many" };
  // compare signatures, not the raw strings, so the check takes the same time whatever the length
  if (!same(await sign(s.secret, `code|${tried.trim()}`), await sign(s.secret, `code|${s.code}`))) return { status: 401, code: "wrong_code" };

  const exp = Math.floor((Date.now() + SESSION_MS) / 1000).toString(36);
  const secure = new URL(req.url).protocol === "https:" ? "; Secure" : "";
  return { cookie: `${COOKIE}=${exp}.${await sessionSig(s.secret, s.code, exp)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_MS / 1000}${secure}` };
}

export const signOutCookie = `${COOKIE}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`;

/** true when the request carries a valid admin session. */
export async function isAdmin(req: Request) {
  const s = secrets();
  const value = req.headers.get("cookie")?.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`))?.[1];
  if (!s || !value) return false;
  const [exp, sig] = value.split(".");
  if (!exp || !sig || parseInt(exp, 36) * 1000 < Date.now()) return false;
  return same(sig, await sessionSig(s.secret, s.code, exp));
}
