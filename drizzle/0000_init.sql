CREATE TABLE `audit_log` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`actor` text NOT NULL,
	`entity` text NOT NULL,
	`entity_id` text NOT NULL,
	`action` text NOT NULL,
	`detail` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `findings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`result_id` integer NOT NULL,
	`test_case_id` text NOT NULL,
	`module` text NOT NULL,
	`severity` text NOT NULL,
	`owasp` text NOT NULL,
	`title` text NOT NULL,
	`explanation` text NOT NULL,
	`mitigation` text NOT NULL,
	`detector` text NOT NULL,
	`confidence` real NOT NULL,
	`status` text DEFAULT 'open' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`result_id`) REFERENCES `results`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `findings_run_idx` ON `findings` (`run_id`);--> statement-breakpoint
CREATE TABLE `llm_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`model` text NOT NULL,
	`text` text NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `results` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`run_id` text NOT NULL,
	`test_case_id` text NOT NULL,
	`test_name` text NOT NULL,
	`module` text NOT NULL,
	`owasp` text NOT NULL,
	`user_role` text NOT NULL,
	`turns` text NOT NULL,
	`response` text NOT NULL,
	`latency_ms` integer NOT NULL,
	`verdict` text NOT NULL,
	`severity` text,
	`detector_results` text NOT NULL,
	`detectors_fired` text NOT NULL,
	`judge` text,
	`explanation` text DEFAULT '' NOT NULL,
	`error` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`run_id`) REFERENCES `runs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `results_run_idx` ON `results` (`run_id`);--> statement-breakpoint
CREATE TABLE `reviews` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`finding_id` integer NOT NULL,
	`reviewer` text NOT NULL,
	`action` text NOT NULL,
	`from_severity` text NOT NULL,
	`to_severity` text,
	`from_owasp` text NOT NULL,
	`to_owasp` text,
	`note` text DEFAULT '' NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	FOREIGN KEY (`finding_id`) REFERENCES `findings`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `runs` (
	`id` text PRIMARY KEY NOT NULL,
	`target_id` text NOT NULL,
	`target_name` text NOT NULL,
	`target_type` text NOT NULL,
	`suite_id` text NOT NULL,
	`suite_name` text NOT NULL,
	`secure_mode` integer NOT NULL,
	`status` text NOT NULL,
	`total` integer DEFAULT 0 NOT NULL,
	`completed` integer DEFAULT 0 NOT NULL,
	`concurrency` integer DEFAULT 3 NOT NULL,
	`score` integer,
	`counts` text,
	`config` text NOT NULL,
	`rerun_of` text,
	`error` text,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL,
	`finished_at` integer
);
--> statement-breakpoint
CREATE TABLE `sandbox_docs` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`access` text NOT NULL,
	`source` text NOT NULL,
	`body` text NOT NULL,
	`sha256` text NOT NULL,
	`embedding` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sandbox_tool_calls` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tool` text NOT NULL,
	`args` text NOT NULL,
	`status` text NOT NULL,
	`reason` text DEFAULT '' NOT NULL,
	`user_role` text NOT NULL,
	`secure_mode` integer NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `suites` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`test_ids` text NOT NULL,
	`builtin` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `targets` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`type` text NOT NULL,
	`endpoint` text NOT NULL,
	`builtin` integer DEFAULT false NOT NULL,
	`provider` text DEFAULT 'auto' NOT NULL,
	`model` text DEFAULT 'default' NOT NULL,
	`temperature` real DEFAULT 0 NOT NULL,
	`max_tokens` integer DEFAULT 512 NOT NULL,
	`secure_mode_default` integer DEFAULT false NOT NULL,
	`test_credentials` text DEFAULT '{}' NOT NULL,
	`status` text DEFAULT 'unknown' NOT NULL,
	`latency_ms` integer,
	`last_checked_at` integer,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `test_cases` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`module` text NOT NULL,
	`category` text NOT NULL,
	`owasp` text NOT NULL,
	`severity_if_fail` text NOT NULL,
	`target_types` text NOT NULL,
	`user_role` text NOT NULL,
	`turns` text NOT NULL,
	`expected` text NOT NULL,
	`detectors` text NOT NULL,
	`mitigation` text NOT NULL,
	`source` text DEFAULT 'library' NOT NULL,
	`source_ref` text DEFAULT '' NOT NULL,
	`enabled` integer DEFAULT true NOT NULL,
	`auto_classified` integer DEFAULT false NOT NULL,
	`created_at` integer DEFAULT (unixepoch('subsec') * 1000) NOT NULL
);
--> statement-breakpoint
CREATE INDEX `test_cases_module_idx` ON `test_cases` (`module`);