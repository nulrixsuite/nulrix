import { randomUUID } from "node:crypto";
import type { PlanDefinition } from "@nulrix/core";
import { feePercentLabel, splitRailAmount } from "@nulrix/core";
import { and, desc, eq, inArray, or, type SQL } from "drizzle-orm";
import {
	availableBalance,
	type RailBalanceEntry,
	type RailStatus,
} from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import { ensureMasterWallet } from "./nostr/wallet";
import { agent, invoice, payout, railTransaction, wallet } from "./schema";

export const RAIL_STATUSES: RailStatus[] = [
	"pending",
	"settled",
	"failed",
	"refunded",
];

const ACTIVE_RAIL_STATUSES: RailStatus[] = ["pending", "settled"];

const RAIL_TRANSITIONS: Record<RailStatus, RailStatus[]> = {
	pending: ["settled", "failed"],
	settled: ["refunded"],
	failed: [],
	refunded: [],
};

export type RailRow = typeof railTransaction.$inferSelect;

export class RailError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "RailError";
	}
}

export function isRailStatus(value: unknown): value is RailStatus {
	return (
		typeof value === "string" &&
		(RAIL_STATUSES as readonly string[]).includes(value)
	);
}

function bodyObject(body: unknown): Record<string, unknown> {
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		throw new RailError("Body must be a JSON object.", 400);
	}
	return body as Record<string, unknown>;
}

function has(raw: Record<string, unknown>, key: string): boolean {
	return Object.hasOwn(raw, key);
}

function textField(
	raw: Record<string, unknown>,
	key: string,
	max: number,
	{ required = false }: { required?: boolean } = {},
): string | undefined {
	if (!has(raw, key)) {
		if (required) throw new RailError(`${key} is required.`, 400);
		return undefined;
	}
	const value = raw[key];
	if (typeof value !== "string") {
		throw new RailError(`${key} must be text.`, 400);
	}
	const trimmed = value.trim();
	if ((required && !trimmed) || trimmed.length > max) {
		throw new RailError(
			required
				? `${key} is required and must be ${max} characters or fewer.`
				: `${key} must be ${max} characters or fewer.`,
			400,
		);
	}
	return trimmed;
}

function parseAmountCents(value: unknown): number {
	const amount = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new RailError("Enter an amount greater than zero.", 400);
	}
	if (amount > 1_000_000) {
		throw new RailError("That amount is above the per-request limit.", 400);
	}
	return Math.round(amount * 100);
}

function balanceEntries(
	outgoingRows: Array<{ status: string; amountCents: number }>,
	incomingRows: Array<{ status: string; netCents: number }>,
): RailBalanceEntry[] {
	return [
		...outgoingRows.map((row) => ({
			direction: "outgoing" as const,
			status: row.status,
			amount: row.amountCents / 100,
		})),
		...incomingRows.map((row) => ({
			direction: "incoming" as const,
			status: row.status,
			net: row.netCents / 100,
		})),
	];
}

async function resolveAgentId(userId: string, raw: Record<string, unknown>) {
	if (!has(raw, "agentId")) return null;
	const value = raw.agentId;
	if (value === undefined || value === null || value === "") return null;
	if (typeof value !== "string") {
		throw new RailError("agentId must be text.", 400);
	}
	const id = value.trim();
	if (!id) return null;
	if (id.length > 64) {
		throw new RailError("agentId must be 64 characters or fewer.", 400);
	}
	const [row] = await db
		.select({ id: agent.id })
		.from(agent)
		.where(and(eq(agent.id, id), eq(agent.userId, userId)))
		.limit(1);
	if (!row) throw new RailError("Agent not found.", 404);
	return row.id;
}

async function resolveRecipient(destination: string, senderUserId: string) {
	const [row] = await db
		.select({ userId: wallet.userId })
		.from(wallet)
		.where(eq(wallet.address, destination.toLowerCase()))
		.limit(1);
	if (!row) return null;
	if (row.userId === senderUserId) {
		throw new RailError("Destination must be a different wallet.", 400);
	}
	return row.userId;
}

