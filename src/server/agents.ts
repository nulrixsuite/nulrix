import { randomUUID } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { isScope, type Scope } from "../lib/data";
import { recordAudit } from "./audit";
import { db } from "./db";
import { recordEvent } from "./events";
import type { Pagination } from "./pagination";
import { agent } from "./schema";

export class AgentError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "AgentError";
	}
}

function parseName(value: unknown): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new AgentError("Agent name is required.", 400);
	}
	const name = value.trim();
	if (name.length > 80) {
		throw new AgentError("Agent name must be 80 characters or fewer.", 400);
	}
	return name;
}

function parseNpub(value: unknown): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new AgentError("Agent npub is required.", 400);
	}
	const npub = value.trim();
	if (npub.length > 200) {
		throw new AgentError("Agent npub must be 200 characters or fewer.", 400);
	}
	if (!npub.startsWith("npub1")) {
		throw new AgentError("Agent npub must start with npub1.", 400);
	}
	return npub;
}

function parseDescription(value: unknown): string {
	if (value === undefined || value === null) return "";
	if (typeof value !== "string") {
		throw new AgentError("Description must be a string.", 400);
	}
	const description = value.trim();
	if (description.length > 500) {
		throw new AgentError("Description must be 500 characters or fewer.", 400);
	}
	return description;
}

function parseScopes(
	value: unknown,
	{ allowEmpty = false }: { allowEmpty?: boolean } = {},
): Scope[] {
	if (!Array.isArray(value)) {
		throw new AgentError("Scopes must be a list.", 400);
	}
	const scopes = value.filter(isScope);
	if (scopes.length !== value.length) {
		throw new AgentError("That scope does not exist.", 400);
	}
	if (!allowEmpty && scopes.length === 0) {
		throw new AgentError("Grant at least one scope.", 400);
	}
	return [...new Set(scopes)];
}

export async function createAgent(input: {
	userId: string;
	name: unknown;
	npub: unknown;
	description?: unknown;
	scopes: unknown;
	allowedScopes?: Scope[];
}): Promise<typeof agent.$inferSelect> {
	const scopes = parseScopes(input.scopes);
	if (
		input.allowedScopes &&
		!scopes.every((scope) => input.allowedScopes?.includes(scope))
	) {
		throw new AgentError("This key cannot grant scopes it does not hold.", 403);
	}
	const now = new Date();
	const row: typeof agent.$inferSelect = {
		id: `agent-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		name: parseName(input.name),
		npub: parseNpub(input.npub),
		description: parseDescription(input.description),
		status: "active",
		scopes: JSON.stringify(scopes),
		lastSeenAt: null,
		createdAt: now,
		updatedAt: now,
	};
	await db.insert(agent).values(row);
	await recordAudit({
		userId: input.userId,
		action: "agent.created",
		target: row.id,
	});
	await recordEvent({
		userId: input.userId,
		type: "agent.created",
		target: row.id,
	});
	return row;
}

export async function updateAgent(input: {
	userId: string;
	id: string;
	status?: unknown;
	scopes?: unknown;
	allowedScopes?: Scope[];
}): Promise<typeof agent.$inferSelect> {
	const changes: {
		status?: "active" | "paused";
		scopes?: string;
		updatedAt: Date;
	} = { updatedAt: new Date() };
	const audit: { action: string; metadata?: Record<string, unknown> } = {
		action: "agent.updated",
	};
	if (input.status !== undefined) {
		if (input.status !== "active" && input.status !== "paused") {
			throw new AgentError("Unknown agent status.", 400);
		}
		changes.status = input.status;
		audit.action = "agent.status";
		audit.metadata = { status: input.status };
	}
	if (input.scopes !== undefined) {
		const scopes = parseScopes(input.scopes, { allowEmpty: true });
		if (
			input.allowedScopes &&
			!scopes.every((scope) => input.allowedScopes?.includes(scope))
		) {
			throw new AgentError(
				"This key cannot grant scopes it does not hold.",
				403,
			);
		}
		changes.scopes = JSON.stringify(scopes);
		audit.action = "agent.scopes";
	}
	const [row] = await db
		.update(agent)
		.set(changes)
		.where(and(eq(agent.id, input.id), eq(agent.userId, input.userId)))
		.returning();
	if (!row) {
		throw new AgentError("Agent not found.", 404);
	}
	await recordAudit({
		userId: input.userId,
		action: audit.action,
		target: row.id,
		metadata: audit.metadata,
	});
	await recordEvent({
		userId: input.userId,
		type: "agent.updated",
		target: row.id,
		payload: input.status === undefined ? {} : { status: input.status },
	});
	return row;
}

export function serializeAgent(row: typeof agent.$inferSelect) {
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
		npub: row.npub,
		description: row.description,
		status: row.status,
		scopes,
		last_seen_at: row.lastSeenAt?.toISOString() ?? null,
		created_at: row.createdAt?.toISOString() ?? null,
		updated_at: row.updatedAt?.toISOString() ?? null,
	};
}

export async function listAgents(userId: string, page: Pagination) {
	return db
		.select()
		.from(agent)
		.where(eq(agent.userId, userId))
		.orderBy(desc(agent.createdAt))
		.limit(page.limit)
		.offset(page.offset);
}
