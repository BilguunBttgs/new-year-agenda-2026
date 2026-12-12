-- What students see right now (/admin › Students see now). Applied by hand to the shared D1, like the others:
--   npx wrangler d1 execute pinebaatars-production --remote --file db/0003_stage.sql
-- One row per setting; key 'stage' holds 'agenda' | 'meet' | 'vote' (no row = 'agenda').
CREATE TABLE IF NOT EXISTS `newYearSetting` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
