import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { invoice, subscription } from "../../../../server/schema";
import {
	cancelSubscription,
	SubscriptionError,
	serializeSubscription,
} from "../../../../server/subscriptions";

export const Route = createFileRoute("/api/v1/subscriptions/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select({
						subscription,
						paymentUrl: invoice.paymentUrl,
					})
					.from(subscription)
					.leftJoin(invoice, eq(subscription.invoiceId, invoice.id))
					.where(
						and(
							eq(subscription.id, params.id),
							eq(subscription.userId, caller.userId),
						),
					)
					.limit(1);
				if (!row) return apiError("Subscription not found.", 404);
				return json(serializeSubscription(row.subscription, row.paymentUrl));
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return apiError("Body must be JSON.", 400);
				}
				if (!body || typeof body !== "object" || Array.isArray(body)) {
					return apiError("Body must be a JSON object.", 400);
				}
				const status = (body as Record<string, unknown>).status;
				if (status !== "canceled") {
					return apiError('Only status "canceled" is supported here.', 400);
				}
				try {
					const row = await cancelSubscription({
						userId: caller.userId,
						id: params.id,
					});
					return json(serializeSubscription(row));
				} catch (error) {
					if (error instanceof SubscriptionError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "subscription_cancel_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not cancel the subscription.", 500);
				}
			},
		},
	},
});
