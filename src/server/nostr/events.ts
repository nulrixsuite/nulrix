import { schnorr } from "@noble/curves/secp256k1.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex, hexToBytes, publicKeyFromPrivate, utf8 } from "./crypto";

export type NostrEventTemplate = {
	kind: number;
	created_at: number;
	tags: string[][];
	content: string;
};

export type UnsignedNostrEvent = NostrEventTemplate & {
	pubkey: string;
};

export type NostrEvent = UnsignedNostrEvent & {
	id: string;
	sig: string;
};

export function serializeEvent(event: UnsignedNostrEvent): string {
	return JSON.stringify([
		0,
		event.pubkey,
		event.created_at,
		event.kind,
		event.tags,
		event.content,
	]);
}

export function computeEventId(event: UnsignedNostrEvent): string {
	return bytesToHex(sha256(utf8(serializeEvent(event))));
}

export function signEvent(
	privateKey: Uint8Array,
	template: NostrEventTemplate,
): NostrEvent {
	const pubkey = bytesToHex(publicKeyFromPrivate(privateKey));
	const unsigned: UnsignedNostrEvent = {
		pubkey,
		created_at: template.created_at,
		kind: template.kind,
		tags: template.tags,
		content: template.content,
	};
	const id = computeEventId(unsigned);
	const sig = bytesToHex(schnorr.sign(hexToBytes(id), privateKey));
	return { ...unsigned, id, sig };
}

export function verifyEvent(event: NostrEvent): boolean {
	try {
		const unsigned: UnsignedNostrEvent = {
			pubkey: event.pubkey,
			created_at: event.created_at,
			kind: event.kind,
			tags: event.tags,
			content: event.content,
		};
		if (computeEventId(unsigned) !== event.id) return false;
		return schnorr.verify(
			hexToBytes(event.sig),
			hexToBytes(event.id),
			hexToBytes(event.pubkey),
		);
	} catch {
		return false;
	}
}

export function nowSeconds(): number {
	return Math.floor(Date.now() / 1000);
}

export function rumorFromTemplate(
	template: NostrEventTemplate & { pubkey: string },
) {
	const unsigned: UnsignedNostrEvent = {
		pubkey: template.pubkey,
		created_at: template.created_at,
		kind: template.kind,
		tags: template.tags,
		content: template.content,
	};
	return { ...unsigned, id: computeEventId(unsigned) };
}
