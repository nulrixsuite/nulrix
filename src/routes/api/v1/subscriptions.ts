import { createFileRoute } from "@tanstack/react-router";
import { asc, eq } from "drizzle-orm";
import { authenticate, json } from "../../../server/api-auth";
import { db } from "../../../server/db";
import { paginationParams } from "../../../server/pagination";
import { subscription } from "../../../server/schema";
import { serializeSubscription } from "../../../server/subscriptions";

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
					.select()
					.from(subscription)
					.where(eq(subscription.userId, caller.userId))
					.orderBy(asc(subscription.createdAt))
					.limit(page.limit)
					.offset(page.offset);
				return json({ items: rows.map(serializeSubscription) });
			},
		},
	},
});
