import assert from "node:assert/strict";
import test from "node:test";
import { bech32Decode } from "./bech32.js";
import {
	bytesToHex,
	conversationKey,
	decryptSecret,
	deriveIdentityPrivateKey,
	deriveRootKey,
	deriveWalletPrivateKey,
	encodeNpub,
	encodeNsec,
	encodeWalletAddress,
	encryptSecret,
	hexToBytes,
	nip44Decrypt,
	nip44Encrypt,
	npubToPubkeyHex,
	pubkeyHexToNpub,
	publicKeyFromPrivate,
	sha256Hex,
} from "./crypto.js";

const MASTER = "test-master-secret-not-for-production";
const USER_ID = "user_test_123";

test("derives deterministic, domain-separated keys", () => {
	const root = deriveRootKey(MASTER);
	const identityA = deriveIdentityPrivateKey(MASTER, USER_ID);
	const identityB = deriveIdentityPrivateKey(MASTER, USER_ID);
	const otherUser = deriveIdentityPrivateKey(MASTER, "user_other");
	const otherMaster = deriveIdentityPrivateKey("another-master", USER_ID);
	const walletA = deriveWalletPrivateKey(identityA);
	const walletB = deriveWalletPrivateKey(identityB);

	assert.equal(root.length, 32);
	assert.deepEqual(identityA, identityB);
	assert.notDeepEqual(identityA, otherUser);
	assert.notDeepEqual(identityA, otherMaster);
	assert.deepEqual(walletA, walletB);
	assert.notDeepEqual(walletA, identityA);
	assert.equal(walletA.length, 32);
});

test("encodes npub, nsec, and wallet addresses", () => {
	const identity = deriveIdentityPrivateKey(MASTER, USER_ID);
	const pubkey = publicKeyFromPrivate(identity);
	const pubkeyHex = bytesToHex(pubkey);
	const npub = encodeNpub(pubkey);
	const nsec = encodeNsec(identity);
	const wallet = encodeWalletAddress(
		publicKeyFromPrivate(deriveWalletPrivateKey(identity)),
	);

	assert.equal(npubToPubkeyHex(npub), pubkeyHex);
	assert.equal(pubkeyHexToNpub(pubkeyHex), npub);
	assert.equal(bech32Decode(nsec)?.hrp, "nsec");
	assert.equal(bech32Decode(wallet)?.hrp, "nrx");
	assert.ok(wallet.startsWith("nrx1"));

	assert.equal(npubToPubkeyHex(nsec), null);
	assert.equal(npubToPubkeyHex("not-bech32"), null);
	assert.equal(pubkeyHexToNpub("abcd"), null);
	assert.equal(pubkeyHexToNpub("zz".repeat(32)), null);
});

test("encrypts and decrypts secrets with AES-GCM", () => {
	const secret = deriveIdentityPrivateKey(MASTER, USER_ID);
	const first = encryptSecret(MASTER, secret);
	const second = encryptSecret(MASTER, secret);

	assert.match(first, /^v1\./);
	assert.notEqual(first, second);
	assert.deepEqual(decryptSecret(MASTER, first), secret);
	assert.deepEqual(decryptSecret(MASTER, second), secret);
	assert.throws(() => decryptSecret("wrong-master", first));
	assert.throws(() => decryptSecret(MASTER, "v2.a.b"));
	assert.throws(() => decryptSecret(MASTER, "garbage"));
});

test("derives symmetric NIP-44 conversation keys and round-trips payloads", () => {
	const alice = deriveIdentityPrivateKey(MASTER, "alice");
	const bob = deriveIdentityPrivateKey(MASTER, "bob");
	const alicePub = bytesToHex(publicKeyFromPrivate(alice));
	const bobPub = bytesToHex(publicKeyFromPrivate(bob));

	const aliceConversation = conversationKey(alice, bobPub);
	const bobConversation = conversationKey(bob, alicePub);
	assert.deepEqual(aliceConversation, bobConversation);

	for (const message of ["hello nostr", "unicode ✓ agents", "x".repeat(300)]) {
		const payload = nip44Encrypt(aliceConversation, message);
		assert.notEqual(payload, message);
		assert.equal(nip44Decrypt(bobConversation, payload), message);
	}

	const payload = nip44Encrypt(aliceConversation, "tamper check");
	const tampered = `${payload.slice(0, -1)}${payload.endsWith("A") ? "B" : "A"}`;
	assert.throws(() => nip44Decrypt(bobConversation, tampered));
	assert.throws(() => conversationKey(alice, "not-hex"));
});

test("hashes known SHA-256 vectors", () => {
	assert.equal(
		sha256Hex(""),
		"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
	);
	assert.equal(
		sha256Hex("abc"),
		"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
	);
	assert.deepEqual(hexToBytes("00ff"), Uint8Array.of(0, 255));
	assert.throws(() => hexToBytes("0"));
	assert.throws(() => hexToBytes("zz"));
});
