CREATE TABLE `competitors` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`project_id` text NOT NULL,
	`name` text NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `competitors_project_name` ON `competitors` (`project_id`,`name`);--> statement-breakpoint
CREATE TABLE `handle_history` (
	`org_id` text NOT NULL,
	`platform` text NOT NULL,
	`handle` text NOT NULL,
	`pages` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`org_id`, `platform`, `handle`)
);
--> statement-breakpoint
CREATE TABLE `org_settings` (
	`org_id` text PRIMARY KEY NOT NULL,
	`timezone` text DEFAULT 'UTC' NOT NULL,
	`week_start` text DEFAULT 'monday' NOT NULL,
	`requests_date` text,
	`requests` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `post_snapshots` (
	`profile_id` text NOT NULL,
	`post_id` text NOT NULL,
	`date` text NOT NULL,
	`views` integer,
	`likes` integer,
	`comments` integer,
	`shares` integer,
	PRIMARY KEY(`profile_id`, `post_id`, `date`),
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `post_snapshots_date` ON `post_snapshots` (`date`);--> statement-breakpoint
CREATE TABLE `posts` (
	`profile_id` text NOT NULL,
	`post_id` text NOT NULL,
	`url` text NOT NULL,
	`text` text,
	`published_at` text,
	`views` integer,
	`likes` integer,
	`comments` integer,
	`shares` integer,
	PRIMARY KEY(`profile_id`, `post_id`),
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `posts_published` ON `posts` (`profile_id`,`published_at`);--> statement-breakpoint
CREATE TABLE `profile_snapshots` (
	`profile_id` text NOT NULL,
	`date` text NOT NULL,
	`followers` integer,
	`posts_count` integer,
	`posts_read` integer NOT NULL,
	PRIMARY KEY(`profile_id`, `date`),
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `profiles` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`platform` text NOT NULL,
	`handle` text NOT NULL,
	`project_id` text NOT NULL,
	`competitor_id` text,
	`display_name` text,
	`avatar_url` text,
	`last_snapshot_at` text,
	`last_error` text,
	`last_attempt_at` text,
	`history_cursor` text,
	`catch_up_until` text,
	`backfill_at` text,
	`paused` integer DEFAULT false NOT NULL,
	`created_at` text DEFAULT (current_timestamp) NOT NULL,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`competitor_id`) REFERENCES `competitors`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_org_platform_handle` ON `profiles` (`org_id`,`platform`,`handle`);--> statement-breakpoint
CREATE INDEX `profiles_project` ON `profiles` (`project_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_own_platform` ON `profiles` (`project_id`,`platform`) WHERE "profiles"."competitor_id" IS NULL;--> statement-breakpoint
CREATE UNIQUE INDEX `profiles_competitor_platform` ON `profiles` (`competitor_id`,`platform`);--> statement-breakpoint
CREATE TABLE `projects` (
	`id` text PRIMARY KEY NOT NULL,
	`org_id` text NOT NULL,
	`name` text NOT NULL,
	`website` text,
	`icon_url` text,
	`created_at` text DEFAULT (current_timestamp) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `projects_org` ON `projects` (`org_id`);--> statement-breakpoint
CREATE TABLE `read_attempts` (
	`org_id` text NOT NULL,
	`platform` text NOT NULL,
	`handle` text NOT NULL,
	`date` text NOT NULL,
	`claimed_at` text NOT NULL,
	PRIMARY KEY(`org_id`, `platform`, `handle`)
);
