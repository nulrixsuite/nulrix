import { createHash } from "node:crypto";
import { eq } from "drizzle-orm";
import type { Scope } from "../lib/data";
import { db } from "./db";
import { apiKey, profile, user } from "./schema";

export type ApiCaller = {
	userId: string;
	name: string;
	email: string;
	npub: string | null;
	keyId: string;
	keyName: string;
	scopes: Scope[];
};

export function json(
	data: unknown,
	status = 200,
	headers: Record<string, string> = {},
) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
			...headers,
		},
	});
}

export function apiError(
	message: string,
	status: number,
	headers: Record<string, string> = {},
) {
	return json({ error: message }, status, headers);
}

const RATE_WINDOW_MS = 60_000;
const RATE_LIMIT = 120;
const LAST_USED_THROTTLE_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

type LimitState =
	| { ok: true; remaining: number; resetAt: number }
	| { ok: false; remaining: number; resetAt: number };

async function sharedLimit(keyId: string): Promise<LimitState | null> {
	try {
		const { env } = await import("cloudflare:workers");
		const limiter = env.API_RATE_LIMITER;
		if (!limiter) return null;
		const { success } = await limiter.limit({ key: keyId });
		const resetAt = Date.now() + RATE_WINDOW_MS;
		return success
			? { ok: true, remaining: RATE_LIMIT - 1, resetAt }
			: { ok: false, remaining: 0, resetAt };
	} catch {
		return null;
	}
}

async function takeToken(keyId: string): Promise<LimitState> {
	const shared = await sharedLimit(keyId);
	if (shared) return shared;
	const now = Date.now();
	if (buckets.size > 10_000) {
		for (const [id, entry] of buckets) {
			if (entry.resetAt <= now) buckets.delete(id);
		}
	}
	const bucket = buckets.get(keyId);
	if (!bucket || bucket.resetAt <= now) {
		const resetAt = now + RATE_WINDOW_MS;
		buckets.set(keyId, { count: 1, resetAt });
		return { ok: true as const, remaining: RATE_LIMIT - 1, resetAt };
	}
	if (bucket.count >= RATE_LIMIT) {
		return { ok: false as const, remaining: 0, resetAt: bucket.resetAt };
	}
	bucket.count += 1;
	return {
		ok: true as const,
		remaining: RATE_LIMIT - bucket.count,
		resetAt: bucket.resetAt,
	};
}

function parseScopes(value: string): Scope[] {
	try {
		const parsed = JSON.parse(value);
		return Array.isArray(parsed) ? (parsed as Scope[]) : [];
	} catch {
		return [];
	}
}

export async function authenticate(
	request: Request,
	scope?: Scope,
): Promise<ApiCaller | Response> {
	const header = request.headers.get("authorization") ?? "";
	const match = /^Bearer\s+(\S+)$/i.exec(header.trim());
	if (!match) {
		return apiError("Missing bearer API key.", 401);
	}
	const hash = createHash("sha256").update(match[1]).digest("hex");
	const [key] = await db
		.select()
		.from(apiKey)
		.where(eq(apiKey.hash, hash))
		.limit(1);
	if (!key || key.status !== "active") {
		return apiError("Invalid or revoked API key.", 401);
	}
	const scopes = parseScopes(key.scopes);
	if (scope && !scopes.includes(scope)) {
		return apiError(`This key is missing the ${scope} scope.`, 403);
	}
	const limit = await takeToken(key.id);
	if (!limit.ok) {
		const retryAfter = Math.max(
			1,
			Math.ceil((limit.resetAt - Date.now()) / 1000),
		);
		return apiError("Rate limit exceeded. Retry shortly.", 429, {
			"retry-after": String(retryAfter),
			"ratelimit-limit": String(RATE_LIMIT),
			"ratelimit-remaining": "0",
			"ratelimit-reset": String(retryAfter),
		});
	}
	const [account] = await db
		.select({ id: user.id, name: user.name, email: user.email })
		.from(user)
		.where(eq(user.id, key.userId))
		.limit(1);
	if (!account) {
		return apiError("This key no longer belongs to a workspace.", 401);
	}
	const [current] = await db
		.select({ npub: profile.npub })
		.from(profile)
		.where(eq(profile.userId, key.userId))
		.limit(1);
	const lastUsed = key.lastUsedAt?.getTime() ?? 0;
	if (Date.now() - lastUsed > LAST_USED_THROTTLE_MS) {
		await db
			.update(apiKey)
			.set({ lastUsedAt: new Date(), updatedAt: new Date() })
			.where(eq(apiKey.id, key.id));
	}
	return {
		userId: account.id,
		name: account.name,
		email: account.email,
		npub: current?.npub ?? null,
		keyId: key.id,
		keyName: key.name,
		scopes,
	};
}
