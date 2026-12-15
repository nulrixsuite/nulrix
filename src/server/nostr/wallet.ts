import { eq } from "drizzle-orm";
import { db } from "../db";
import { wallet } from "../schema";
import {
	bytesToHex,
	deriveWalletPrivateKey,
	encodeWalletAddress,
	publicKeyFromPrivate,
} from "./crypto";
import { loadIdentitySigner } from "./identity";

export type WalletRecord = typeof wallet.$inferSelect;

export async function ensureMasterWallet(
	userId: string,
): Promise<WalletRecord> {
	const [existing] = await db
		.select()
		.from(wallet)
		.where(eq(wallet.userId, userId))
		.limit(1);
	if (existing) return existing;

	const signer = await loadIdentitySigner(userId);
	const privateKey = deriveWalletPrivateKey(signer.privateKey);
	const publicKey = bytesToHex(publicKeyFromPrivate(privateKey));
	const now = new Date();
	await db
		.insert(wallet)
		.values({
			id: `wallet-${publicKey.slice(0, 12)}`,
			userId,
			address: encodeWalletAddress(publicKey),
			publicKey,
			derivation: "hkdf-sha256/v1",
			createdAt: now,
			updatedAt: now,
		})
		.onConflictDoNothing();

	const [created] = await db
		.select()
		.from(wallet)
		.where(eq(wallet.userId, userId))
		.limit(1);
	if (!created) throw new Error("Could not provision the master wallet.");
	return created;
}

export function serializeWallet(row: WalletRecord) {
	return {
		id: row.id,
		address: row.address,
		public_key: row.publicKey,
		derivation: row.derivation,
		created_at: row.createdAt?.toISOString() ?? null,
	};
}
