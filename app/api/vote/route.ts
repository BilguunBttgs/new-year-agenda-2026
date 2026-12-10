import { eq } from "drizzle-orm";
import { classPerformanceVote } from "@/db/schema";
import { VOTE_CLASSES, voteClassOf } from "@/lib/classes";
import { getDb, studentFrom } from "@/lib/server/student";

const error = (status: number, code: string) => Response.json({ code }, { status });

/** `{ myClass, voted }`: the student's own vote class (can't vote for it) and their vote, if any. Never the results. */
export async function GET(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  const row = await getDb()
    .db.select({ class: classPerformanceVote.class })
    .from(classPerformanceVote)
    .where(eq(classPerformanceVote.studentId, me.id))
    .get();
  return Response.json({ myClass: voteClassOf(me.classId), voted: row?.class ?? null });
}

/** Casts the student's one vote: `{ class: "4E" }`. */
export async function POST(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  if (me.readOnly) return error(403, "read_only");
  const body = await req.json().catch(() => null);
  const pick = VOTE_CLASSES.find((c) => c.name === body?.class)?.name;
  if (!pick) return error(400, "class_invalid");
  if (pick === voteClassOf(me.classId)) return error(403, "own_class");

  // student_id is the primary key, so a second vote (even a racing one) is ignored by the database
  const res = await getDb()
    .db.insert(classPerformanceVote)
    .values({ studentId: me.id, class: pick, createdAt: new Date() })
    .onConflictDoNothing()
    .run();
  if (!res.meta.changes) return error(409, "already_voted");
  return Response.json({ voted: pick }, { status: 201 });
}
