import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../server/api-auth";
import {
	auditEventsCsv,
	listAuditEvents,
	serializeAuditEvent,
} from "../../../server/audit";
import { paginationParams } from "../../../server/pagination";

export const Route = createFileRoute("/api/v1/activity")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "auth:*");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const format = url.searchParams.get("format");
				if (format !== null && format !== "csv" && format !== "json") {
					return apiError("`format` must be csv or json.", 400);
				}
				if (format === "csv" && !caller.plan.limits.auditExport) {
					return apiError(
						"CSV audit export requires the Developer or Team plan.",
						403,
					);
				}
				const page = paginationParams(
					url,
					format === "csv" ? { defaultLimit: 1000, maxLimit: 1000 } : undefined,
				);
				if (page instanceof Response) return page;
				const rows = await listAuditEvents(caller.userId, page, {
					retentionDays: caller.plan.limits.auditRetentionDays,
				});
				if (format === "csv") {
					return new Response(auditEventsCsv(rows), {
						status: 200,
						headers: {
							"content-type": "text/csv; charset=utf-8",
							"content-disposition": 'attachment; filename="nulrix-audit.csv"',
						},
					});
				}
				return json({
					items: rows.map(serializeAuditEvent),
					retention_days: caller.plan.limits.auditRetentionDays,
				});
			},
		},
	},
});
