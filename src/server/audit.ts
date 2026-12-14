import { randomUUID } from "node:crypto";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { desc, eq } from "drizzle-orm";
import { db } from "./db";
import type { Pagination } from "./pagination";
import { auditEvent } from "./schema";

function requestIp(): string | null {
	try {
		const headers = getRequestHeaders();
		const forwarded = headers.get("x-forwarded-for");
		return (
			headers.get("cf-connecting-ip") ??
			forwarded?.split(",")[0]?.trim() ??
			null
		);
	} catch {
		return null;
	}
}

export async function recordAudit(input: {
	userId: string;
	action: string;
	target?: string | null;
	metadata?: Record<string, unknown>;
}): Promise<void> {
	try {
		await db.insert(auditEvent).values({
			id: `audit-${randomUUID().slice(0, 12)}`,
			userId: input.userId,
			action: input.action,
			target: input.target ?? null,
			metadata: JSON.stringify(input.metadata ?? {}),
			ipAddress: requestIp(),
			createdAt: new Date(),
		});
	} catch (error) {
		console.error(
			JSON.stringify({
				level: "error",
				msg: "audit_failed",
				action: input.action,
				error: error instanceof Error ? error.message : String(error),
			}),
		);
	}
}

export async function listAuditEvents(userId: string, page: Pagination) {
	return db
		.select()
		.from(auditEvent)
		.where(eq(auditEvent.userId, userId))
		.orderBy(desc(auditEvent.createdAt))
		.limit(page.limit)
		.offset(page.offset);
}

export function serializeAuditEvent(row: typeof auditEvent.$inferSelect) {
	let metadata: Record<string, unknown> = {};
	try {
		const parsed = JSON.parse(row.metadata);
		if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
			metadata = parsed;
		}
	} catch {
		metadata = {};
	}
	return {
		id: row.id,
		action: row.action,
		target: row.target,
		metadata,
		ip_address: row.ipAddress,
		created_at: row.createdAt?.toISOString() ?? null,
	};
}
