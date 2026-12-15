import { createFileRoute } from "@tanstack/react-router";
import { eq } from "drizzle-orm";
import { apiError, json } from "../../../server/api-auth";
import { recordAudit } from "../../../server/audit";
import { db } from "../../../server/db";
import { recordEvent } from "../../../server/events";
import { invoiceStatusFor, verifyIpnSignature } from "../../../server/payments";
import { invoice, paymentEvent } from "../../../server/schema";
import { syncSubscriptionForInvoice } from "../../../server/subscriptions";

const OPEN_STATUSES = new Set(["waiting", "confirming", "partially_paid"]);

export const Route = createFileRoute("/api/webhooks/nowpayments")({
	server: {
		handlers: {
			POST: async ({ request }) => {
				const rawBody = await request.text();
				if (rawBody.length > 64_000) {
					return apiError("Payload too large.", 413);
				}
				if (
					!verifyIpnSignature(rawBody, request.headers.get("x-nowpayments-sig"))
				) {
					return apiError("Invalid signature.", 401);
				}
				let payload: {
					payment_status?: unknown;
					payment_id?: unknown;
					invoice_id?: unknown;
					order_id?: unknown;
				};
				try {
					payload = JSON.parse(rawBody);
				} catch {
					return apiError("Invalid JSON body.", 400);
				}
				const providerStatus =
					typeof payload.payment_status === "string"
						? payload.payment_status
						: "";
				const status = invoiceStatusFor(providerStatus);
				if (!status) return json({ ok: true, ignored: "unknown status" });

				const providerInvoiceId =
					payload.invoice_id === undefined || payload.invoice_id === null
						? null
						: String(payload.invoice_id);
				const orderId =
					typeof payload.order_id === "string" ? payload.order_id : null;

				let row: { id: string; status: string; userId: string } | undefined;
				if (providerInvoiceId) {
					[row] = await db
						.select({
							id: invoice.id,
							status: invoice.status,
							userId: invoice.userId,
						})
						.from(invoice)
						.where(eq(invoice.providerInvoiceId, providerInvoiceId))
						.limit(1);
				}
				if (!row && orderId) {
					[row] = await db
						.select({
							id: invoice.id,
							status: invoice.status,
							userId: invoice.userId,
						})
						.from(invoice)
						.where(eq(invoice.id, orderId))
						.limit(1);
				}
				if (!row) return json({ ok: true, ignored: "unknown invoice" });

				const providerPaymentId =
					payload.payment_id === undefined || payload.payment_id === null
						? null
						: String(payload.payment_id);
				const eventId = `${providerInvoiceId ?? row.id}:${providerPaymentId ?? "invoice"}:${providerStatus}`;
				await db
					.insert(paymentEvent)
					.values({
						id: eventId,
						userId: row.userId,
						invoiceId: row.id,
						providerInvoiceId: providerInvoiceId ?? row.id,
						providerPaymentId,
						status: providerStatus,
						payload: rawBody.slice(0, 32_000),
						receivedAt: new Date(),
					})
					.onConflictDoNothing();

				if (row.status === "finished" && OPEN_STATUSES.has(status)) {
					return json({ ok: true, ignored: "stale status" });
				}

				await db
					.update(invoice)
					.set({ status, providerStatus, updatedAt: new Date() })
					.where(eq(invoice.id, row.id));
				await recordAudit({
					userId: row.userId,
					action: "invoice.provider_status",
					target: row.id,
					metadata: { status: providerStatus, mapped: status },
				});
				await recordEvent({
					userId: row.userId,
					type: "invoice.updated",
					target: row.id,
					payload: { status, providerStatus },
				});
				await syncSubscriptionForInvoice({
					invoiceId: row.id,
					userId: row.userId,
					status,
				});
				return json({ ok: true, invoice: row.id, status });
			},
		},
	},
});
