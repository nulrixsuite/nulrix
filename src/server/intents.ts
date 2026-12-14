import { randomUUID } from "node:crypto";
import {
	type DeliveryStatus,
	formatRelative,
	type InboxItem,
	leaseFor,
} from "../lib/data";
import { db } from "./db";
import { recordEvent } from "./events";
import { intent } from "./schema";

const TRANSITIONS: Record<DeliveryStatus, DeliveryStatus[]> = {
	received: ["claimed", "failed"],
	claimed: ["running", "failed"],
	running: ["acked", "failed"],
	acked: [],
	failed: ["received"],
};

export const DELIVERY_STATUSES: DeliveryStatus[] = [
	"received",
	"claimed",
	"running",
	"acked",
	"failed",
];

export function canTransition(from: DeliveryStatus, to: DeliveryStatus) {
	return TRANSITIONS[from].includes(to);
}

export function toInboxItem(row: {
	id: string;
	subject: string;
	senderName: string;
	senderNpub: string;
	recipientNpub: string;
	preview: string;
	kind: string;
	size: string;
	payload: string;
	status: string;
	lease: string;
	createdAt: Date;
}): InboxItem {
	return {
		id: row.id,
		subject: row.subject,
		from: row.senderName,
		to: row.recipientNpub,
		preview: row.preview,
		kind: row.kind,
		size: row.size,
		receivedAt: formatRelative(row.createdAt),
		status: row.status as InboxItem["status"],
		lease: row.lease,
		payload: row.payload,
	};
}

export type IntentRecord = {
	id: string;
	userId: string;
	subject: string;
	senderName: string;
	senderNpub: string;
	recipientNpub: string;
	preview: string;
	kind: string;
	size: string;
	payload: string;
	status: string;
	lease: string;
	createdAt: Date;
	updatedAt: Date;
};

export function serializeIntent(row: IntentRecord) {
	return {
		id: row.id,
		subject: row.subject,
		from: row.senderName,
		sender_npub: row.senderNpub,
		to: row.recipientNpub,
		preview: row.preview,
		kind: row.kind,
		size: row.size,
		status: row.status,
		lease: row.lease,
		payload: row.payload,
		created_at: row.createdAt.toISOString(),
	};
}

export async function queueIntent(input: {
	userId: string;
	senderName: string;
	senderNpub: string;
	subject: string;
	to: string;
	payload: string;
}): Promise<IntentRecord> {
	const payload = input.payload.trim();
	const row: IntentRecord = {
		id: `intent-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		subject: input.subject.trim() || "Untitled intent",
		senderName: input.senderName,
		senderNpub: input.senderNpub,
		recipientNpub: input.to.trim(),
		preview: payload.slice(0, 96) || "An intent queued from the console.",
		kind: "intent",
		size: `${Math.max(1, new TextEncoder().encode(payload).length)} B`,
		payload: payload || "{}",
		status: "received",
		lease: leaseFor("received"),
		createdAt: new Date(),
		updatedAt: new Date(),
	};
	await db.insert(intent).values(row);
	await recordEvent({
		userId: input.userId,
		type: "intent.received",
		target: row.id,
		payload: { subject: row.subject, from: row.senderName },
	});
	return row;
}
