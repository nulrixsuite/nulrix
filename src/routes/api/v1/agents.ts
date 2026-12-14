import { createFileRoute } from "@tanstack/react-router";
import {
	AgentError,
	createAgent,
	listAgents,
	serializeAgent,
} from "../../../server/agents";
import { apiError, authenticate, json } from "../../../server/api-auth";
import { withIdempotency } from "../../../server/idempotency";

export const Route = createFileRoute("/api/v1/agents")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "inbox:read");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const rawLimit = url.searchParams.get("limit");
				const limit = rawLimit === null ? 50 : Number(rawLimit);
				if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
					return apiError("`limit` must be an integer from 1 to 100.", 400);
				}
				const rows = await listAgents(caller.userId, limit);
				return json({ items: rows.map(serializeAgent) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "inbox:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/agents" },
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
							const row = await createAgent({
								userId: caller.userId,
								name: input.name,
								npub: input.npub,
								description: input.description,
								scopes: input.scopes,
								allowedScopes: caller.scopes,
							});
							return json(serializeAgent(row), 201);
						} catch (error) {
							if (error instanceof AgentError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "agent_create_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not create agent.", 500);
						}
					},
				);
			},
		},
	},
});
