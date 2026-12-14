import { createFileRoute } from "@tanstack/react-router";
import { authenticate, json } from "../../../server/api-auth";
import { listAuditEvents, serializeAuditEvent } from "../../../server/audit";
import { paginationParams } from "../../../server/pagination";

export const Route = createFileRoute("/api/v1/activity")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "auth:*");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const page = paginationParams(url);
				if (page instanceof Response) return page;
				const rows = await listAuditEvents(caller.userId, page);
				return json({ items: rows.map(serializeAuditEvent) });
			},
		},
	},
});
