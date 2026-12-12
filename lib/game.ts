// Icebreaker game: meet GOAL students from other classes. Each meeting is one QR scan and counts for both,
// then both wait LOCK_MS before their next one. Everyone who reaches GOAL is in the Lucky Draw for PRIZES prizes.
export const GOAL = 7;
export const LOCK_MS = 2 * 60_000;
export const PRIZES = 4;

/** id: a stand-in key (lib/server/sign.ts publicKey), never the students.id itself. */
export type Person = { id: string; name: string; className: string | null };
export type Friend = Person & { at: number };
/**
 * GET /api/meet. lockMs: time left before the next meeting (0 = free). token: this student's QR, changes every 30 s;
 * tokenMs: how long the server still accepts it.
 */
export type MeetState = { me: Person; friends: Friend[]; lockMs: number; token: string; tokenMs: number };
/** POST /api/meet answers MeetState & { met } on success, MeetRefusal otherwise. */
export type MeetRefusal = { code: string; name?: string; lockMs?: number };

export type Draw = { id: string; prize: number; status: "won" | "absent"; person: Person };
/** GET /api/admin/draw. pool: students in the draw now (reached GOAL, not drawn yet), in wheel order. */
export type DrawState = { playing: number; done: number; pool: Person[]; draws: Draw[] };

/** "Б.Тэмүүлэн": the usual Mongolian short form, last name's initial then first name. */
export function shortName(first: string | null, last: string | null) {
  const f = first?.trim() ?? "";
  const l = last?.trim() ?? "";
  if (!f) return l || "Student";
  return l ? `${l[0]}.${f}` : f;
}

/** First letter of the first name, for avatars. */
export const initial = (name: string) => (name.split(".").pop() ?? name).trim().charAt(0).toUpperCase();

const TOKEN = /^[\w-]{40,240}$/;

/** The game token in a scanned QR: a …/meet?c=<token> link (so a phone's own camera app works too) or the bare token. */
export function tokenFrom(text: string): string | null {
  const raw = text.trim();
  if (TOKEN.test(raw)) return raw;
  try {
    const url = new URL(raw);
    const c = url.searchParams.get("c");
    return url.pathname.endsWith("/meet") && c && TOKEN.test(c) ? c : null;
  } catch {
    return null;
  }
}

/** 95000 → "1:35". */
export function clock(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
