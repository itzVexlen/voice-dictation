CREATE TABLE `dictations` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`raw` text NOT NULL,
	`text` text NOT NULL,
	`style` text NOT NULL,
	`language` text,
	`word_count` integer NOT NULL,
	`source` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `dictations_user_created` ON `dictations` (`user_id`,`created_at`);--> statement-breakpoint
CREATE TABLE `members` (
	`id` text PRIMARY KEY NOT NULL,
	`email` text NOT NULL,
	`default_style` text DEFAULT 'clean' NOT NULL,
	`private_mode` integer DEFAULT false NOT NULL,
	`time_zone` text DEFAULT 'UTC' NOT NULL,
	`created_at` integer DEFAULT (unixepoch() * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`title` text NOT NULL,
	`notes` text DEFAULT '' NOT NULL,
	`due_at` integer,
	`done` integer DEFAULT false NOT NULL,
	`notified_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `reminders_user` ON `reminders` (`user_id`,`done`,`due_at`);--> statement-breakpoint
CREATE INDEX `reminders_due` ON `reminders` (`done`,`notified_at`,`due_at`);--> statement-breakpoint
CREATE TABLE `vocabulary` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`kind` text NOT NULL,
	`term` text NOT NULL,
	`term_key` text NOT NULL,
	`replacement` text,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `vocabulary_user_term` ON `vocabulary` (`user_id`,`term_key`);