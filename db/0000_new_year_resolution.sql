-- Applied by hand to the shared D1 `pinebaatars-production` (owned by pinecone-ai-monorepo apps/pinebaatars/api):
--   npx wrangler d1 execute pinebaatars-production --remote --file db/0000_new_year_resolution.sql
-- Never run `wrangler d1 migrations apply` from this app: that database's d1_migrations belongs to the monorepo.
-- student_id points at students.id without a FOREIGN KEY, like every other student table there:
-- the monorepo rebuilds tables in its migrations, and a constraint would block or cascade through that.
CREATE TABLE IF NOT EXISTS `newYearResolution` (
	`id` text PRIMARY KEY NOT NULL,
	`student_id` text NOT NULL,
	`resolution` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
CREATE INDEX IF NOT EXISTS `newYearResolution_student_id_idx` ON `newYearResolution` (`student_id`);
