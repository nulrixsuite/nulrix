import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { queueIntent, serializeIntent } from "../../../../server/intents";
import { intent } from "../../../../server/schema";

export const Route = createFileRoute("/api/v1/inbox/intents")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "inbox:read");
				if (caller instanceof Response) return caller;
				const rows = await db
					.select()
					.from(intent)
					.where(eq(intent.userId, caller.userId))
					.orderBy(desc(intent.createdAt))
					.limit(50);
				return json({ items: rows.map((row) => serializeIntent(row)) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "inbox:write");
				if (caller instanceof Response) return caller;
				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return apiError("Body must be JSON.", 400);
				}
				const input = body as Record<string, unknown>;
				if (typeof input.to !== "string" || !input.to.trim()) {
					return apiError("`to` is required.", 400);
				}
				if (input.to.trim().length > 200) {
					return apiError("`to` must be 200 characters or fewer.", 400);
				}
				if (typeof input.subject === "string" && input.subject.length > 200) {
					return apiError("`subject` must be 200 characters or fewer.", 400);
				}
				if (typeof input.payload === "string" && input.payload.length > 20000) {
					return apiError("`payload` must be 20000 characters or fewer.", 400);
				}
				const row = await queueIntent({
					userId: caller.userId,
					senderName: caller.name,
					senderNpub: caller.npub ?? "",
					subject: typeof input.subject === "string" ? input.subject : "",
					to: input.to,
					payload: typeof input.payload === "string" ? input.payload : "",
				});
				return json(serializeIntent(row), 201);
			},
		},
	},
});
