import { secp256k1 } from "@noble/curves/secp256k1.js";
import {
	conversationKey,
	nip44Decrypt,
	nip44Encrypt,
	npubToPubkeyHex,
} from "./crypto";
import {
	type NostrEvent,
	nowSeconds,
	rumorFromTemplate,
	signEvent,
	verifyEvent,
} from "./events";
import { loadIdentitySigner } from "./identity";
import { publishNostrEvent } from "./relay";

export type IntentEnvelope = {
	v: 1;
	subject: string;
	kind: string;
	payload: string;
	preview: string;
	size: string;
};

export async function publishEncryptedIntent(input: {
	userId: string;
	to: string;
	envelope: IntentEnvelope;
}): Promise<NostrEvent | null> {
	const recipientPubkey = npubToPubkeyHex(input.to);
	if (!recipientPubkey) return null;

	const signer = await loadIdentitySigner(input.userId);
	const createdAt = nowSeconds();
	const rumor = rumorFromTemplate({
		pubkey: signer.pubkey,
		created_at: createdAt,
		kind: 14,
		tags: [
			["p", recipientPubkey],
			["subject", input.envelope.subject.slice(0, 120)],
		],
		content: JSON.stringify(input.envelope),
	});
	const seal = signEvent(signer.privateKey, {
		kind: 13,
		created_at: createdAt,
		tags: [],
		content: nip44Encrypt(
			conversationKey(signer.privateKey, recipientPubkey),
			JSON.stringify(rumor),
		),
	});
	const ephemeralKey = secp256k1.utils.randomSecretKey();
	const wrap = signEvent(ephemeralKey, {
		kind: 1059,
		created_at: createdAt,
		tags: [["p", recipientPubkey]],
		content: nip44Encrypt(
			conversationKey(ephemeralKey, recipientPubkey),
			JSON.stringify(seal),
		),
	});
	await publishNostrEvent(wrap, input.userId);
	return wrap;
}

export function openEncryptedIntent(
	recipientPrivateKey: Uint8Array,
	wrap: NostrEvent,
): { senderPubkey: string; rumor: unknown } {
	if (wrap.kind !== 1059 || !verifyEvent(wrap)) {
		throw new Error("Invalid gift wrap.");
	}
	const seal = JSON.parse(
		nip44Decrypt(
			conversationKey(recipientPrivateKey, wrap.pubkey),
			wrap.content,
		),
	) as NostrEvent;
	if (!verifyEvent(seal) || seal.kind !== 13) {
		throw new Error("Invalid seal.");
	}
	const senderPubkey = seal.pubkey;
	const rumor = JSON.parse(
		nip44Decrypt(
			conversationKey(recipientPrivateKey, senderPubkey),
			seal.content,
		),
	) as unknown;
	return { senderPubkey, rumor };
}
