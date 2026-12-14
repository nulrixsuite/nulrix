import { and, eq } from "drizzle-orm";
import type { InvoiceStatus } from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import { createHostedInvoice, paymentsConfigured } from "./payments";
import { invoice } from "./schema";

export const INVOICE_STATUSES: InvoiceStatus[] = [
	"waiting",
	"confirming",
	"finished",
	"partially_paid",
	"expired",
	"failed",
	"refunded",
];

const OPEN_STATUSES: InvoiceStatus[] = ["waiting", "confirming"];

export class InvoiceError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "InvoiceError";
	}
}

function requiredText(value: unknown, field: string, max: number): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new InvoiceError(`${field} is required.`, 400);
	}
	const trimmed = value.trim();
	if (trimmed.length > max) {
		throw new InvoiceError(`${field} must be ${max} characters or fewer.`, 400);
	}
	return trimmed;
}

function optionalText(value: unknown, field: string, max: number): string {
	if (value === undefined || value === null) return "";
	if (typeof value !== "string") {
		throw new InvoiceError(`${field} must be text.`, 400);
	}
	const trimmed = value.trim();
	if (trimmed.length > max) {
		throw new InvoiceError(`${field} must be ${max} characters or fewer.`, 400);
	}
	return trimmed;
}

function parseAmount(value: unknown): number {
	const amount = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new InvoiceError("Enter an amount greater than zero.", 400);
	}
	if (amount > 1_000_000) {
		throw new InvoiceError("That amount is above the per-request limit.", 400);
	}
	return Math.round(amount * 100) / 100;
}

// Invoice ids are the global primary key, so numbering cannot be per-user.
async function nextInvoiceId() {
	const rows = await db.select({ id: invoice.id }).from(invoice);
	const highest = rows.reduce((max, row) => {
		const match = /^NRX-(\d+)$/.exec(row.id);
		return match ? Math.max(max, Number(match[1])) : max;
	}, 1000);
	for (let attempt = 0; attempt < 5; attempt += 1) {
		const candidate = `NRX-${highest + 1 + attempt}`;
		const [existing] = await db
			.select({ id: invoice.id })
			.from(invoice)
			.where(eq(invoice.id, candidate))
			.limit(1);
		if (!existing) return candidate;
	}
	return `NRX-${Date.now().toString().slice(-6)}`;
}

export async function createInvoice(input: {
	userId: string;
	customer: unknown;
	amount: unknown;
	memo?: unknown;
}): Promise<typeof invoice.$inferSelect> {
	const id = await nextInvoiceId();
	const amount = parseAmount(input.amount);
	const row: typeof invoice.$inferSelect = {
		id,
		userId: input.userId,
		customer: requiredText(input.customer, "Customer handle", 120),
		amountCents: Math.round(amount * 100),
		currency: "USD",
		status: "waiting",
		method: "Manual",
		memo: optionalText(input.memo, "Memo", 500),
		providerInvoiceId: null,
		paymentUrl: null,
		providerStatus: null,
		createdAt: new Date(),
		updatedAt: new Date(),
	};
	await db.insert(invoice).values(row);
	await recordAudit({
		userId: input.userId,
		action: "invoice.created",
		target: id,
		metadata: { amount },
	});
	await recordEvent({
		userId: input.userId,
		type: "invoice.created",
		target: id,
		payload: { amount },
	});
	return row;
}

export async function attachPaymentLink(input: {
	userId: string;
	id: string;
}): Promise<typeof invoice.$inferSelect> {
	const [row] = await db
		.select()
		.from(invoice)
		.where(and(eq(invoice.id, input.id), eq(invoice.userId, input.userId)))
		.limit(1);
	if (!row) throw new InvoiceError("Invoice not found.", 404);
	if (row.paymentUrl) return row;
	if (!paymentsConfigured()) {
		throw new InvoiceError(
			"NOWPayments is not configured. Add NOWPAYMENTS_API and NOWPAYMENTS_IPN.",
			503,
		);
	}
	if (!OPEN_STATUSES.includes(row.status as InvoiceStatus)) {
		throw new InvoiceError("Only open invoices can take a payment link.", 409);
	}
	const hosted = await createHostedInvoice({
		orderId: row.id,
		amount: row.amountCents / 100,
		description: `${row.id} · ${row.customer}`,
	});
	const [updated] = await db
		.update(invoice)
		.set({
			providerInvoiceId: hosted.id,
			paymentUrl: hosted.invoiceUrl,
			providerStatus: "waiting",
			method: "NOWPayments",
			updatedAt: new Date(),
		})
		.where(and(eq(invoice.id, row.id), eq(invoice.userId, input.userId)))
		.returning();
	if (!updated) throw new InvoiceError("Invoice not found.", 404);
	await recordAudit({
		userId: input.userId,
		action: "invoice.payment_link",
		target: row.id,
	});
	await recordEvent({
		userId: input.userId,
		type: "invoice.updated",
		target: row.id,
		payload: {
			providerStatus: "waiting",
			paymentUrl: hosted.invoiceUrl,
		},
	});
	return updated;
}

export async function setInvoiceStatus(input: {
	userId: string;
	id: string;
	status: InvoiceStatus;
}): Promise<typeof invoice.$inferSelect> {
	if (!INVOICE_STATUSES.includes(input.status)) {
		throw new InvoiceError("Unknown invoice status.", 400);
	}
	const [updated] = await db
		.update(invoice)
		.set({ status: input.status, updatedAt: new Date() })
		.where(and(eq(invoice.id, input.id), eq(invoice.userId, input.userId)))
		.returning();
	if (!updated) throw new InvoiceError("Invoice not found.", 404);
	await recordAudit({
		userId: input.userId,
		action: "invoice.status",
		target: input.id,
		metadata: { status: input.status },
	});
	await recordEvent({
		userId: input.userId,
		type: "invoice.updated",
		target: input.id,
		payload: { status: input.status },
	});
	return updated;
}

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
