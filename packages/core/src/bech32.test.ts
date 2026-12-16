import assert from "node:assert/strict";
import test from "node:test";
import { bech32Decode, bech32Encode } from "./bech32.js";
import { hexToBytes } from "./crypto.js";

const NIP19_PUBKEY =
	"3bf0c63fcb93463407af97a5e5ee64fa883d107ef9e558472c4eb9aaaefa459d";
const NIP19_NPUB =
	"npub180cvv07tjdrrgpa0j7j7tmnyl2yr6yr7l8j4s3evf6u64th6gkwsyjh6w6";
const NIP19_PRIVKEY =
	"67dea2ed018072d675f5415ecfaed7d2597555e202d85b3d65ea4e58d2d92ffa";
const NIP19_NSEC =
	"nsec1vl029mgpspedva04g90vltkh6fvh240zqtv9k0t9af8935ke9laqsnlfe5";

test("matches NIP-19 bech32 vectors", () => {
	assert.equal(bech32Encode("npub", hexToBytes(NIP19_PUBKEY)), NIP19_NPUB);
	assert.equal(bech32Encode("nsec", hexToBytes(NIP19_PRIVKEY)), NIP19_NSEC);

	const decodedNpub = bech32Decode(NIP19_NPUB);
	assert.equal(decodedNpub?.hrp, "npub");
	assert.deepEqual(decodedNpub?.bytes, hexToBytes(NIP19_PUBKEY));

	const decodedNsec = bech32Decode(NIP19_NSEC);
	assert.equal(decodedNsec?.hrp, "nsec");
	assert.deepEqual(decodedNsec?.bytes, hexToBytes(NIP19_PRIVKEY));
});

test("decodes uppercase bech32 input", () => {
	const decoded = bech32Decode(NIP19_NPUB.toUpperCase());
	assert.equal(decoded?.hrp, "npub");
	assert.deepEqual(decoded?.bytes, hexToBytes(NIP19_PUBKEY));
});

test("rejects malformed or unsupported bech32 values", () => {
	assert.equal(bech32Decode(""), null);
	assert.equal(bech32Decode("x"), null);
	assert.equal(bech32Decode("npub1invalid"), null);
	assert.equal(bech32Decode(`${NIP19_NPUB.slice(0, -1)}q`), null);

	const mixedCase = `${NIP19_NPUB.slice(0, 3)}B${NIP19_NPUB.slice(4)}`;
	assert.equal(bech32Decode(mixedCase), null);

	const shortPayload = bech32Encode("note", new Uint8Array(4));
	assert.equal(bech32Decode(shortPayload), null);
});
