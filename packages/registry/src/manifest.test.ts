import assert from "node:assert/strict";
import test from "node:test";
import {
	APP_MANIFEST_SCHEMA_VERSION,
	canonicalManifest,
	isAppCategory,
	isAppVisibility,
	isValidSlug,
	isValidVersion,
	MANIFEST_LIMITS,
	manifestChecksum,
	slugifyName,
	validateAppManifest,
} from "./manifest.js";

function validInput(overrides: Record<string, unknown> = {}) {
	return {
		schemaVersion: APP_MANIFEST_SCHEMA_VERSION,
		name: "  Weekly Digest  ",
		slug: "  Weekly-Digest  ",
		version: " 1.2.3 ",
		description: "  Summarizes workspace activity.  ",
		homepageUrl: " https://example.com/digest ",
		repositoryUrl: "http://localhost:3000/repo",
		category: "automation",
		tags: ["digest", "agents", "digest"],
		scopes: ["inbox:read", "inbox:read", "mesh:write"],
		entry: " dist/index.js ",
		...overrides,
	};
}

test("normalizes and validates a complete manifest", () => {
	const result = validateAppManifest(validInput());
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.deepEqual(result.errors, []);
	assert.deepEqual(result.manifest, {
		schemaVersion: 1,
		name: "Weekly Digest",
		slug: "weekly-digest",
		version: "1.2.3",
		description: "Summarizes workspace activity.",
		homepageUrl: "https://example.com/digest",
		repositoryUrl: "http://localhost:3000/repo",
		category: "automation",
		tags: ["digest", "agents"],
		scopes: ["inbox:read", "mesh:write"],
		entry: "dist/index.js",
	});
});

test("defaults schemaVersion and drops empty optional fields", () => {
	const input = {
		name: "Digest",
		slug: "digest",
		version: "0.1.0",
		description: "A small app.",
		homepageUrl: "",
		tags: [],
		scopes: [],
	};
	const result = validateAppManifest(input);
	assert.equal(result.ok, true);
	if (!result.ok) return;
	assert.deepEqual(result.manifest, {
		schemaVersion: 1,
		name: "Digest",
		slug: "digest",
		version: "0.1.0",
		description: "A small app.",
	});
});

test("rejects non-object manifests", () => {
	for (const input of [null, undefined, "text", 42, []]) {
		const result = validateAppManifest(input);
		assert.equal(result.ok, false);
		assert.deepEqual(result.errors, ["Manifest must be a JSON object."]);
	}
});

test("reports invalid core fields", () => {
	const result = validateAppManifest({
		schemaVersion: 2,
		name: "x",
		slug: "Bad Slug",
		version: "1.0",
		description: "",
	});
	assert.equal(result.ok, false);
	assert.equal(result.errors.length, 5);
});

test("validates URLs, categories, tags, scopes, and entries", () => {
	const result = validateAppManifest(
		validInput({
			homepageUrl: "http://example.com",
			repositoryUrl: "ftp://example.com/repo",
			category: "unknown",
			tags: ["UPPER"],
			scopes: ["wallet:read"],
			entry: "../secret",
		}),
	);
	assert.equal(result.ok, false);
	assert.equal(result.errors.length, 6);

	assert.equal(
		validateAppManifest(validInput({ entry: "/absolute/path" })).ok,
		false,
	);
	assert.equal(validateAppManifest(validInput({ entry: "a\\b" })).ok, false);
	assert.equal(
		validateAppManifest(validInput({ entry: "./relative" })).ok,
		false,
	);
});

test("enforces manifest size limits", () => {
	assert.equal(
		validateAppManifest(
			validInput({ name: "a".repeat(MANIFEST_LIMITS.name + 1) }),
		).ok,
		false,
	);
	assert.equal(
		validateAppManifest(
			validInput({ slug: "a".repeat(MANIFEST_LIMITS.slug + 1) }),
		).ok,
		false,
	);
	assert.equal(
		validateAppManifest(
			validInput({ description: "a".repeat(MANIFEST_LIMITS.description + 1) }),
		).ok,
		false,
	);
	assert.equal(
		validateAppManifest(
			validInput({
				tags: Array.from(
					{ length: MANIFEST_LIMITS.tags + 1 },
					(_, index) => `tag-${index}`,
				),
			}),
		).ok,
		false,
	);
	assert.equal(
		validateAppManifest(validInput({ tags: "not-a-list" })).ok,
		false,
	);
	assert.equal(
		validateAppManifest(validInput({ scopes: "not-a-list" })).ok,
		false,
	);
});

test("canonical manifests and checksums are deterministic", () => {
	const first = validateAppManifest(validInput());
	const second = validateAppManifest(
		validInput({
			entry: "dist/index.js",
			scopes: ["inbox:read", "mesh:write"],
		}),
	);
	assert.equal(first.ok, true);
	assert.equal(second.ok, true);
	if (!first.ok || !second.ok) return;

	const canonical = canonicalManifest(first.manifest);
	assert.equal(
		canonical,
		JSON.stringify({
			category: "automation",
			description: "Summarizes workspace activity.",
			entry: "dist/index.js",
			homepageUrl: "https://example.com/digest",
			name: "Weekly Digest",
			repositoryUrl: "http://localhost:3000/repo",
			schemaVersion: 1,
			scopes: ["inbox:read", "mesh:write"],
			slug: "weekly-digest",
			tags: ["digest", "agents"],
			version: "1.2.3",
		}),
	);
	assert.equal(canonical, canonicalManifest(second.manifest));

	const checksum = manifestChecksum(first.manifest);
	assert.match(checksum, /^[0-9a-f]{64}$/);
	assert.equal(checksum, manifestChecksum(second.manifest));
	assert.notEqual(
		checksum,
		manifestChecksum({ ...first.manifest, version: "1.2.4" }),
	);
});

test("validates identifiers and helper predicates", () => {
	assert.equal(slugifyName("  Weekly Digest!!  "), "weekly-digest");
	assert.equal(slugifyName("---"), "");
	assert.equal(isValidSlug("ab"), true);
	assert.equal(isValidSlug("weekly-digest"), true);
	assert.equal(isValidSlug("a"), false);
	assert.equal(isValidSlug("weekly--digest"), false);
	assert.equal(isValidSlug("Weekly-Digest"), false);

	assert.equal(isValidVersion("1.0.0"), true);
	assert.equal(isValidVersion("1.0.0-beta.1+build.5"), true);
	assert.equal(isValidVersion("1.0"), false);
	assert.equal(isValidVersion("01.0.0"), false);
	assert.equal(isValidVersion("v1.0.0"), false);

	assert.equal(isAppVisibility("public"), true);
	assert.equal(isAppVisibility("private"), true);
	assert.equal(isAppVisibility("unlisted"), true);
	assert.equal(isAppVisibility("secret"), false);

	assert.equal(isAppCategory("agent"), true);
	assert.equal(isAppCategory("finance"), true);
	assert.equal(isAppCategory("unknown"), false);
});
