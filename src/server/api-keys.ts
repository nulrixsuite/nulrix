import { createHash, randomBytes, randomUUID } from "node:crypto";
import { and, eq } from "drizzle-orm";
import { isScope, type Scope } from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import { apiKey } from "./schema";

export class ApiKeyError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "ApiKeyError";
	}
}

function parseScopes(value: unknown): Scope[] {
	if (!Array.isArray(value)) {
		throw new ApiKeyError("Scopes must be a list.", 400);
	}
	const scopes = value.filter(isScope);
	if (scopes.length !== value.length) {
		throw new ApiKeyError("That scope does not exist.", 400);
	}
	if (scopes.length === 0) {
		throw new ApiKeyError("Grant at least one scope.", 400);
	}
	return [...new Set(scopes)];
}

export async function createApiKey(input: {
	userId: string;
	name: unknown;
	scopes: unknown;
	allowedScopes?: Scope[];
}): Promise<{ row: typeof apiKey.$inferSelect; raw: string }> {
	if (typeof input.name !== "string" || !input.name.trim()) {
		throw new ApiKeyError("Key name is required.", 400);
	}
	const name = input.name.trim();
	if (name.length > 80) {
		throw new ApiKeyError("Key name must be 80 characters or fewer.", 400);
	}
	const scopes = parseScopes(input.scopes);
	if (
		input.allowedScopes &&
		scopes.some((scope) => !input.allowedScopes?.includes(scope))
	) {
		throw new ApiKeyError(
			"This key cannot grant scopes it does not hold.",
			403,
		);
	}
	const raw = `nrx_live_${randomBytes(24).toString("hex")}`;
	const row: typeof apiKey.$inferSelect = {
		id: `key-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		name,
		preview: `${raw.slice(0, 13)}…${raw.slice(-4)}`,
		hash: createHash("sha256").update(raw).digest("hex"),
		scopes: JSON.stringify(scopes),
		status: "active",
		lastUsedAt: null,
		createdAt: new Date(),
		updatedAt: new Date(),
	};
	await db.insert(apiKey).values(row);
	await recordAudit({
		userId: input.userId,
		action: "api_key.created",
		target: row.id,
	});
	await recordEvent({
		userId: input.userId,
		type: "api_key.created",
		target: row.id,
	});
	return { row, raw };
}

export async function revokeApiKey(input: { userId: string; id: string }) {
	const [existing] = await db
		.select()
		.from(apiKey)
		.where(and(eq(apiKey.id, input.id), eq(apiKey.userId, input.userId)))
		.limit(1);
	if (!existing) {
		throw new ApiKeyError("API key not found.", 404);
	}
	if (existing.status === "revoked") return existing;
	await db
		.update(apiKey)
		.set({ status: "revoked", updatedAt: new Date() })
		.where(and(eq(apiKey.id, input.id), eq(apiKey.userId, input.userId)));
	await recordAudit({
		userId: input.userId,
		action: "api_key.revoked",
		target: input.id,
	});
	await recordEvent({
		userId: input.userId,
		type: "api_key.revoked",
		target: input.id,
	});
	return existing;
}

export function serializeApiKey(row: typeof apiKey.$inferSelect) {
	let scopes: Scope[] = [];
	try {
		const parsed = JSON.parse(row.scopes);
		if (Array.isArray(parsed)) {
			scopes = parsed.filter(isScope);
		}
	} catch {
		scopes = [];
	}
	return {
		id: row.id,
		name: row.name,
		preview: row.preview,
		scopes,
		status: row.status,
		last_used_at: row.lastUsedAt?.toISOString() ?? null,
		created_at: row.createdAt?.toISOString() ?? null,
	};
}
