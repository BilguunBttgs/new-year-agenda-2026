-- Applied by hand to the shared D1 `pinebaatars-production`, same rules as 0000_new_year_resolution.sql:
--   npx wrangler d1 execute pinebaatars-production --remote --file db/0001_class_performance_vote.sql
-- student_id is the primary key: one vote per student, enforced by the database.
-- class is the voted class's name from lib/classes.ts (e.g. "4E", "Hop"), not a classes.id.
CREATE TABLE IF NOT EXISTS `classPerformanceVote` (
	`student_id` text PRIMARY KEY NOT NULL,
	`class` text NOT NULL,
	`created_at` integer NOT NULL
);