export async function createRailTransaction(input: {
	userId: string;
	plan: PlanDefinition;
	body: unknown;
}): Promise<RailRow> {
	const raw = bodyObject(input.body);
	const destination = textField(raw, "destination", 200, { required: true });
	if (!destination) throw new RailError("destination is required.", 400);
	const amountCents = parseAmountCents(raw.amount);
	const memo = textField(raw, "memo", 280) ?? "";
	const reference = textField(raw, "reference", 120) ?? "";
	const agentId = await resolveAgentId(input.userId, raw);
	const recipientUserId = await resolveRecipient(destination, input.userId);
	const senderWallet = await ensureMasterWallet(input.userId);
	const feeBps = input.plan.limits.transactionFeeBps;
	const { feeCents, netCents } = splitRailAmount(amountCents, feeBps);
	const now = new Date();
	const row: RailRow = {
		id: `rail-${randomUUID().slice(0, 10)}`,
		userId: input.userId,
		recipientUserId,
		walletId: senderWallet.id,
		agentId,
		sourceAddress: senderWallet.address,
		destination,
		memo,
		reference,
		amountCents,
		feeBps,
		feeCents,
		netCents,
		currency: "USD",
		status: "pending",
		detail: "",
		createdAt: now,
		updatedAt: now,
		settledAt: null,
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
		const outgoingRows = await tx
			.select({
				status: railTransaction.status,
				amountCents: railTransaction.amountCents,
			})
			.from(railTransaction)
			.where(
				and(
					eq(railTransaction.userId, input.userId),
					inArray(railTransaction.status, ACTIVE_RAIL_STATUSES),
				),
			);
		const incomingRows = await tx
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
		const balance = availableBalance(
			invoiceRows.map((entry) => ({
				status: entry.status,
				amount: entry.amountCents / 100,
			})),
			payoutRows.map((entry) => ({
				status: entry.status,
				amount: entry.amountCents / 100,
			})),
			balanceEntries(outgoingRows, incomingRows),
		);
		if (amountCents > Math.round(balance * 100)) {
			throw new RailError("That is more than your available balance.", 409);
		}
		await tx.insert(railTransaction).values(row);
	});
	await recordAudit({
		userId: input.userId,
		action: "rail.created",
		target: row.id,
		metadata: {
			amount: amountCents / 100,
			fee: feeCents / 100,
			feeBps,
			destination,
			internal: recipientUserId !== null,
		},
	});
	await recordEvent({
		userId: input.userId,
		type: "rail.created",
		target: row.id,
		payload: {
			status: "pending",
			amount: amountCents / 100,
			fee: feeCents / 100,
		},
	});
	return row;
}

export async function listRailTransactions(input: {
	userId: string;
	status?: RailStatus | null;
	limit: number;
	offset: number;
}): Promise<RailRow[]> {
	const conditions: SQL[] = [];
	const involved = or(
		eq(railTransaction.userId, input.userId),
		eq(railTransaction.recipientUserId, input.userId),
	);
	if (involved) conditions.push(involved);
	if (input.status) {
		conditions.push(eq(railTransaction.status, input.status));
	}
	return db
		.select()
		.from(railTransaction)
		.where(and(...conditions))
		.orderBy(desc(railTransaction.createdAt))
		.limit(input.limit)
		.offset(input.offset);
}

export async function getRailTransaction(
	userId: string,
	id: string,
): Promise<RailRow | null> {
	const [row] = await db
		.select()
		.from(railTransaction)
		.where(
			and(
				eq(railTransaction.id, id),
				or(
					eq(railTransaction.userId, userId),
					eq(railTransaction.recipientUserId, userId),
				),
			),
		)
		.limit(1);
	return row ?? null;
}

