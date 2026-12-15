import { randomUUID } from "node:crypto";
import { getPlan, isPlanId } from "@nulrix/core";
import { and, eq, inArray, ne } from "drizzle-orm";
import type { InvoiceStatus } from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import { attachPaymentLink, createInvoice, InvoiceError } from "./invoices";
import { paymentsConfigured } from "./payments";
import { type invoice, subscription } from "./schema";

export class SubscriptionError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "SubscriptionError";
	}
}

function nextBillingDate(from: Date, interval: string): Date {
	const next = new Date(from);
	if (interval === "year") {
		next.setUTCFullYear(next.getUTCFullYear() + 1);
	} else {
		next.setUTCMonth(next.getUTCMonth() + 1);
	}
	return next;
}

export async function startSubscriptionCheckout(input: {
	userId: string;
	plan: unknown;
	customer?: string;
}): Promise<{
	row: typeof subscription.$inferSelect;
	invoice: typeof invoice.$inferSelect;
}> {
	if (!isPlanId(input.plan)) {
		throw new SubscriptionError("Choose the Developer or Team plan.", 400);
	}
	const plan = getPlan(input.plan);
	if (plan.priceCents === 0) {
		throw new SubscriptionError(
			"The Free plan is the default; choose Developer or Team to check out.",
			400,
		);
	}
	const now = new Date();
	await db
		.update(subscription)
		.set({ status: "canceled", canceledAt: now })
		.where(
			and(
				eq(subscription.userId, input.userId),
				eq(subscription.status, "pending"),
			),
		);

	const invoiceRow = await createInvoice({
		userId: input.userId,
		customer: input.customer?.trim() || "Workspace member",
		amount: plan.priceCents / 100,
		memo: `Nulrix ${plan.name} plan (${plan.interval}ly)`,
	});

	const [row] = await db
		.insert(subscription)
		.values({
			id: `sub-${randomUUID().slice(0, 8)}`,
			userId: input.userId,
			name: `Nulrix ${plan.name}`,
			plan: plan.id,
			amountCents: plan.priceCents,
			interval: plan.interval,
			status: "pending",
			invoiceId: invoiceRow.id,
			nextBillingAt: null,
			canceledAt: null,
			createdAt: now,
		})
		.returning();
	if (!row) {
		throw new SubscriptionError("Could not create the subscription.", 500);
	}

	let currentInvoice = invoiceRow;
	if (paymentsConfigured()) {
		try {
			currentInvoice = await attachPaymentLink({
				userId: input.userId,
				id: invoiceRow.id,
			});
		} catch (error) {
			if (error instanceof InvoiceError) {
				console.error(
					JSON.stringify({
						level: "error",
						msg: "subscription_payment_link_failed",
						error: error.message,
					}),
				);
			} else {
				console.error(
					JSON.stringify({
						level: "error",
						msg: "subscription_payment_link_failed",
						error: error instanceof Error ? error.message : String(error),
					}),
				);
			}
		}
	}

	await recordAudit({
		userId: input.userId,
		action: "subscription.checkout",
		target: row.id,
		metadata: {
			plan: plan.id,
			invoiceId: invoiceRow.id,
			amount: plan.priceCents / 100,
		},
	});
	await recordEvent({
		userId: input.userId,
		type: "subscription.updated",
		target: row.id,
		payload: {
			plan: plan.id,
			status: "pending",
			invoiceId: invoiceRow.id,
		},
	});
	return { row, invoice: currentInvoice };
}

export async function syncSubscriptionForInvoice(input: {
	invoiceId: string;
	userId: string;
	status: InvoiceStatus;
}): Promise<typeof subscription.$inferSelect | null> {
	const now = new Date();
	if (input.status === "finished") {
		const [pending] = await db
			.select()
			.from(subscription)
			.where(
				and(
					eq(subscription.invoiceId, input.invoiceId),
					eq(subscription.userId, input.userId),
					eq(subscription.status, "pending"),
				),
			)
			.limit(1);
		if (!pending) return null;
		await db
			.update(subscription)
			.set({ status: "canceled", canceledAt: now })
			.where(
				and(
					eq(subscription.userId, input.userId),
					ne(subscription.id, pending.id),
					inArray(subscription.status, ["active", "pending", "past_due"]),
				),
			);
		const [activated] = await db
			.update(subscription)
			.set({
				status: "active",
				nextBillingAt: nextBillingDate(now, pending.interval),
				canceledAt: null,
			})
			.where(eq(subscription.id, pending.id))
			.returning();
		if (!activated) return null;
		await recordAudit({
			userId: input.userId,
			action: "subscription.activated",
			target: activated.id,
			metadata: {
				plan: activated.plan,
				invoiceId: input.invoiceId,
				nextBillingAt: activated.nextBillingAt?.toISOString() ?? null,
			},
		});
		await recordEvent({
			userId: input.userId,
			type: "subscription.updated",
			target: activated.id,
			payload: { plan: activated.plan, status: "active" },
		});
		return activated;
	}

	if (
		input.status === "failed" ||
		input.status === "expired" ||
		input.status === "refunded"
	) {
		const rows = await db
			.select()
			.from(subscription)
			.where(
				and(
					eq(subscription.invoiceId, input.invoiceId),
					eq(subscription.userId, input.userId),
				),
			);
		for (const row of rows) {
			const shouldCancel =
				row.status === "pending" ||
				(input.status === "refunded" && row.status === "active");
			if (!shouldCancel) continue;
			await db
				.update(subscription)
				.set({ status: "canceled", canceledAt: now, nextBillingAt: null })
				.where(eq(subscription.id, row.id));
			await recordAudit({
				userId: input.userId,
				action: "subscription.canceled",
				target: row.id,
				metadata: { reason: input.status, invoiceId: input.invoiceId },
			});
			await recordEvent({
				userId: input.userId,
				type: "subscription.updated",
				target: row.id,
				payload: { status: "canceled", reason: input.status },
			});
		}
	}
	return null;
}

export async function cancelSubscription(input: {
	userId: string;
	id: string;
}): Promise<typeof subscription.$inferSelect> {
	const [row] = await db
		.select()
		.from(subscription)
		.where(
			and(eq(subscription.id, input.id), eq(subscription.userId, input.userId)),
		)
		.limit(1);
	if (!row) throw new SubscriptionError("Subscription not found.", 404);
	if (row.status === "canceled") return row;
	const [updated] = await db
		.update(subscription)
		.set({
			status: "canceled",
			canceledAt: new Date(),
			nextBillingAt: null,
		})
		.where(
			and(eq(subscription.id, input.id), eq(subscription.userId, input.userId)),
		)
		.returning();
	if (!updated) throw new SubscriptionError("Subscription not found.", 404);
	await recordAudit({
		userId: input.userId,
		action: "subscription.canceled",
		target: updated.id,
		metadata: { plan: updated.plan, reason: "user" },
	});
	await recordEvent({
		userId: input.userId,
		type: "subscription.updated",
		target: updated.id,
		payload: { plan: updated.plan, status: "canceled" },
	});
	return updated;
}

export function serializeSubscription(
	row: typeof subscription.$inferSelect,
	paymentUrl: string | null = null,
) {
	return {
		id: row.id,
		name: row.name,
		plan: row.plan,
		amount: row.amountCents / 100,
		currency: "USD",
		interval: row.interval,
		status: row.status,
		next_billing_at: row.nextBillingAt?.toISOString() ?? null,
		created_at: row.createdAt?.toISOString() ?? null,
		invoice_id: row.invoiceId,
		payment_url: paymentUrl,
	};
}
