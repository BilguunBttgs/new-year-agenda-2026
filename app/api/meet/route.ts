import { getDb, studentFrom } from "@/lib/server/student";
import { findStudent, forBrowser, meetState, recordMeeting } from "@/lib/server/meet";
import { readMeetToken } from "@/lib/server/sign";
import { currentStage } from "@/lib/server/stage";

const error = (status: number, code: string, extra: object = {}) => Response.json({ code, ...extra }, { status });
const NO_STORE = { "cache-control": "no-store" };

/** The signed-in student's game: their friends, lock time and current QR token (MeetState). */
export async function GET(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  const { db, env } = getDb();
  if (!env.GAME_SECRET) return error(503, "not_configured");
  return Response.json(await meetState(db, env.GAME_SECRET, me.id, Date.now()), { headers: NO_STORE });
}

/** Records a meeting from a scanned QR: `{ token }`. Answers MeetState & { met }, or a MeetRefusal. */
export async function POST(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  if (me.readOnly) return error(403, "read_only");
  const { db, env } = getDb();
  if (!env.GAME_SECRET) return error(503, "not_configured");
  // meetings count only while the host has the game on: the Lucky Draw pool stops growing when it ends
  if ((await currentStage(db)) !== "meet") return error(423, "game_closed");

  const body = await req.json().catch(() => null);
  const now = Date.now();
  const read = typeof body?.token === "string" && body.token.length < 300 ? await readMeetToken(env.GAME_SECRET, body.token, now) : "invalid";
  if (read === "invalid") return error(400, "qr_invalid");
  if (read === "expired") return error(410, "qr_expired");
  if (read.studentId === me.id) return error(400, "self");

  const other = await findStudent(db, read.studentId);
  if (!other) return error(400, "qr_invalid");
  if (me.classId && other.classId === me.classId) return error(409, "same_class", { name: other.name });

  const refused = await recordMeeting(db, me.id, other, now);
  if (refused) return error(refused.code === "already_met" ? 409 : 429, refused.code, refused);
  const met = await forBrowser(env.GAME_SECRET, { id: other.id, name: other.name, className: other.className });
  return Response.json({ ...(await meetState(db, env.GAME_SECRET, me.id, now)), met }, { status: 201, headers: NO_STORE });
}
