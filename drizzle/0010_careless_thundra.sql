ALTER TABLE `subscription` ADD `invoice_id` text REFERENCES invoice(id);--> statement-breakpoint
ALTER TABLE `subscription` ADD `canceled_at` integer;--> statement-breakpoint
CREATE INDEX `subscription_invoice_idx` ON `subscription` (`invoice_id`);