import { studentFrom } from "@/lib/server/student";

/** 200 when the signed-in phone number belongs to a student; 403 not_a_student when it doesn't (wrong number). */
export async function GET(req: Request) {
  const me = await studentFrom(req);
  if ("status" in me) return Response.json({ code: me.status === 401 ? "sign_in_required" : "not_a_student" }, { status: me.status });
  return Response.json({ ok: true }, { headers: { "cache-control": "no-store" } });
}
