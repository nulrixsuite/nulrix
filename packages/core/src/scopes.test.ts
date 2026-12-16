import assert from "node:assert/strict";
import test from "node:test";
import { ALL_SCOPES, isScope } from "./scopes.js";

test("accepts every documented scope", () => {
	assert.equal(ALL_SCOPES.length, 7);
	for (const scope of ALL_SCOPES) {
		assert.equal(isScope(scope), true);
	}
});

test("rejects unknown or non-string scopes", () => {
	assert.equal(isScope("inbox:*"), false);
	assert.equal(isScope("wallet:read"), false);
	assert.equal(isScope("auth:read"), false);
	assert.equal(isScope(""), false);
	assert.equal(isScope(null), false);
	assert.equal(isScope(123), false);
});
