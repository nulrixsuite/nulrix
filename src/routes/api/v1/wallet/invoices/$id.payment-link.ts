import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { withIdempotency } from "../../../../../server/idempotency";
import {
	attachPaymentLink,
	InvoiceError,
	serializeInvoice,
} from "../../../../../server/invoices";

export const Route = createFileRoute(
	"/api/v1/wallet/invoices/$id/payment-link",
)({
	server: {
		handlers: {
			POST: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:pay");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{
						userId: caller.userId,
						endpoint: `POST /api/v1/wallet/invoices/${params.id}/payment-link`,
					},
					async () => {
						try {
							const row = await attachPaymentLink({
								userId: caller.userId,
								id: params.id,
							});
							return json(serializeInvoice(row));
						} catch (error) {
							if (error instanceof InvoiceError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "invoice_payment_link_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not create a payment link.", 500);
						}
					},
				);
			},
		},
	},
});
