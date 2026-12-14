import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { withIdempotency } from "../../../../server/idempotency";
import {
	createPayout,
	PayoutError,
	serializePayout,
} from "../../../../server/payouts";
import { payout } from "../../../../server/schema";

export const Route = createFileRoute("/api/v1/wallet/payouts")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const rawLimit = url.searchParams.get("limit");
				const limit = rawLimit === null ? 50 : Number(rawLimit);
				if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
					return apiError("`limit` must be an integer from 1 to 100.", 400);
				}
				const rows = await db
					.select()
					.from(payout)
					.where(eq(payout.userId, caller.userId))
					.orderBy(desc(payout.createdAt))
					.limit(limit);
				return json({ items: rows.map(serializePayout) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/wallet/payouts" },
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
						const input = body as Record<string, unknown>;
						try {
							const row = await createPayout({
								userId: caller.userId,
								amount: input.amount,
								destination: input.destination,
							});
							return json(serializePayout(row), 201);
						} catch (error) {
							if (error instanceof PayoutError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "payout_request_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not request payout.", 500);
						}
					},
				);
			},
		},
	},
});
