import { createFileRoute } from "@tanstack/react-router";
import { and, desc, eq } from "drizzle-orm";
import type { InvoiceStatus } from "../../../../lib/data";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { db } from "../../../../server/db";
import {
	INVOICE_STATUSES,
	serializeInvoice,
} from "../../../../server/invoices";
import { invoice } from "../../../../server/schema";

export const Route = createFileRoute("/api/v1/wallet/invoices")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const status = url.searchParams.get("status");
				if (
					status !== null &&
					!INVOICE_STATUSES.includes(status as InvoiceStatus)
				) {
					return apiError(
						`\`status\` must be one of ${INVOICE_STATUSES.join(", ")}.`,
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
					.from(invoice)
					.where(
						and(
							eq(invoice.userId, caller.userId),
							status === null ? undefined : eq(invoice.status, status),
						),
					)
					.orderBy(desc(invoice.createdAt))
					.limit(limit);
				return json({ items: rows.map(serializeInvoice) });
			},
		},
	},
});
