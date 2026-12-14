import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { subscription } from "../../../../server/schema";
import { serializeSubscription } from "../../../../server/subscriptions";

export const Route = createFileRoute("/api/v1/subscriptions/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select()
					.from(subscription)
					.where(
						and(
							eq(subscription.id, params.id),
							eq(subscription.userId, caller.userId),
						),
					)
					.limit(1);
				if (!row) return apiError("Subscription not found.", 404);
				return json(serializeSubscription(row));
			},
		},
	},
});
