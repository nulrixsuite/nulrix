import { ALL_SCOPES, isScope, sha256Hex } from "@nulrix/core";

export const APP_MANIFEST_SCHEMA_VERSION = 1;

export const APP_VISIBILITIES = ["public", "private", "unlisted"] as const;
export type AppVisibility = (typeof APP_VISIBILITIES)[number];

export const APP_CATEGORIES = [
	"agent",
	"automation",
	"finance",
	"messaging",
	"developer-tools",
	"other",
] as const;
export type AppCategory = (typeof APP_CATEGORIES)[number];

export const APP_STATUSES = ["draft", "published"] as const;
export type AppStatus = (typeof APP_STATUSES)[number];

export type AppManifest = {
	schemaVersion: typeof APP_MANIFEST_SCHEMA_VERSION;
	name: string;
	slug: string;
	version: string;
	description: string;
	homepageUrl?: string;
	repositoryUrl?: string;
	category?: AppCategory;
	tags?: string[];
	scopes?: (typeof ALL_SCOPES)[number][];
	entry?: string;
};

export const MANIFEST_LIMITS = {
	name: 80,
	slug: 48,
	version: 64,
	description: 500,
	url: 300,
	tags: 8,
	tag: 24,
	entry: 200,
} as const;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const VERSION_PATTERN =
	/^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;
const TAG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isAppVisibility(value: unknown): value is AppVisibility {
	return (
		typeof value === "string" &&
		(APP_VISIBILITIES as readonly string[]).includes(value)
	);
}

export function isAppCategory(value: unknown): value is AppCategory {
	return (
		typeof value === "string" &&
		(APP_CATEGORIES as readonly string[]).includes(value)
	);
}

export function slugifyName(name: string): string {
	return name
		.toLowerCase()
		.trim()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "")
		.slice(0, MANIFEST_LIMITS.slug)
		.replace(/-+$/g, "");
}

export function isValidSlug(value: string): boolean {
	return (
		value.length >= 2 &&
		value.length <= MANIFEST_LIMITS.slug &&
		SLUG_PATTERN.test(value)
	);
}

export function isValidVersion(value: string): boolean {
	return value.length <= MANIFEST_LIMITS.version && VERSION_PATTERN.test(value);
}

function validUrl(value: string): boolean {
	if (value.length > MANIFEST_LIMITS.url) return false;
	try {
		const url = new URL(value);
		if (url.protocol === "https:") return true;
		return (
			url.protocol === "http:" &&
			(url.hostname === "localhost" || url.hostname === "127.0.0.1")
		);
	} catch {
		return false;
	}
}

function safeEntry(value: string): boolean {
	if (!value || value.length > MANIFEST_LIMITS.entry) return false;
	if (value.startsWith("/") || value.includes("\\")) return false;
	return !value.split("/").some((part) => part === ".." || part === ".");
}

export type ManifestResult =
	| { ok: true; manifest: AppManifest; errors: [] }
	| { ok: false; manifest: null; errors: string[] };

