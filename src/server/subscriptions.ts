import type { subscription } from "./schema";

export function serializeSubscription(row: typeof subscription.$inferSelect) {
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
	};
}
