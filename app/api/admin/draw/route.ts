import { and, eq, sql } from "drizzle-orm";
import { newYearDraw } from "@/db/schema";
import { PRIZES } from "@/lib/game";
import { error, isAdmin } from "@/lib/server/admin";
import { drawState, forBrowser, publicDrawState } from "@/lib/server/meet";
import { getDb } from "@/lib/server/student";

const NO_STORE = { "cache-control": "no-store" };
const json = (data: object, status = 200) => Response.json(data, { status, headers: NO_STORE });

/** The draw as the admin page sees it (isAdmin already proved GAME_SECRET is set). */
async function answer(status = 200) {
  const { db, env } = getDb();
  return json(await publicDrawState(env.GAME_SECRET!, await drawState(db)), status);
}

/** Game numbers, the students in the draw, and the draw so far (DrawState). */
export async function GET(req: Request) {
  if (!(await isAdmin(req))) return error(401, "admin_required");
  return answer();
}

/**
 * Draws the winner of `{ prize }` from everyone in the draw, at random, here on the server (the page only animates
 * the wheel to it). Answers `{ draw, pool }`: the saved draw and the pool it was picked from, in wheel order.
 */
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return error(401, "admin_required");
  const body = await req.json().catch(() => null);
  const prize = Number(body?.prize);
  if (!Number.isInteger(prize) || prize < 1 || prize > PRIZES) return error(400, "prize_invalid");

  const { db, env } = getDb();
  const secret = env.GAME_SECRET!;
  const { pool, draws } = await drawState(db);
  if (draws.some((d) => d.prize === prize && d.status === "won")) return error(409, "already_drawn");
  if (!pool.length) return error(409, "pool_empty");

  const pick = pool[crypto.getRandomValues(new Uint32Array(1))[0] % pool.length];
  const draw = { id: crypto.randomUUID(), prize, studentId: pick.id, status: "won" as const, createdAt: Date.now() };
  // the unique indexes turn a double click (same prize twice, same student twice) into "no row"
  const res = await db.insert(newYearDraw).values(draw).onConflictDoNothing().run();
  if (!res.meta.changes) return error(409, "already_drawn");
  const [person, wheel] = await Promise.all([forBrowser(secret, pick), Promise.all(pool.map((p) => forBrowser(secret, p)))]);
  return json({ draw: { id: draw.id, prize, status: draw.status, person }, pool: wheel }, 201);
}

/** The winner wasn't in the room: `{ id }` becomes 'absent', freeing the prize for another spin. */
export async function PATCH(req: Request) {
  if (!(await isAdmin(req))) return error(401, "admin_required");
  const body = await req.json().catch(() => null);
  if (typeof body?.id !== "string") return error(400, "draw_invalid");
  const { db } = getDb();
  await db.update(newYearDraw).set({ status: "absent" }).where(and(eq(newYearDraw.id, body.id), eq(newYearDraw.status, "won"))).run();
  return answer();
}

/** Clears the whole draw (after a test run). Meetings are kept. */
export async function DELETE(req: Request) {
  if (!(await isAdmin(req))) return error(401, "admin_required");
  const { db } = getDb();
  await db.run(sql`DELETE FROM newYearDraw`);
  return answer();
}
