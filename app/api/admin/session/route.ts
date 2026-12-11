import { error, signIn, signOutCookie } from "@/lib/server/admin";

/** Opens the admin page: `{ code }`. Sets the admin cookie on a right code. */
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.slice(0, 200) : "";
  if (!code.trim()) return error(400, "wrong_code");
  const res = await signIn(req, code);
  if ("status" in res) return error(res.status, res.code);
  return new Response(null, { status: 204, headers: { "set-cookie": res.cookie } });
}

/** Signs the admin out. */
export async function DELETE() {
  return new Response(null, { status: 204, headers: { "set-cookie": signOutCookie } });
}