export function validateAppManifest(input: unknown): ManifestResult {
	if (!input || typeof input !== "object" || Array.isArray(input)) {
		return {
			ok: false,
			manifest: null,
			errors: ["Manifest must be a JSON object."],
		};
	}
	const raw = input as Record<string, unknown>;
	const errors: string[] = [];

	if (
		raw.schemaVersion !== undefined &&
		raw.schemaVersion !== APP_MANIFEST_SCHEMA_VERSION
	) {
		errors.push(`schemaVersion must be ${APP_MANIFEST_SCHEMA_VERSION}.`);
	}

	const name = typeof raw.name === "string" ? raw.name.trim() : "";
	if (name.length < 2 || name.length > MANIFEST_LIMITS.name) {
		errors.push(`name must be 2 to ${MANIFEST_LIMITS.name} characters.`);
	}

	const slug =
		typeof raw.slug === "string" ? raw.slug.trim().toLowerCase() : "";
	if (!isValidSlug(slug)) {
		errors.push(
			"slug must be 2 to 48 lowercase letters, digits, or single hyphens.",
		);
	}

	const version = typeof raw.version === "string" ? raw.version.trim() : "";
	if (!isValidVersion(version)) {
		errors.push("version must be a semantic version such as 1.0.0.");
	}

	const description =
		typeof raw.description === "string" ? raw.description.trim() : "";
	if (
		description.length < 1 ||
		description.length > MANIFEST_LIMITS.description
	) {
		errors.push(
			`description must be 1 to ${MANIFEST_LIMITS.description} characters.`,
		);
	}

	let homepageUrl: string | undefined;
	if (raw.homepageUrl !== undefined && raw.homepageUrl !== "") {
		if (
			typeof raw.homepageUrl !== "string" ||
			!validUrl(raw.homepageUrl.trim())
		) {
			errors.push("homepageUrl must be an https URL.");
		} else {
			homepageUrl = raw.homepageUrl.trim();
		}
	}

	let repositoryUrl: string | undefined;
	if (raw.repositoryUrl !== undefined && raw.repositoryUrl !== "") {
		if (
			typeof raw.repositoryUrl !== "string" ||
			!validUrl(raw.repositoryUrl.trim())
		) {
			errors.push("repositoryUrl must be an https URL.");
		} else {
			repositoryUrl = raw.repositoryUrl.trim();
		}
	}

	let category: AppCategory | undefined;
	if (raw.category !== undefined && raw.category !== "") {
		if (!isAppCategory(raw.category)) {
			errors.push(`category must be one of ${APP_CATEGORIES.join(", ")}.`);
		} else {
			category = raw.category;
		}
	}

	let tags: string[] | undefined;
	if (raw.tags !== undefined) {
		if (!Array.isArray(raw.tags)) {
			errors.push("tags must be a list.");
		} else {
			const cleaned: string[] = [];
			for (const tag of raw.tags) {
				if (
					typeof tag !== "string" ||
					tag.length > MANIFEST_LIMITS.tag ||
					!TAG_PATTERN.test(tag)
				) {
					errors.push(
						`tags must be lowercase letters, digits, or hyphens (max ${MANIFEST_LIMITS.tag} chars).`,
					);
					break;
				}
				if (!cleaned.includes(tag)) cleaned.push(tag);
			}
			if (cleaned.length > MANIFEST_LIMITS.tags) {
				errors.push(
					`tags may contain at most ${MANIFEST_LIMITS.tags} entries.`,
				);
			}
			tags = cleaned;
		}
	}

	let scopes: AppManifest["scopes"];
	if (raw.scopes !== undefined) {
		if (!Array.isArray(raw.scopes)) {
			errors.push("scopes must be a list.");
		} else if (raw.scopes.some((scope) => !isScope(scope))) {
			errors.push(`scopes must be drawn from ${ALL_SCOPES.join(", ")}.`);
		} else {
			scopes = [...new Set(raw.scopes as AppManifest["scopes"])];
		}
	}

	let entry: string | undefined;
	if (raw.entry !== undefined && raw.entry !== "") {
		if (typeof raw.entry !== "string" || !safeEntry(raw.entry.trim())) {
			errors.push("entry must be a relative path without '..'.");
		} else {
			entry = raw.entry.trim();
		}
	}

	if (errors.length > 0) {
		return { ok: false, manifest: null, errors };
	}

	return {
		ok: true,
		manifest: {
			schemaVersion: APP_MANIFEST_SCHEMA_VERSION,
			name,
			slug,
			version,
			description,
			...(homepageUrl ? { homepageUrl } : {}),
			...(repositoryUrl ? { repositoryUrl } : {}),
			...(category ? { category } : {}),
			...(tags && tags.length > 0 ? { tags } : {}),
			...(scopes && scopes.length > 0 ? { scopes } : {}),
			...(entry ? { entry } : {}),
		},
		errors: [],
	};
}

function sortValue(value: unknown): unknown {
	if (Array.isArray(value)) return value.map(sortValue);
	if (value && typeof value === "object") {
		const out: Record<string, unknown> = {};
		for (const key of Object.keys(value as Record<string, unknown>).sort()) {
			const entry = (value as Record<string, unknown>)[key];
			if (entry !== undefined) out[key] = sortValue(entry);
		}
		return out;
	}
	return value;
}

export function canonicalManifest(manifest: AppManifest): string {
	return JSON.stringify(sortValue(manifest));
}

export function manifestChecksum(manifest: AppManifest): string {
	return sha256Hex(canonicalManifest(manifest));
}
