import { eq } from "drizzle-orm";
import { db } from "../db";
import { nostrIdentity, profile, user } from "../schema";
import {
	bytesToHex,
	decryptSecret,
	deriveIdentityPrivateKey,
	encodeNpub,
	encryptSecret,
	publicKeyFromPrivate,
} from "./crypto";
import { type NostrEvent, type NostrEventTemplate, signEvent } from "./events";

export const IDENTITY_DERIVATION = "hkdf-sha256/v1";

export type IdentityRecord = typeof nostrIdentity.$inferSelect;

export type IdentitySigner = {
	record: IdentityRecord;
	pubkey: string;
	npub: string;
	privateKey: Uint8Array;
};

async function syncNpub(userId: string, npub: string): Promise<void> {
	const now = new Date();
	await Promise.all([
		db.update(user).set({ npub, updatedAt: now }).where(eq(user.id, userId)),
		db
			.update(profile)
			.set({ npub, updatedAt: now })
			.where(eq(profile.userId, userId)),
	]);
}

export async function ensureNostrIdentity(
	userId: string,
): Promise<IdentityRecord> {
	const [existing] = await db
		.select()
		.from(nostrIdentity)
		.where(eq(nostrIdentity.userId, userId))
		.limit(1);
	if (existing) return existing;

	const privateKey = deriveIdentityPrivateKey(userId);
	const pubkey = bytesToHex(publicKeyFromPrivate(privateKey));
	const npub = encodeNpub(pubkey);
	const now = new Date();
	await db
		.insert(nostrIdentity)
		.values({
			userId,
			pubkey,
			npub,
			keyCiphertext: encryptSecret(privateKey),
			derivation: IDENTITY_DERIVATION,
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing();

	const [created] = await db
		.select()
		.from(nostrIdentity)
		.where(eq(nostrIdentity.userId, userId))
		.limit(1);
	if (!created) throw new Error("Could not provision a Nostr identity.");
	await syncNpub(userId, created.npub);
	return created;
}

export async function loadIdentitySigner(
	userId: string,
): Promise<IdentitySigner> {
	const record = await ensureNostrIdentity(userId);
	const privateKey = decryptSecret(record.keyCiphertext);
	return {
		record,
		pubkey: record.pubkey,
		npub: record.npub,
		privateKey,
	};
}

export async function signIdentityEvent(
	userId: string,
	template: NostrEventTemplate,
): Promise<NostrEvent> {
	const signer = await loadIdentitySigner(userId);
	return signEvent(signer.privateKey, template);
}
