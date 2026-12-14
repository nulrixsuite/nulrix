import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq } from "drizzle-orm";
import type { DeliveryStatus } from "../../../../lib/data";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { withIdempotency } from "../../../../server/idempotency";
import {
	DELIVERY_STATUSES,
	queueIntent,
	serializeIntent,
} from "../../../../server/intents";
import { intent } from "../../../../server/schema";

export const Route = createFileRoute("/api/v1/inbox/intents")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "inbox:read");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const status = url.searchParams.get("status");
				if (
					status !== null &&
					!DELIVERY_STATUSES.includes(status as DeliveryStatus)
				) {
					return apiError(
						`\`status\` must be one of ${DELIVERY_STATUSES.join(", ")}.`,
						400,
					);
				}
				const rawLimit = url.searchParams.get("limit");
				const limit = rawLimit === null ? 50 : Number(rawLimit);
				if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
					return apiError("`limit` must be an integer from 1 to 100.", 400);
				}
				const rows = await db
					.select()
					.from(intent)
					.where(
						and(
							eq(intent.userId, caller.userId),
							status === null ? undefined : eq(intent.status, status),
						),
					)
					.orderBy(desc(intent.createdAt))
					.limit(limit);
				return json({ items: rows.map((row) => serializeIntent(row)) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "inbox:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/inbox/intents" },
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
						if (typeof input.to !== "string" || !input.to.trim()) {
							return apiError("`to` is required.", 400);
						}
						if (input.to.trim().length > 200) {
							return apiError("`to` must be 200 characters or fewer.", 400);
						}
						if (
							typeof input.subject === "string" &&
							input.subject.length > 200
						) {
							return apiError(
								"`subject` must be 200 characters or fewer.",
								400,
							);
						}
						if (
							typeof input.payload === "string" &&
							input.payload.length > 20000
						) {
							return apiError(
								"`payload` must be 20000 characters or fewer.",
								400,
							);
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
				);
			},
		},
	},
});
