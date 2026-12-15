import { gcm } from "@noble/ciphers/aes.js";
import { chacha20 } from "@noble/ciphers/chacha.js";
import { schnorr, secp256k1 } from "@noble/curves/secp256k1.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { hmac } from "@noble/hashes/hmac.js";
import { sha256 } from "@noble/hashes/sha2.js";
import { bech32Decode, bech32Encode } from "./bech32.js";

const encoder = new TextEncoder();
const decoder = new TextDecoder();

export function utf8(value: string): Uint8Array {
	return encoder.encode(value);
}

export function fromUtf8(value: Uint8Array): string {
	return decoder.decode(value);
}

export function bytesToHex(bytes: Uint8Array): string {
	let out = "";
	for (const byte of bytes) out += byte.toString(16).padStart(2, "0");
	return out;
}

export function hexToBytes(value: string): Uint8Array {
	if (value.length % 2 !== 0 || !/^[0-9a-f]+$/i.test(value)) {
		throw new Error("Invalid hex value.");
	}
	const out = new Uint8Array(value.length / 2);
	for (let i = 0; i < out.length; i += 1) {
		out[i] = Number.parseInt(value.slice(i * 2, i * 2 + 2), 16);
	}
	return out;
}

export function sha256Hex(value: string | Uint8Array): string {
	return bytesToHex(sha256(typeof value === "string" ? utf8(value) : value));
}

function toBase64(bytes: Uint8Array): string {
	let binary = "";
	for (const byte of bytes) binary += String.fromCharCode(byte);
	return btoa(binary);
}

function fromBase64(value: string): Uint8Array {
	const padded = value.replace(/-/g, "+").replace(/_/g, "/");
	const normalized = padded.padEnd(Math.ceil(padded.length / 4) * 4, "=");
	const binary = atob(normalized);
	const out = new Uint8Array(binary.length);
	for (let i = 0; i < binary.length; i += 1) {
		out[i] = binary.charCodeAt(i);
	}
	return out;
}

function concat(...parts: Uint8Array[]): Uint8Array {
	const total = parts.reduce((sum, part) => sum + part.length, 0);
	const out = new Uint8Array(total);
	let offset = 0;
	for (const part of parts) {
		out.set(part, offset);
		offset += part.length;
	}
	return out;
}

function randomBytes(length: number): Uint8Array {
	const out = new Uint8Array(length);
	crypto.getRandomValues(out);
	return out;
}

function deriveValidKey(
	ikm: Uint8Array,
	salt: string,
	info: string,
): Uint8Array {
	for (let attempt = 0; attempt < 8; attempt += 1) {
		const label = attempt === 0 ? info : `${info}:${attempt}`;
		const candidate = hkdf(sha256, ikm, utf8(salt), utf8(label), 32);
		if (secp256k1.utils.isValidSecretKey(candidate)) return candidate;
	}
	throw new Error("Could not derive a valid secp256k1 key.");
}

export function deriveRootKey(masterSecret: string): Uint8Array {
	return hkdf(
		sha256,
		utf8(masterSecret),
		utf8("nulrix/v1/root"),
		utf8("nostr-identity-and-wallet"),
		32,
	);
}

export function deriveIdentityPrivateKey(
	masterSecret: string,
	userId: string,
): Uint8Array {
	return deriveValidKey(
		deriveRootKey(masterSecret),
		"nulrix/v1/nostr-identity",
		`user:${userId}`,
	);
}

export function deriveWalletPrivateKey(
	identityPrivateKey: Uint8Array,
): Uint8Array {
	return deriveValidKey(
		identityPrivateKey,
		"nulrix/v1/wallet",
		"master-wallet",
	);
}

export function publicKeyFromPrivate(privateKey: Uint8Array): Uint8Array {
	return schnorr.getPublicKey(privateKey);
}

export function encodeNpub(publicKey: Uint8Array | string): string {
	const bytes =
		typeof publicKey === "string" ? hexToBytes(publicKey) : publicKey;
	return bech32Encode("npub", bytes);
}

export function encodeNsec(privateKey: Uint8Array): string {
	return bech32Encode("nsec", privateKey);
}

export function encodeWalletAddress(publicKey: Uint8Array | string): string {
	const bytes =
		typeof publicKey === "string" ? hexToBytes(publicKey) : publicKey;
	return bech32Encode("nrx", bytes);
}

export function npubToPubkeyHex(npub: string): string | null {
	const decoded = bech32Decode(npub);
	if (!decoded || decoded.hrp !== "npub") return null;
	return bytesToHex(decoded.bytes);
}

export function pubkeyHexToNpub(pubkey: string): string | null {
	try {
		const bytes = hexToBytes(pubkey);
		if (bytes.length !== 32) return null;
		return bech32Encode("npub", bytes);
	} catch {
		return null;
	}
}

