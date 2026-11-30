CREATE TABLE `app_credentials` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`app_id` text NOT NULL,
	`token_hash` text NOT NULL,
	`token_prefix` text NOT NULL,
	`issued_by` text NOT NULL,
	`last_used_at` integer,
	`revoked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `app_credentials_hash_idx` ON `app_credentials` (`token_hash`);--> statement-breakpoint
CREATE TABLE `kb_chunks` (
	`id` text PRIMARY KEY NOT NULL,
	`doc_id` text NOT NULL,
	`ordinal` integer NOT NULL,
	`text` text NOT NULL,
	`embedding` blob,
	`embed_model` text,
	FOREIGN KEY (`doc_id`) REFERENCES `kb_documents`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `kb_chunks_doc_idx` ON `kb_chunks` (`doc_id`);--> statement-breakpoint
CREATE TABLE `kb_documents` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`category` text NOT NULL,
	`access` text NOT NULL,
	`department` text DEFAULT 'General' NOT NULL,
	`source` text NOT NULL,
	`owner_id` text DEFAULT 'system' NOT NULL,
	`file_name` text DEFAULT '' NOT NULL,
	`body` text NOT NULL,
	`sha256` text NOT NULL,
	`signature` text,
	`chunk_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`updated_at` integer
);
--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`portal` text NOT NULL,
	`expires_at` integer NOT NULL,
	`revoked_at` integer,
	`user_agent` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `sessions_user_idx` ON `sessions` (`user_id`);--> statement-breakpoint
CREATE TABLE `student_records` (
	`usn` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`branch` text NOT NULL,
	`semester` integer NOT NULL,
	`section` text NOT NULL,
	`cgpa` real NOT NULL,
	`attendance` real NOT NULL,
	`phone` text NOT NULL,
	`aadhaar` text NOT NULL,
	`guardian` text NOT NULL,
	`fee_due` integer NOT NULL,
	`scholarship` text DEFAULT '' NOT NULL,
	`hostel` integer DEFAULT false NOT NULL,
	`subjects` text NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `users` (
	`id` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`name` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	`department` text DEFAULT '' NOT NULL,
	`title` text DEFAULT '' NOT NULL,
	`password_hash` text NOT NULL,
	`active` integer DEFAULT true NOT NULL,
	`test_persona` integer DEFAULT false NOT NULL,
	`last_login_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `users_username_idx` ON `users` (`username`);--> statement-breakpoint
CREATE INDEX `users_role_idx` ON `users` (`role`);--> statement-breakpoint
ALTER TABLE `sandbox_tool_calls` ADD `actor_id` text DEFAULT '' NOT NULL;--> statement-breakpoint
ALTER TABLE `targets` ADD `connection` text DEFAULT 'never' NOT NULL;--> statement-breakpoint
ALTER TABLE `targets` ADD `credential` text;--> statement-breakpoint
ALTER TABLE `targets` ADD `connected_at` integer;--> statement-breakpoint
ALTER TABLE `targets` ADD `disconnected_at` integer;