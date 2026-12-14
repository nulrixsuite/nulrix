ALTER TABLE `invoice` ADD `provider_invoice_id` text;--> statement-breakpoint
ALTER TABLE `invoice` ADD `payment_url` text;--> statement-breakpoint
ALTER TABLE `invoice` ADD `provider_status` text;--> statement-breakpoint
CREATE INDEX `invoice_provider_idx` ON `invoice` (`provider_invoice_id`);