import { randomUUID } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import { availableBalance, type RailBalanceEntry } from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import { invoice, payout, railTransaction } from "./schema";

export class PayoutError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "PayoutError";
	}
}

function parseAmount(value: unknown): number {
	const amount = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new PayoutError("Enter an amount greater than zero.", 400);
	}
	if (amount > 1_000_000) {
		throw new PayoutError("That amount is above the per-request limit.", 400);
	}
	return Math.round(amount * 100) / 100;
}

function parseDestination(value: unknown): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new PayoutError("Destination is required.", 400);
	}
	const destination = value.trim();
	if (destination.length > 200) {
		throw new PayoutError("Destination must be 200 characters or fewer.", 400);
	}
	return destination;
}

export async function createPayout(input: {
	userId: string;
	amount: unknown;
	destination: unknown;
}): Promise<typeof payout.$inferSelect> {
	const amount = parseAmount(input.amount);
	const destination = parseDestination(input.destination);
	const row: typeof payout.$inferSelect = {
		id: `payout-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		amountCents: Math.round(amount * 100),
		destination,
		status: "requested",
		createdAt: new Date(),
	};
	await db.transaction(async (tx) => {
		const invoiceRows = await tx
			.select({ status: invoice.status, amountCents: invoice.amountCents })
			.from(invoice)
			.where(eq(invoice.userId, input.userId));
		const payoutRows = await tx
			.select({ status: payout.status, amountCents: payout.amountCents })
			.from(payout)
			.where(eq(payout.userId, input.userId));
		const outgoingRails = await tx
			.select({
				status: railTransaction.status,
				amountCents: railTransaction.amountCents,
			})
			.from(railTransaction)
			.where(
				and(
					eq(railTransaction.userId, input.userId),
					inArray(railTransaction.status, ["pending", "settled"]),
				),
			);
		const incomingRails = await tx
			.select({
				status: railTransaction.status,
				netCents: railTransaction.netCents,
			})
			.from(railTransaction)
			.where(
				and(
					eq(railTransaction.recipientUserId, input.userId),
					eq(railTransaction.status, "settled"),
				),
			);
		const rails: RailBalanceEntry[] = [
			...outgoingRails.map((entry) => ({
				direction: "outgoing" as const,
				status: entry.status,
				amount: entry.amountCents / 100,
			})),
			...incomingRails.map((entry) => ({
				direction: "incoming" as const,
				status: entry.status,
				net: entry.netCents / 100,
			})),
		];
		const balance = availableBalance(
			invoiceRows.map((entry) => ({
				status: entry.status,
				amount: entry.amountCents / 100,
			})),
			payoutRows.map((entry) => ({
				status: entry.status,
				amount: entry.amountCents / 100,
			})),
			rails,
		);
		if (amount > balance) {
			throw new PayoutError("That is more than your available balance.", 409);
		}
		await tx.insert(payout).values(row);
	});
	await recordAudit({
		userId: input.userId,
		action: "payout.requested",
		target: row.id,
		metadata: { amount, destination },
	});
	await recordEvent({
		userId: input.userId,
		type: "payout.requested",
		target: row.id,
		payload: { amount },
	});
	return row;
}

export function serializePayout(row: typeof payout.$inferSelect) {
	return {
		id: row.id,
		amount: row.amountCents / 100,
		currency: "USD",
		destination: row.destination,
		status: row.status,
		created_at: row.createdAt?.toISOString() ?? null,
	};
}
