import { createFileRoute } from "@tanstack/react-router";
import { asc, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../server/api-auth";
import { db } from "../../../server/db";
import { withIdempotency } from "../../../server/idempotency";
import { serializeInvoice } from "../../../server/invoices";
import { paginationParams } from "../../../server/pagination";
import { invoice, subscription } from "../../../server/schema";
import {
	SubscriptionError,
	serializeSubscription,
	startSubscriptionCheckout,
} from "../../../server/subscriptions";

export const Route = createFileRoute("/api/v1/subscriptions")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const page = paginationParams(url);
				if (page instanceof Response) return page;
				const rows = await db
					.select({
						subscription,
						paymentUrl: invoice.paymentUrl,
					})
					.from(subscription)
					.leftJoin(invoice, eq(subscription.invoiceId, invoice.id))
					.where(eq(subscription.userId, caller.userId))
					.orderBy(asc(subscription.createdAt))
					.limit(page.limit)
					.offset(page.offset);
				return json({
					items: rows.map((row) =>
						serializeSubscription(row.subscription, row.paymentUrl),
					),
				});
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/subscriptions" },
					async () => {
						let body: unknown;
						try {
							body = await request.json();
						} catch {
							return apiError("Body must be JSON.", 400);
						}
						if (!body || typeof body !== "object" || Array.isArray(body)) {
							return apiError("Body must be a JSON object.", 400);
						}
						const plan = (body as Record<string, unknown>).plan;
						try {
							const result = await startSubscriptionCheckout({
								userId: caller.userId,
								plan,
								customer: caller.email || caller.name,
							});
							return json(
								{
									...serializeSubscription(
										result.row,
										result.invoice.paymentUrl,
									),
									invoice: serializeInvoice(result.invoice),
								},
								201,
							);
						} catch (error) {
							if (error instanceof SubscriptionError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "subscription_checkout_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not start subscription checkout.", 500);
						}
					},
				);
			},
		},
	},
});
