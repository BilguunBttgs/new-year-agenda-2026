// Crypto for the icebreaker game, all keyed by GAME_SECRET:
// - QR tokens: AES-GCM encrypted, because some students.id are national register numbers ("СЮ01313017", with the
//   birth date in them) and a QR can be read by anyone's camera app.
// - public keys: what phones get instead of students.id.
// - signatures: the admin session cookie.
const encoder = new TextEncoder();
const hmacKeys = new Map<string, Promise<CryptoKey>>();
const aesKeys = new Map<string, Promise<CryptoKey>>();

function hmacKey(secret: string) {
  let k = hmacKeys.get(secret);
  if (!k) {
    k = crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
    hmacKeys.set(secret, k);
  }
  return k;
}

function aesKey(secret: string) {
  let k = aesKeys.get(secret);
  if (!k) {
    k = crypto.subtle
      .digest("SHA-256", encoder.encode(`aes|${secret}`))
      .then((raw) => crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]));
    aesKeys.set(secret, k);
  }
  return k;
}

const hmac = async (secret: string, message: string) =>
  new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), encoder.encode(message)));

const base64url = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const fromBase64url = (text: string) => Uint8Array.from(atob(text.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

/** 128-bit signature of `message`, base64url (22 characters). */
export const sign = async (secret: string, message: string) => base64url((await hmac(secret, message)).slice(0, 16));

/** Stable stand-in for a students.id in everything sent to a browser. */
export const publicKey = (secret: string, studentId: string) => sign(secret, `person|${studentId}`);

/** Compares two strings without leaking where they differ. */
export function same(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const WINDOW_MS = 30_000;

/**
 * A student's QR token: their id and an expiry, encrypted. It stays the same for 30 s (so polling doesn't redraw the
 * QR) and is accepted for 60–90 s, so an old screenshot passed around stops working within a minute and a half.
 */
export async function meetToken(secret: string, studentId: string, now: number) {
  const expiresAt = Math.ceil((now + 2 * WINDOW_MS) / WINDOW_MS) * WINDOW_MS;
  const plain = `${(expiresAt / 1000).toString(36)}|${studentId}`;
  // IV from the content: one token per student per window. A repeat IV only ever repeats the very same token.
  const iv = (await hmac(secret, `iv|${plain}`)).slice(0, 12);
  const sealed = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret), encoder.encode(plain)));
  const token = new Uint8Array(iv.length + sealed.length);
  token.set(iv);
  token.set(sealed, iv.length);
  return { token: base64url(token), expiresAt };
}

export async function readMeetToken(secret: string, token: string, now: number): Promise<{ studentId: string } | "invalid" | "expired"> {
  try {
    const bytes = fromBase64url(token);
    const opened = await crypto.subtle.decrypt({ name: "AES-GCM", iv: bytes.slice(0, 12) }, await aesKey(secret), bytes.slice(12));
    const plain = new TextDecoder("utf-8", { fatal: true }).decode(opened);
    const bar = plain.indexOf("|");
    const expiresAt = parseInt(plain.slice(0, bar), 36) * 1000;
    const studentId = plain.slice(bar + 1);
    if (bar < 1 || !studentId || !Number.isFinite(expiresAt)) return "invalid";
    return expiresAt < now ? "expired" : { studentId };
  } catch {
    return "invalid"; // not base64, too short, or not ours (decryption checks the tag)
  }
}
