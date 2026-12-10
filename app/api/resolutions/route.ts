import { desc, eq } from "drizzle-orm";
import { newYearResolution } from "@/db/schema";
import { getDb, studentFrom } from "@/lib/server/student";

const MAX = 500;
const error = (status: number, code: string) => Response.json({ code }, { status });

/** The signed-in student's resolutions, newest first. */
export async function GET(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  const { db } = getDb();
  const rows = await db
    .select({ id: newYearResolution.id, resolution: newYearResolution.resolution, createdAt: newYearResolution.createdAt })
    .from(newYearResolution)
    .where(eq(newYearResolution.studentId, me.id))
    .orderBy(desc(newYearResolution.createdAt));
  return Response.json(rows);
}

/** Adds a resolution: `{ resolution: string }`. */
export async function POST(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return error(me.status, me.status === 401 ? "sign_in_required" : "not_a_student");
  if (me.readOnly) return error(403, "read_only");
  const body = await req.json().catch(() => null);
  const resolution = typeof body?.resolution === "string" ? body.resolution.trim() : "";
  if (!resolution || resolution.length > MAX) return error(400, "resolution_invalid");

  const now = new Date();
  const row = { id: crypto.randomUUID(), studentId: me.id, resolution, createdAt: now, updatedAt: now };
  await getDb().db.insert(newYearResolution).values(row);
  return Response.json({ id: row.id, resolution, createdAt: now }, { status: 201 });
}
