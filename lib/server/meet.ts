import { sql } from "drizzle-orm";
import { GOAL, LOCK_MS, shortName, type Draw, type DrawState, type MeetRefusal, type MeetState, type Person } from "@/lib/game";
import { meetToken, publicKey } from "@/lib/server/sign";
import type { getDb } from "@/lib/server/student";

type Db = ReturnType<typeof getDb>["db"];
type PersonRow = { id: string; first_name: string | null; last_name: string | null; class_name: string | null };

/** A student as the server knows them: `id` is the real students.id. Never send one to a browser as is. */
const person = (r: PersonRow): Person => ({ id: r.id, name: shortName(r.first_name, r.last_name), className: r.class_name });

/** The same student with the stand-in key, for a browser. */
export const forBrowser = async <T extends Person>(secret: string, p: T): Promise<T> => ({ ...p, id: await publicKey(secret, p.id) });

/** A student with their class, or null when there's no such student. */
export async function findStudent(db: Db, id: string) {
  const row = await db.get<PersonRow & { class_id: string | null }>(sql`
    SELECT s.id, s.first_name, s.last_name, s.class_id, c.class_name
    FROM students s LEFT JOIN classes c ON c.id = s.class_id
    WHERE s.id = ${id}`);
  return row ? { ...person(row), classId: row.class_id } : null;
}

/** Everything the game page shows for one student. */
export async function meetState(db: Db, secret: string, studentId: string, now: number): Promise<MeetState> {
  const [me, rows, { token, expiresAt }] = await Promise.all([
    findStudent(db, studentId),
    db.all<PersonRow & { friend_id: string; at: number }>(sql`
      SELECT f.friend_id, f.at, s.first_name, s.last_name, c.class_name
      FROM (
        SELECT CASE WHEN student_a = ${studentId} THEN student_b ELSE student_a END AS friend_id, created_at AS at
        FROM newYearMeet WHERE student_a = ${studentId} OR student_b = ${studentId}
      ) f
      LEFT JOIN students s ON s.id = f.friend_id
      LEFT JOIN classes c ON c.id = s.class_id
      ORDER BY f.at`),
    meetToken(secret, studentId, now),
  ]);
  const friends = await Promise.all(rows.map((f) => forBrowser(secret, { ...person({ ...f, id: f.friend_id }), at: f.at })));
  const last = friends.at(-1)?.at ?? 0;
  return {
    me: await forBrowser(secret, me ? { id: me.id, name: me.name, className: me.className } : { id: studentId, name: "You", className: null }),
    friends,
    lockMs: Math.max(0, last + LOCK_MS - now),
    token,
    tokenMs: expiresAt - now,
  };
}

/** Why `me` and `other` can't be recorded as a meeting now, or null if they can. */
async function refusal(db: Db, me: string, other: { id: string; name: string }, now: number): Promise<MeetRefusal | null> {
  const rows = await db.all<{ student_a: string; student_b: string; created_at: number }>(sql`
    SELECT student_a, student_b, created_at FROM newYearMeet
    WHERE student_a IN (${me}, ${other.id}) OR student_b IN (${me}, ${other.id})`);
  if (rows.some((r) => (r.student_a === me && r.student_b === other.id) || (r.student_a === other.id && r.student_b === me)))
    return { code: "already_met", name: other.name };
  const lastOf = (id: string) => Math.max(0, ...rows.filter((r) => r.student_a === id || r.student_b === id).map((r) => r.created_at));
  const mine = lastOf(me) + LOCK_MS - now;
  if (mine > 0) return { code: "locked_me", lockMs: mine };
  const theirs = lastOf(other.id) + LOCK_MS - now;
  if (theirs > 0) return { code: "locked_them", name: other.name, lockMs: theirs };
  return null;
}

/**
 * Records that `me` met `other` (already checked: real student, other class). One statement, so two scans racing
 * for the same person can't both get in: it writes only if the pair is new and neither had a meeting in LOCK_MS.
 */
export async function recordMeeting(db: Db, me: string, other: { id: string; name: string }, now: number): Promise<MeetRefusal | null> {
  const before = await refusal(db, me, other, now);
  if (before) return before;
  const [a, b] = me < other.id ? [me, other.id] : [other.id, me];
  const res = await db.run(sql`
    INSERT OR IGNORE INTO newYearMeet (id, student_a, student_b, scanned_by, created_at)
    SELECT ${crypto.randomUUID()}, ${a}, ${b}, ${me}, ${now}
    WHERE NOT EXISTS (
      SELECT 1 FROM newYearMeet
      WHERE created_at > ${now - LOCK_MS} AND (student_a IN (${a}, ${b}) OR student_b IN (${a}, ${b}))
    )`);
  if (res.meta.changes) return null;
  return (await refusal(db, me, other, now)) ?? { code: "locked_them", name: other.name, lockMs: LOCK_MS };
}

/** Stable pseudo-random order, so the wheel doesn't reshuffle on every refresh and classmates don't sit together. */
function wheelOrder(id: string) {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** The game and the draw with real students.id (server only; see publicDrawState). */
export async function drawState(db: Db): Promise<DrawState> {
  const counts = sql`
    SELECT sid, COUNT(*) AS n FROM (SELECT student_a AS sid FROM newYearMeet UNION ALL SELECT student_b FROM newYearMeet)
    GROUP BY sid`;
  const [stats, pool, draws] = await Promise.all([
    db.get<{ playing: number; done: number }>(sql`
      SELECT COUNT(*) AS playing, COALESCE(SUM(n >= ${GOAL}), 0) AS done FROM (${counts})`),
    db.all<PersonRow>(sql`
      SELECT s.id, s.first_name, s.last_name, c.class_name
      FROM (${counts}) k
      JOIN students s ON s.id = k.sid
      LEFT JOIN classes c ON c.id = s.class_id
      WHERE k.n >= ${GOAL} AND s.id NOT IN (SELECT student_id FROM newYearDraw)`),
    db.all<PersonRow & { draw_id: string; prize: number; draw_status: Draw["status"]; student_id: string }>(sql`
      SELECT d.id AS draw_id, d.prize, d.status AS draw_status, d.student_id, s.first_name, s.last_name, c.class_name
      FROM newYearDraw d
      LEFT JOIN students s ON s.id = d.student_id
      LEFT JOIN classes c ON c.id = s.class_id
      ORDER BY d.created_at`),
  ]);
  return {
    playing: stats?.playing ?? 0,
    done: stats?.done ?? 0,
    pool: pool.map(person).sort((x, y) => wheelOrder(x.id) - wheelOrder(y.id)),
    draws: draws.map((d) => ({ id: d.draw_id, prize: d.prize, status: d.draw_status, person: person({ ...d, id: d.student_id }) })),
  };
}

/** DrawState for the admin page: students by their stand-in keys. */
export async function publicDrawState(secret: string, state: DrawState): Promise<DrawState> {
  const [pool, draws] = await Promise.all([
    Promise.all(state.pool.map((p) => forBrowser(secret, p))),
    Promise.all(state.draws.map(async (d) => ({ ...d, person: await forBrowser(secret, d.person) }))),
  ]);
  return { ...state, pool, draws };
}
