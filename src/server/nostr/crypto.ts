import {
	bytesToHex,
	conversationKey,
	decryptSecret as coreDecryptSecret,
	deriveIdentityPrivateKey as coreDeriveIdentityPrivateKey,
	encryptSecret as coreEncryptSecret,
	deriveWalletPrivateKey,
	encodeNpub,
	encodeNsec,
	encodeWalletAddress,
	fromUtf8,
	hexToBytes,
	nip44Decrypt,
	nip44Encrypt,
	npubToPubkeyHex,
	pubkeyHexToNpub,
	publicKeyFromPrivate,
	utf8,
} from "@nulrix/core";
import { authSecret, env } from "../env";

function masterSecret(): string {
	if (env.nulrixMek) return env.nulrixMek;
	return authSecret();
}

export function deriveIdentityPrivateKey(userId: string): Uint8Array {
	return coreDeriveIdentityPrivateKey(masterSecret(), userId);
}

export function encryptSecret(value: Uint8Array): string {
	return coreEncryptSecret(masterSecret(), value);
}

export function decryptSecret(value: string): Uint8Array {
	return coreDecryptSecret(masterSecret(), value);
}

export {
	bytesToHex,
	conversationKey,
	deriveWalletPrivateKey,
	encodeNpub,
	encodeNsec,
	encodeWalletAddress,
	fromUtf8,
	hexToBytes,
	nip44Decrypt,
	nip44Encrypt,
	npubToPubkeyHex,
	publicKeyFromPrivate,
	pubkeyHexToNpub,
	utf8,
};