export function encryptSecret(masterSecret: string, value: Uint8Array): string {
	const key = hkdf(
		sha256,
		deriveRootKey(masterSecret),
		utf8("nulrix/v1/storage"),
		utf8("aes-256-gcm"),
		32,
	);
	const iv = randomBytes(12);
	const ciphertext = gcm(key, iv).encrypt(value);
	return `v1.${toBase64(iv)}.${toBase64(ciphertext)}`;
}

export function decryptSecret(masterSecret: string, value: string): Uint8Array {
	const [version, ivPart, cipherPart] = value.split(".");
	if (version !== "v1" || !ivPart || !cipherPart) {
		throw new Error("Unsupported encrypted key format.");
	}
	const key = hkdf(
		sha256,
		deriveRootKey(masterSecret),
		utf8("nulrix/v1/storage"),
		utf8("aes-256-gcm"),
		32,
	);
	return gcm(key, fromBase64(ivPart)).decrypt(fromBase64(cipherPart));
}

export function conversationKey(
	privateKey: Uint8Array,
	peerPubkeyHex: string,
): Uint8Array {
	try {
		const peerBytes = hexToBytes(peerPubkeyHex);
		if (peerBytes.length !== 32) throw new Error("Invalid pubkey.");
		const compressed = new Uint8Array(33);
		compressed[0] = 0x02;
		compressed.set(peerBytes, 1);
		const shared = secp256k1.getSharedSecret(privateKey, compressed);
		const xOnly = shared.slice(1, 33);
		return hmac(sha256, sha256(utf8("nip44-v2")), xOnly);
	} catch {
		throw new Error("Could not derive a conversation key.");
	}
}

function hkdfExpand(
	prk: Uint8Array,
	info: Uint8Array,
	length: number,
): Uint8Array {
	const blocks: Uint8Array[] = [];
	let previous = new Uint8Array(0);
	let total = 0;
	for (let counter = 1; total < length; counter += 1) {
		previous = hmac(
			sha256,
			prk,
			concat(previous, info, Uint8Array.of(counter)),
		);
		blocks.push(previous);
		total += previous.length;
	}
	return concat(...blocks).slice(0, length);
}

function messageKeys(conversation: Uint8Array, nonce: Uint8Array) {
	const material = hkdfExpand(conversation, nonce, 76);
	return {
		chachaKey: material.slice(0, 32),
		chachaNonce: material.slice(32, 44),
		hmacKey: material.slice(44, 76),
	};
}

function paddedLength(length: number): number {
	if (length <= 32) return 32;
	const nextPower = 2 ** Math.ceil(Math.log2(length));
	const chunk = nextPower <= 256 ? 32 : Math.floor(nextPower / 8);
	return chunk * Math.ceil(length / chunk);
}

function padPlaintext(plaintext: Uint8Array): Uint8Array {
	const target = paddedLength(plaintext.length + 2);
	const out = new Uint8Array(target);
	out[0] = plaintext.length & 0xff;
	out[1] = (plaintext.length >> 8) & 0xff;
	out.set(plaintext, 2);
	return out;
}

function unpadPlaintext(padded: Uint8Array): Uint8Array {
	if (padded.length < 2) throw new Error("Ciphertext is too short.");
	const length = padded[0] | (padded[1] << 8);
	if (length < 1 || length + 2 > padded.length) {
		throw new Error("Invalid message padding.");
	}
	for (let i = length + 2; i < padded.length; i += 1) {
		if (padded[i] !== 0) throw new Error("Invalid message padding.");
	}
	return padded.slice(2, length + 2);
}

export function nip44Encrypt(
	conversation: Uint8Array,
	plaintext: string,
): string {
	const nonce = randomBytes(32);
	const keys = messageKeys(conversation, nonce);
	const padded = padPlaintext(utf8(plaintext));
	const ciphertext = chacha20(keys.chachaKey, keys.chachaNonce, padded);
	const mac = hmac(sha256, keys.hmacKey, concat(nonce, ciphertext));
	return toBase64(concat(Uint8Array.of(2), nonce, ciphertext, mac));
}

export function nip44Decrypt(
	conversation: Uint8Array,
	payload: string,
): string {
	let raw: Uint8Array;
	try {
		raw = fromBase64(payload);
	} catch {
		throw new Error("Invalid NIP-44 payload.");
	}
	if (raw.length < 1 + 32 + 32 + 2 || raw[0] !== 2) {
		throw new Error("Unsupported NIP-44 payload version.");
	}
	const nonce = raw.slice(1, 33);
	const ciphertext = raw.slice(33, raw.length - 32);
	const mac = raw.slice(raw.length - 32);
	const keys = messageKeys(conversation, nonce);
	const expected = hmac(sha256, keys.hmacKey, concat(nonce, ciphertext));
	let diff = 0;
	for (let i = 0; i < 32; i += 1) diff |= expected[i] ^ mac[i];
	if (diff !== 0) throw new Error("NIP-44 authentication failed.");
	const padded = chacha20(keys.chachaKey, keys.chachaNonce, ciphertext);
	return fromUtf8(unpadPlaintext(padded));
}
