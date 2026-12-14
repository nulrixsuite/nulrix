import { createHmac, timingSafeEqual } from "node:crypto";
import type { InvoiceStatus } from "../lib/data";
import { env } from "./env";

const API_BASE = "https://api.nowpayments.io/v1";

export function paymentsConfigured(): boolean {
	return Boolean(env.nowPaymentsApi && env.nowPaymentsIpn);
}

function appOrigin(): string {
	return env.betterAuthUrl.replace(/\/+$/, "");
}

function sortKeys(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sortKeys);
	if (value && typeof value === "object") {
		const record = value as Record<string, unknown>;
		const sorted: Record<string, unknown> = {};
		for (const key of Object.keys(record).sort()) {
			sorted[key] = sortKeys(record[key]);
		}
		return sorted;
	}
	return value;
}

export async function createHostedInvoice(input: {
	orderId: string;
	amount: number;
	description: string;
}): Promise<{ id: string; invoiceUrl: string }> {
	if (!env.nowPaymentsApi) {
		throw new Error("NOWPayments is not configured. Missing NOWPAYMENTS_API.");
	}
	const origin = appOrigin();
	const response = await fetch(`${API_BASE}/invoice`, {
		method: "POST",
		headers: {
			"content-type": "application/json",
			"x-api-key": env.nowPaymentsApi,
		},
		body: JSON.stringify({
			price_amount: input.amount,
			price_currency: "usd",
			order_id: input.orderId,
			order_description: input.description.slice(0, 200),
			ipn_callback_url: `${origin}/api/webhooks/nowpayments`,
			success_url: `${origin}/app/wallet`,
			cancel_url: `${origin}/app/wallet`,
		}),
	});
	const payload = (await response.json().catch(() => null)) as {
		id?: string | number;
		invoice_url?: string;
		message?: string;
	} | null;
	if (!response.ok || !payload?.id || !payload.invoice_url) {
		throw new Error(
			payload?.message ?? "NOWPayments rejected the invoice request.",
		);
	}
	return { id: String(payload.id), invoiceUrl: payload.invoice_url };
}

export function verifyIpnSignature(
	rawBody: string,
	signature: string | null,
): boolean {
	if (!env.nowPaymentsIpn || !signature) return false;
	let payload: unknown;
	try {
		payload = JSON.parse(rawBody);
	} catch {
		return false;
	}
	const expected = createHmac("sha512", env.nowPaymentsIpn)
		.update(JSON.stringify(sortKeys(payload)))
		.digest();
	const provided = Buffer.from(signature.trim(), "hex");
	if (provided.length !== expected.length) return false;
	return timingSafeEqual(provided, expected);
}

export function invoiceStatusFor(paymentStatus: string): InvoiceStatus | null {
	switch (paymentStatus) {
		case "waiting":
			return "waiting";
		case "confirming":
		case "confirmed":
		case "sending":
			return "confirming";
		case "partially_paid":
			return "partially_paid";
		case "finished":
			return "finished";
		case "failed":
			return "failed";
		case "refunded":
			return "refunded";
		case "expired":
			return "expired";
		default:
			return null;
	}
}
