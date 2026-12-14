import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../server/api-auth";
import { listAuditEvents, serializeAuditEvent } from "../../../server/audit";

export const Route = createFileRoute("/api/v1/activity")({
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
				const rows = await listAuditEvents(caller.userId, limit);
				return json({ items: rows.map(serializeAuditEvent) });
			},
		},
	},
});
