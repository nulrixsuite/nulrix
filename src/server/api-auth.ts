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

export function json(data: unknown, status = 200) {
	return new Response(JSON.stringify(data), {
		status,
		headers: {
			"content-type": "application/json; charset=utf-8",
			"cache-control": "no-store",
		},
	});
}

export function apiError(message: string, status: number) {
	return json({ error: message }, status);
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
	await db
		.update(apiKey)
		.set({ lastUsedAt: new Date(), updatedAt: new Date() })
		.where(eq(apiKey.id, key.id));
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
