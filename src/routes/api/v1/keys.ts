import { createFileRoute } from "@tanstack/react-router";
import { desc, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../server/api-auth";
import {
	ApiKeyError,
	createApiKey,
	serializeApiKey,
} from "../../../server/api-keys";
import { db } from "../../../server/db";
import { withIdempotency } from "../../../server/idempotency";
import { apiKey } from "../../../server/schema";

export const Route = createFileRoute("/api/v1/keys")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "auth:*");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const rawLimit = url.searchParams.get("limit");
				const limit = rawLimit === null ? 50 : Number(rawLimit);
				if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
					return apiError("`limit` must be an integer from 1 to 100.", 400);
				}
				const rows = await db
					.select()
					.from(apiKey)
					.where(eq(apiKey.userId, caller.userId))
					.orderBy(desc(apiKey.createdAt))
					.limit(limit);
				return json({ items: rows.map(serializeApiKey) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "auth:*");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/keys" },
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
							const { row, raw } = await createApiKey({
								userId: caller.userId,
								name: input.name,
								scopes: input.scopes,
								allowedScopes: caller.scopes,
							});
							return json({ ...serializeApiKey(row), secret: raw }, 201);
						} catch (error) {
							if (error instanceof ApiKeyError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "api_key_create_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not create API key.", 500);
						}
					},
				);
			},
		},
	},
});
