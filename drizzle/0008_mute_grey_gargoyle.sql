CREATE TABLE `idempotency_key` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`endpoint` text NOT NULL,
	`key` text NOT NULL,
	`status` integer,
	`body` text,
	`created_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `idempotency_scope_idx` ON `idempotency_key` (`user_id`,`endpoint`,`key`);--> statement-breakpoint
CREATE INDEX `idempotency_created_idx` ON `idempotency_key` (`created_at`);