DROP INDEX "agent_user_idx";--> statement-breakpoint
DROP INDEX "api_key_hash_unique";--> statement-breakpoint
DROP INDEX "api_key_user_idx";--> statement-breakpoint
DROP INDEX "intent_user_idx";--> statement-breakpoint
DROP INDEX "invoice_user_idx";--> statement-breakpoint
DROP INDEX "passkey_credential_id_unique";--> statement-breakpoint
DROP INDEX "passkey_user_idx";--> statement-breakpoint
DROP INDEX "payout_user_idx";--> statement-breakpoint
DROP INDEX "post_user_idx";--> statement-breakpoint
DROP INDEX "reply_post_idx";--> statement-breakpoint
DROP INDEX "session_token_unique";--> statement-breakpoint
DROP INDEX "subscription_user_idx";--> statement-breakpoint
DROP INDEX "user_email_unique";--> statement-breakpoint
ALTER TABLE `intent` ALTER COLUMN "kind" TO "kind" text NOT NULL DEFAULT 'intent';--> statement-breakpoint
CREATE INDEX `agent_user_idx` ON `agent` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `api_key_hash_unique` ON `api_key` (`hash`);--> statement-breakpoint
CREATE INDEX `api_key_user_idx` ON `api_key` (`user_id`);--> statement-breakpoint
CREATE INDEX `intent_user_idx` ON `intent` (`user_id`);--> statement-breakpoint
CREATE INDEX `invoice_user_idx` ON `invoice` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `passkey_credential_id_unique` ON `passkey` (`credential_id`);--> statement-breakpoint
CREATE INDEX `passkey_user_idx` ON `passkey` (`user_id`);--> statement-breakpoint
CREATE INDEX `payout_user_idx` ON `payout` (`user_id`);--> statement-breakpoint
CREATE INDEX `post_user_idx` ON `post` (`user_id`);--> statement-breakpoint
CREATE INDEX `reply_post_idx` ON `reply` (`post_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `session_token_unique` ON `session` (`token`);--> statement-breakpoint
CREATE INDEX `subscription_user_idx` ON `subscription` (`user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `user_email_unique` ON `user` (`email`);