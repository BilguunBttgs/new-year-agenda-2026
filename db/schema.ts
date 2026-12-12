import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

/** Ours: created by db/0000_new_year_resolution.sql. */
export const newYearResolution = sqliteTable(
  "newYearResolution",
  {
    id: text("id").primaryKey(),
    studentId: text("student_id").notNull(), // students.id
    resolution: text("resolution").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull(),
  },
  (t) => [index("newYearResolution_student_id_idx").on(t.studentId)],
);

/** Ours: created by db/0001_class_performance_vote.sql. One row per student (student_id is the key). */
export const classPerformanceVote = sqliteTable("classPerformanceVote", {
  studentId: text("student_id").primaryKey(), // students.id
  class: text("class").notNull(), // a VOTE_CLASSES name
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull(),
});

/** Ours: created by db/0002_icebreaker.sql. One row per pair of students who met; studentA < studentB. */
export const newYearMeet = sqliteTable(
  "newYearMeet",
  {
    id: text("id").primaryKey(),
    studentA: text("student_a").notNull(), // students.id
    studentB: text("student_b").notNull(), // students.id
    scannedBy: text("scanned_by").notNull(), // students.id of whoever scanned the other's QR
    createdAt: integer("created_at").notNull(), // ms
  },
  (t) => [uniqueIndex("newYearMeet_pair_idx").on(t.studentA, t.studentB), index("newYearMeet_student_b_idx").on(t.studentB)],
);

/** Ours: created by db/0002_icebreaker.sql. Lucky Draw results: 'won', or 'absent' (not in the room, skipped). */
export const newYearDraw = sqliteTable("newYearDraw", {
  id: text("id").primaryKey(),
  prize: integer("prize").notNull(), // 1..PRIZES
  studentId: text("student_id").notNull(), // students.id, unique: a student is drawn at most once
  status: text("status", { enum: ["won", "absent"] }).notNull(),
  createdAt: integer("created_at").notNull(), // ms
});

/** Ours: created by db/0003_stage.sql. Small settings the admin changes live; key 'stage' = what students see. */
export const newYearSetting = sqliteTable("newYearSetting", {
  key: text("key").primaryKey(),
  value: text("value").notNull(),
  updatedAt: integer("updated_at").notNull(), // ms
});

/** Owned by pinecone-ai-monorepo apps/pinebaatars/api: only the columns we read. Never write here. */
export const students = sqliteTable("students", {
  id: text("id").primaryKey(),
  classId: text("class_id"),
  firstName: text("first_name"),
  lastName: text("last_name"),
  phoneNumber: text("phone_number"),
  status: text("status").notNull(),
  updatedAt: integer("updated_at").notNull(),
});

/** Owned by the monorepo too: only the columns we read. Never write here. */
export const classes = sqliteTable("classes", {
  id: text("id").primaryKey(),
  className: text("class_name").notNull(),
});
