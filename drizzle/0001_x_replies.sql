CREATE TABLE `replies` (
	`profile_id` text NOT NULL,
	`reply_id` text NOT NULL,
	`conversation_id` text,
	`published_at` text NOT NULL,
	PRIMARY KEY(`profile_id`, `reply_id`),
	FOREIGN KEY (`profile_id`) REFERENCES `profiles`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `replies_published` ON `replies` (`profile_id`,`published_at`);--> statement-breakpoint
ALTER TABLE `handle_history` ADD `reply_pages` integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE `profiles` ADD `replies_read_at` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `replies_cursor` text;--> statement-breakpoint
ALTER TABLE `profiles` ADD `replies_from` text;