-- LOCAL DEVELOPMENT ONLY. Never run with --remote: `students` and `classes` belong to the monorepo.
-- Gives `next dev` a few fake students in four classes so /meet and /admin can be tried without Pinecone Auth:
--   npx wrangler d1 execute pinebaatars-production --local --file db/0002_icebreaker.sql
--   npx wrangler d1 execute pinebaatars-production --local --file db/dev-seed.sql
-- Then open http://localhost:3000/meet?as=dev-1 (one tab per student: ?as=dev-2, ?as=dev-3 …).
CREATE TABLE IF NOT EXISTS `classes` (`id` text PRIMARY KEY NOT NULL, `class_name` text NOT NULL);
CREATE TABLE IF NOT EXISTS `students` (
	`id` text PRIMARY KEY NOT NULL,
	`class_id` text NOT NULL,
	`first_name` text NOT NULL,
	`last_name` text NOT NULL,
	`phone_number` text,
	`status` text DEFAULT 'ACTIVE' NOT NULL,
	`updated_at` integer DEFAULT 0 NOT NULL
);
INSERT OR IGNORE INTO `classes` (`id`, `class_name`) VALUES ('dev-4e', '4E'), ('dev-5a', '5A'), ('dev-5c', '5C'), ('dev-hop', 'HOP2A');
INSERT OR IGNORE INTO `students` (`id`, `class_id`, `first_name`, `last_name`) VALUES
	('dev-1', 'dev-5c', 'Тэмүүлэн', 'Батдорж'),
	('dev-2', 'dev-4e', 'Энгүүнбаяр', 'Бодьсүрэн'),
	('dev-3', 'dev-5a', 'Долгормаа', 'Бямбабаатар'),
	('dev-4', 'dev-hop', 'Тэнгис', 'Эрхэмбаатар'),
	('dev-5', 'dev-4e', 'Анужин', 'Ганболд'),
	('dev-6', 'dev-5a', 'Мишээл', 'Отгонбаяр'),
	('dev-7', 'dev-hop', 'Билгүүн', 'Мөнхбат'),
	('dev-8', 'dev-5c', 'Номин', 'Энхтөр'),
	('dev-9', 'dev-4e', 'Сарнай', 'Төмөрбаатар'),
	('dev-10', 'dev-5a', 'Хүслэн', 'Цогтбаяр'),
	('СЮ00000001', 'dev-hop', 'Сарантуяа', 'Ганбат'); -- some real ids are Cyrillic register numbers
