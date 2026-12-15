import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import type { InvoiceStatus } from "../../../../../lib/data";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { db } from "../../../../../server/db";
import {
	InvoiceError,
	serializeInvoice,
	setInvoiceStatus,
} from "../../../../../server/invoices";
import { invoice } from "../../../../../server/schema";
import { syncSubscriptionForInvoice } from "../../../../../server/subscriptions";

export const Route = createFileRoute("/api/v1/wallet/invoices/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select()
					.from(invoice)
					.where(
						and(eq(invoice.id, params.id), eq(invoice.userId, caller.userId)),
					)
					.limit(1);
				if (!row) return apiError("Invoice not found.", 404);
				return json(serializeInvoice(row));
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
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
				const status = (body as Record<string, unknown>).status;
				try {
					const row = await setInvoiceStatus({
						userId: caller.userId,
						id: params.id,
						status: status as InvoiceStatus,
					});
					await syncSubscriptionForInvoice({
						invoiceId: row.id,
						userId: caller.userId,
						status: row.status as InvoiceStatus,
					});
					return json(serializeInvoice(row));
				} catch (error) {
					if (error instanceof InvoiceError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "invoice_status_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not update invoice.", 500);
				}
			},
		},
	},
});