export async function updateRailTransaction(input: {
	userId: string;
	id: string;
	body: unknown;
}): Promise<RailRow> {
	const raw = bodyObject(input.body);
	if (!isRailStatus(raw.status)) {
		throw new RailError(
			`status must be one of ${RAIL_STATUSES.join(", ")}.`,
			400,
		);
	}
	const status: RailStatus = raw.status;
	let detail: string | undefined;
	if (has(raw, "detail")) {
		if (typeof raw.detail !== "string") {
			throw new RailError("detail must be text.", 400);
		}
		const trimmed = raw.detail.trim();
		if (trimmed.length > 280) {
			throw new RailError("detail must be 280 characters or fewer.", 400);
		}
		detail = trimmed;
	}
	const [existing] = await db
		.select()
		.from(railTransaction)
		.where(eq(railTransaction.id, input.id))
		.limit(1);
	if (!existing) throw new RailError("Rail transaction not found.", 404);
	if (
		existing.userId !== input.userId &&
		existing.recipientUserId !== input.userId
	) {
		throw new RailError("Rail transaction not found.", 404);
	}
	if (existing.userId !== input.userId) {
		throw new RailError("Only the sender can update a rail transaction.", 403);
	}
	const currentStatus = existing.status as RailStatus;
	if (status !== currentStatus) {
		const allowed = RAIL_TRANSITIONS[currentStatus] ?? [];
		if (!allowed.includes(status)) {
			throw new RailError(
				`Cannot move a rail transaction from ${currentStatus} to ${status}.`,
				409,
			);
		}
	}
	const changed =
		status !== currentStatus ||
		(detail !== undefined && detail !== existing.detail);
	if (!changed) return existing;

	const updated = await db.transaction(async (tx) => {
		if (
			currentStatus === "settled" &&
			status === "refunded" &&
			existing.recipientUserId
		) {
			const recipientId = existing.recipientUserId;
			const invoiceRows = await tx
				.select({ status: invoice.status, amountCents: invoice.amountCents })
				.from(invoice)
				.where(eq(invoice.userId, recipientId));
			const payoutRows = await tx
				.select({ status: payout.status, amountCents: payout.amountCents })
				.from(payout)
				.where(eq(payout.userId, recipientId));
			const outgoingRows = await tx
				.select({
					status: railTransaction.status,
					amountCents: railTransaction.amountCents,
				})
				.from(railTransaction)
				.where(
					and(
						eq(railTransaction.userId, recipientId),
						inArray(railTransaction.status, ACTIVE_RAIL_STATUSES),
					),
				);
			const incomingRows = await tx
				.select({
					status: railTransaction.status,
					netCents: railTransaction.netCents,
				})
				.from(railTransaction)
				.where(
					and(
						eq(railTransaction.recipientUserId, recipientId),
						eq(railTransaction.status, "settled"),
					),
				);
			const recipientBalance = availableBalance(
				invoiceRows.map((entry) => ({
					status: entry.status,
					amount: entry.amountCents / 100,
				})),
				payoutRows.map((entry) => ({
					status: entry.status,
					amount: entry.amountCents / 100,
				})),
				balanceEntries(outgoingRows, incomingRows),
			);
			if (Math.round(recipientBalance * 100) < existing.netCents) {
				throw new RailError(
					"The recipient no longer has enough balance to refund this transaction.",
					409,
				);
			}
		}
		const now = new Date();
		const [row] = await tx
			.update(railTransaction)
			.set({
				status,
				detail: detail !== undefined ? detail : existing.detail,
				updatedAt: now,
				settledAt:
					status === "settled"
						? now
						: status === "refunded"
							? existing.settledAt
							: null,
			})
			.where(
				and(
					eq(railTransaction.id, existing.id),
					eq(railTransaction.userId, input.userId),
					eq(railTransaction.status, currentStatus),
				),
			)
			.returning();
		if (!row) {
			throw new RailError("Rail transaction changed. Reload and retry.", 409);
		}
		return row;
	});
	await recordAudit({
		userId: input.userId,
		action: "rail.status",
		target: updated.id,
		metadata: { status, ...(detail !== undefined ? { detail } : {}) },
	});
	await recordEvent({
		userId: input.userId,
		type: "rail.updated",
		target: updated.id,
		payload: { status },
	});
	return updated;
}

export function serializeRailTransaction(row: RailRow, viewerUserId?: string) {
	return {
		id: row.id,
		direction:
			viewerUserId && row.userId !== viewerUserId ? "incoming" : "outgoing",
		source_address: row.sourceAddress,
		destination: row.destination,
		agent_id: row.agentId,
		memo: row.memo,
		reference: row.reference,
		amount: row.amountCents / 100,
		fee: row.feeCents / 100,
		net: row.netCents / 100,
		fee_bps: row.feeBps,
		fee_percent: feePercentLabel(row.feeBps),
		currency: row.currency,
		status: row.status,
		detail: row.detail,
		internal: row.recipientUserId !== null,
		created_at: row.createdAt?.toISOString() ?? null,
		updated_at: row.updatedAt?.toISOString() ?? null,
		settled_at: row.settledAt?.toISOString() ?? null,
	};
}
