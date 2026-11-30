CREATE TABLE `travel_books` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`version` integer NOT NULL,
	`body` text NOT NULL,
	`last_op` text NOT NULL,
	`invite_hash` text
);
--> statement-breakpoint
CREATE INDEX `travel_owner` ON `travel_books` (`owner`);--> statement-breakpoint
CREATE INDEX `travel_invite` ON `travel_books` (`invite_hash`);--> statement-breakpoint
CREATE TABLE `travel_editors` (
	`book_id` text NOT NULL,
	`user_id` text NOT NULL,
	PRIMARY KEY(`book_id`, `user_id`),
	FOREIGN KEY (`book_id`) REFERENCES `travel_books`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `travel_editor` ON `travel_editors` (`user_id`);