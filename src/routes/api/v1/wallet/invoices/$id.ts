import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { db } from "../../../../../server/db";
import { serializeInvoice } from "../../../../../server/invoices";
import { invoice } from "../../../../../server/schema";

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
		},
	},
});
