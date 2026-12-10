import { index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";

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

/** Owned by pinecone-ai-monorepo apps/pinebaatars/api: only the columns we read. Never write here. */
export const students = sqliteTable("students", {
  id: text("id").primaryKey(),
  classId: text("class_id"),
  phoneNumber: text("phone_number"),
  status: text("status").notNull(),
  updatedAt: integer("updated_at").notNull(),
});
