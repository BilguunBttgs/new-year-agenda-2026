import { isStage } from "@/lib/stage";
import { error, isAdmin } from "@/lib/server/admin";
import { setStage } from "@/lib/server/stage";
import { getDb } from "@/lib/server/student";

/** Switches what students see: `{ stage }`. Their phones follow within a few seconds. */
export async function POST(req: Request) {
  if (!(await isAdmin(req))) return error(401, "admin_required");
  const body = await req.json().catch(() => null);
  if (!isStage(body?.stage)) return error(400, "stage_invalid");
  await setStage(getDb().db, body.stage);
  return Response.json({ stage: body.stage }, { headers: { "cache-control": "no-store" } });
}
