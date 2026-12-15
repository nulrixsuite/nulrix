import { randomUUID } from "node:crypto";
import {
	type DeliveryStatus,
	formatRelative,
	type InboxItem,
	leaseFor,
} from "../lib/data";
import { db } from "./db";
import { recordEvent } from "./events";
import { publishEncryptedIntent } from "./nostr/inbox";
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
	nostrEventId: string | null;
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
		nostr_event_id: row.nostrEventId,
		transport: row.nostrEventId ? "nostr-nip17" : "local",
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
	const subject = input.subject.trim() || "Untitled intent";
	const recipientNpub = input.to.trim();
	const preview = payload.slice(0, 96) || "An intent queued from the console.";
	const size = `${Math.max(1, new TextEncoder().encode(payload).length)} B`;
	const kind = "intent";
	const giftWrap = await publishEncryptedIntent({
		userId: input.userId,
		to: recipientNpub,
		envelope: {
			v: 1,
			subject,
			kind,
			payload: payload || "{}",
			preview,
			size,
		},
	});
	const now = new Date();
	const row: IntentRecord = {
		id: `intent-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		subject,
		senderName: input.senderName,
		senderNpub: input.senderNpub,
		recipientNpub,
		preview,
		kind,
		size,
		payload: payload || "{}",
		status: "received",
		lease: leaseFor("received"),
		nostrEventId: giftWrap?.id ?? null,
		createdAt: now,
		updatedAt: now,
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
