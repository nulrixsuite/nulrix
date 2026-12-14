import { createFileRoute } from "@tanstack/react-router";
import { asc, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../server/api-auth";
import { db } from "../../../server/db";
import { subscription } from "../../../server/schema";
import { serializeSubscription } from "../../../server/subscriptions";

export const Route = createFileRoute("/api/v1/subscriptions")({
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
					.from(subscription)
					.where(eq(subscription.userId, caller.userId))
					.orderBy(asc(subscription.createdAt))
					.limit(limit);
				return json({ items: rows.map(serializeSubscription) });
			},
		},
	},
});
