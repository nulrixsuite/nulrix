CREATE TABLE `nostr_event` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` integer NOT NULL,
	`pubkey` text NOT NULL,
	`created_at` integer NOT NULL,
	`content` text DEFAULT '' NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`sig` text NOT NULL,
	`owner_user_id` text,
	`received_at` integer NOT NULL,
	FOREIGN KEY (`owner_user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE INDEX `nostr_event_pubkey_idx` ON `nostr_event` (`pubkey`,`created_at`);--> statement-breakpoint
CREATE INDEX `nostr_event_kind_idx` ON `nostr_event` (`kind`,`created_at`);--> statement-breakpoint
CREATE TABLE `nostr_identity` (
	`user_id` text PRIMARY KEY NOT NULL,
	`pubkey` text NOT NULL,
	`npub` text NOT NULL,
	`key_ciphertext` text NOT NULL,
	`derivation` text DEFAULT 'hkdf-sha256/v1' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `nostr_identity_pubkey_unique` ON `nostr_identity` (`pubkey`);--> statement-breakpoint
CREATE UNIQUE INDEX `nostr_identity_npub_unique` ON `nostr_identity` (`npub`);--> statement-breakpoint
CREATE TABLE `wallet` (
	`id` text PRIMARY KEY NOT NULL,
	`user_id` text NOT NULL,
	`address` text NOT NULL,
	`public_key` text NOT NULL,
	`derivation` text DEFAULT 'hkdf-sha256/v1' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `wallet_user_id_unique` ON `wallet` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `wallet_address_unique` ON `wallet` (`address`);--> statement-breakpoint
ALTER TABLE `intent` ADD `nostr_event_id` text;--> statement-breakpoint
ALTER TABLE `post` ADD `nostr_event_id` text;--> statement-breakpoint
ALTER TABLE `reply` ADD `nostr_event_id` text;