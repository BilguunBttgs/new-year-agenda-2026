import { getCloudflareContext } from "@opennextjs/cloudflare";
import { and, desc, eq, notInArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/d1";
import { createRemoteJWKSet, jwtVerify } from "jose";
import { students } from "@/db/schema";

export function getDb() {
  const { env } = getCloudflareContext();
  return { db: drizzle(env.DB), env };
}

// Same rules as pinebaatars-api (@org/hub-auth + hubStudentId): an ES256 token for `student-web`, a student role
// with `student.self`; the token's studentId counts only when it is a row here, else the phone finds the student.
const STUDENT_ROLES = ["student", "new", "graduate"];
const GONE = ["ARCHIVED", "DROPOUT"];
let jwks: ReturnType<typeof createRemoteJWKSet> | undefined; // cached per isolate

type Claims = { role?: string | null; permissions?: string[]; phone?: string; readOnly?: boolean; azp?: string; records?: { studentId?: string } };

/** The signed-in student, or why not. */
export async function studentFrom(req: Request): Promise<{ id: string; classId: string | null; readOnly: boolean } | { status: 401 | 403 }> {
  const { db, env } = getDb();
  // `next dev` only (Pinecone Auth refuses localhost): lib/auth.ts sends the students.id picked with ?as=<id>.
  const devHeader = process.env.NODE_ENV === "development" ? req.headers.get("x-dev-student") : null;
  const devId = devHeader && decodeURIComponent(devHeader);
  if (devId) {
    const row = await db.select({ id: students.id, classId: students.classId }).from(students).where(eq(students.id, devId)).get();
    return row ? { ...row, readOnly: false } : { status: 403 };
  }

  const token = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
  if (!token) return { status: 401 };
  jwks ??= createRemoteJWKSet(new URL(env.AUTH_JWKS_URL));
  const claims = await jwtVerify<Claims>(token, jwks, { issuer: env.AUTH_ISSUER, algorithms: ["ES256"] })
    .then((r) => r.payload)
    .catch(() => null);
  if (!claims || claims.azp !== "student-web") return { status: 401 };
  if (!STUDENT_ROLES.includes(claims.role ?? "") || !claims.permissions?.includes("student.self")) return { status: 403 };

  const claimed = claims.records?.studentId;
  const row =
    (claimed && (await db.select({ id: students.id, classId: students.classId }).from(students).where(eq(students.id, claimed)).get())) ||
    (claims.phone &&
      (await db
        .select({ id: students.id, classId: students.classId })
        .from(students)
        .where(and(eq(students.phoneNumber, claims.phone), notInArray(students.status, GONE)))
        .orderBy(desc(students.updatedAt))
        .get()));
  return row ? { id: row.id, classId: row.classId, readOnly: claims.readOnly === true } : { status: 403 };
}
