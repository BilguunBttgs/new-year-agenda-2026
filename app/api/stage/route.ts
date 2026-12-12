import { currentStage } from "@/lib/server/stage";
import { getDb } from "@/lib/server/student";

/** `{ stage }`: what students see now. Public: every student page asks for it every few seconds. */
export async function GET() {
  return Response.json({ stage: await currentStage(getDb().db) }, { headers: { "cache-control": "no-store" } });
}
