import { eq } from "drizzle-orm";
import { newYearSetting } from "@/db/schema";
import { DEFAULT_STAGE, isStage, type Stage } from "@/lib/stage";
import type { getDb } from "@/lib/server/student";

type Db = ReturnType<typeof getDb>["db"];

/** The stage students see now. Falls back to the agenda if it can't be read (e.g. db/0003_stage.sql not applied). */
export async function currentStage(db: Db): Promise<Stage> {
  const row = await db
    .select({ value: newYearSetting.value })
    .from(newYearSetting)
    .where(eq(newYearSetting.key, "stage"))
    .get()
    .catch(() => null);
  return isStage(row?.value) ? row.value : DEFAULT_STAGE;
}

export async function setStage(db: Db, stage: Stage) {
  const now = Date.now();
  await db
    .insert(newYearSetting)
    .values({ key: "stage", value: stage, updatedAt: now })
    .onConflictDoUpdate({ target: newYearSetting.key, set: { value: stage, updatedAt: now } })
    .run();
}
