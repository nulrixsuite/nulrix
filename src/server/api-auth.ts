import { createHash } from "node:crypto";
import type { PlanDefinition } from "@nulrix/core";
import { eq } from "drizzle-orm";
import type { Scope } from "../lib/data";
import { db } from "./db";
import { ensureNostrIdentity } from "./nostr/identity";
import { getPlanForUser } from "./plans";
import { apiKey, user } from "./schema";

export type ApiCaller = {
	userId: string;
	name: string;
	email: string;
	npub: string | null;
	keyId: string;
	keyName: string;
	scopes: Scope[];
	plan: PlanDefinition;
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
const LAST_USED_THROTTLE_MS = 60_000;
const buckets = new Map<string, { count: number; resetAt: number }>();

type LimitState =
	| { ok: true; remaining: number; resetAt: number; limit: number }
	| { ok: false; remaining: number; resetAt: number; limit: number };

const LIMITER_BY_PLAN = {
	free: "API_RATE_LIMITER_FREE",
	developer: "API_RATE_LIMITER_DEVELOPER",
	team: "API_RATE_LIMITER_TEAM",
} as const;

async function sharedLimit(
	keyId: string,
	plan: PlanDefinition,
): Promise<LimitState | null> {
	try {
		const { env } = await import("cloudflare:workers");
		const limiter = env[LIMITER_BY_PLAN[plan.id]] as
			| { limit(input: { key: string }): Promise<{ success: boolean }> }
			| undefined;
		if (!limiter) return null;
		const { success } = await limiter.limit({
			key: `${keyId}:${plan.id}`,
		});
		const resetAt = Date.now() + RATE_WINDOW_MS;
		const limit = plan.limits.requestsPerMinute;
		return success
			? { ok: true, remaining: limit - 1, resetAt, limit }
			: { ok: false, remaining: 0, resetAt, limit };
	} catch {
		return null;
	}
}

async function takeToken(
	keyId: string,
	plan: PlanDefinition,
): Promise<LimitState> {
	const shared = await sharedLimit(keyId, plan);
	if (shared) return shared;
	const limit = plan.limits.requestsPerMinute;
	const bucketKey = `${keyId}:${plan.id}`;
	const now = Date.now();
	if (buckets.size > 10_000) {
		for (const [id, entry] of buckets) {
			if (entry.resetAt <= now) buckets.delete(id);
		}
	}
	const bucket = buckets.get(bucketKey);
	if (!bucket || bucket.resetAt <= now) {
		const resetAt = now + RATE_WINDOW_MS;
		buckets.set(bucketKey, { count: 1, resetAt });
		return { ok: true as const, remaining: limit - 1, resetAt, limit };
	}
	if (bucket.count >= limit) {
		return {
			ok: false as const,
			remaining: 0,
			resetAt: bucket.resetAt,
			limit,
		};
	}
	bucket.count += 1;
	return {
		ok: true as const,
		remaining: limit - bucket.count,
		resetAt: bucket.resetAt,
		limit,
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
	const plan = await getPlanForUser(key.userId);
	const limit = await takeToken(key.id, plan);
	if (!limit.ok) {
		const retryAfter = Math.max(
			1,
			Math.ceil((limit.resetAt - Date.now()) / 1000),
		);
		return apiError("Rate limit exceeded. Retry shortly.", 429, {
			"retry-after": String(retryAfter),
			"ratelimit-limit": String(limit.limit),
			"ratelimit-remaining": "0",
			"ratelimit-reset": String(retryAfter),
			"ratelimit-plan": plan.id,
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
	const identity = await ensureNostrIdentity(key.userId);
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
		npub: identity.npub,
		keyId: key.id,
		keyName: key.name,
		scopes,
		plan,
	};
}
