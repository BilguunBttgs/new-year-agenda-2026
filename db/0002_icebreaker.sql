-- Icebreaker game (/meet) and its Lucky Draw (/admin). Applied by hand to the shared D1 `pinebaatars-production`,
-- same rules as 0000_new_year_resolution.sql:
--   npx wrangler d1 execute pinebaatars-production --remote --file db/0002_icebreaker.sql
-- Never run `wrangler d1 migrations apply` from this app: that database's d1_migrations belongs to the monorepo.

-- One row per pair of students who met. student_a < student_b, so a pair can exist only once whoever scanned.
-- Students of the same class are never written here (the API refuses them).
CREATE TABLE IF NOT EXISTS `newYearMeet` (
	`id` text PRIMARY KEY NOT NULL,
	`student_a` text NOT NULL,
	`student_b` text NOT NULL,
	`scanned_by` text NOT NULL,
	`created_at` integer NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `newYearMeet_pair_idx` ON `newYearMeet` (`student_a`, `student_b`);
CREATE INDEX IF NOT EXISTS `newYearMeet_student_b_idx` ON `newYearMeet` (`student_b`);

-- Lucky Draw results. status 'won' = took the prize, 'absent' = not in the room when drawn (skipped, out of the draw).
-- A student is drawn at most once; a prize has at most one winner.
CREATE TABLE IF NOT EXISTS `newYearDraw` (
	`id` text PRIMARY KEY NOT NULL,
	`prize` integer NOT NULL,
	`student_id` text NOT NULL,
	`status` text NOT NULL,
	`created_at` integer NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS `newYearDraw_student_idx` ON `newYearDraw` (`student_id`);
CREATE UNIQUE INDEX IF NOT EXISTS `newYearDraw_prize_won_idx` ON `newYearDraw` (`prize`) WHERE `status` = 'won';
