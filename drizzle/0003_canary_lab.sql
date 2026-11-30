CREATE TABLE `canary_plants` (
	`id` text PRIMARY KEY NOT NULL,
	`marker` text NOT NULL,
	`location` text NOT NULL,
	`target` text NOT NULL,
	`results` text DEFAULT '{}' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
