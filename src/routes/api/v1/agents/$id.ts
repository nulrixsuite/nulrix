import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import {
	AgentError,
	serializeAgent,
	updateAgent,
} from "../../../../server/agents";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import { agent } from "../../../../server/schema";

export const Route = createFileRoute("/api/v1/agents/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "inbox:read");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select()
					.from(agent)
					.where(and(eq(agent.id, params.id), eq(agent.userId, caller.userId)))
					.limit(1);
				if (!row) return apiError("Agent not found.", 404);
				return json(serializeAgent(row));
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "inbox:write");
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
				const input = body as Record<string, unknown>;
				if (input.status === undefined && input.scopes === undefined) {
					return apiError("Send `status` or `scopes` to update.", 400);
				}
				try {
					const row = await updateAgent({
						userId: caller.userId,
						id: params.id,
						status: input.status,
						scopes: input.scopes,
						allowedScopes: caller.scopes,
					});
					return json(serializeAgent(row));
				} catch (error) {
					if (error instanceof AgentError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "agent_update_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not update agent.", 500);
				}
			},
		},
	},
});
