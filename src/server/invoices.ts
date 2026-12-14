import type { InvoiceStatus } from "../lib/data";
import type { invoice } from "./schema";

export const INVOICE_STATUSES: InvoiceStatus[] = [
	"waiting",
	"confirming",
	"finished",
	"partially_paid",
	"expired",
	"failed",
	"refunded",
];

export function serializeInvoice(row: typeof invoice.$inferSelect) {
	return {
		id: row.id,
		customer: row.customer,
		amount: row.amountCents / 100,
		currency: row.currency,
		status: row.status,
		method: row.method,
		memo: row.memo,
		provider_invoice_id: row.providerInvoiceId,
		payment_url: row.paymentUrl,
		provider_status: row.providerStatus,
		created_at: row.createdAt.toISOString(),
		updated_at: row.updatedAt.toISOString(),
	};
}
