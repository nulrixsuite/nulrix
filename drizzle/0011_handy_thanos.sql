CREATE TABLE `app` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`visibility` text DEFAULT 'public' NOT NULL,
	`status` text DEFAULT 'draft' NOT NULL,
	`category` text,
	`tags` text DEFAULT '[]' NOT NULL,
	`homepage_url` text,
	`repository_url` text,
	`readme` text DEFAULT '' NOT NULL,
	`latest_version` text,
	`latest_manifest` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_slug_idx` ON `app` (`slug`);--> statement-breakpoint
CREATE INDEX `app_user_idx` ON `app` (`user_id`);--> statement-breakpoint
CREATE INDEX `app_registry_idx` ON `app` (`status`,`visibility`);--> statement-breakpoint
CREATE TABLE `app_release` (
	`id` text PRIMARY KEY NOT NULL,
	`app_id` text NOT NULL,
	`version` text NOT NULL,
	`checksum` text NOT NULL,
	`manifest` text NOT NULL,
	`changelog` text DEFAULT '' NOT NULL,
	`published_at` integer NOT NULL,
	FOREIGN KEY (`app_id`) REFERENCES `app`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `app_release_version_idx` ON `app_release` (`app_id`,`version`);--> statement-breakpoint
CREATE INDEX `app_release_app_idx` ON `app_release` (`app_id`);