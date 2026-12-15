CREATE TABLE `rail_transaction` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`recipient_user_id` text,
	`wallet_id` text NOT NULL,
	`agent_id` text,
	`source_address` text NOT NULL,
	`destination` text NOT NULL,
	`memo` text DEFAULT '' NOT NULL,
	`reference` text DEFAULT '' NOT NULL,
	`amount_cents` integer NOT NULL,
	`fee_bps` integer NOT NULL,
	`fee_cents` integer NOT NULL,
	`net_cents` integer NOT NULL,
	`currency` text DEFAULT 'USD' NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`detail` text DEFAULT '' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`settled_at` integer,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null,
	FOREIGN KEY (`wallet_id`) REFERENCES `wallet`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`agent_id`) REFERENCES `agent`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `rail_transaction_user_idx` ON `rail_transaction` (`user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `rail_transaction_recipient_idx` ON `rail_transaction` (`recipient_user_id`,`created_at`);--> statement-breakpoint
CREATE INDEX `rail_transaction_status_idx` ON `rail_transaction` (`status`);