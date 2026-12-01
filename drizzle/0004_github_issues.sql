CREATE TABLE `github_issues` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`finding_id` integer NOT NULL,
	`repository` text NOT NULL,
	`issue_number` integer,
	`issue_url` text,
	`status` text NOT NULL,
	`updated_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`finding_id`) REFERENCES `findings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `github_issues_finding_repository_idx` ON `github_issues` (`finding_id`,`repository`);--> statement-breakpoint
ALTER TABLE `targets` ADD `github_repository` text;--> statement-breakpoint
ALTER TABLE `targets` ADD `github_token` text;