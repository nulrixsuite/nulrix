import { randomUUID } from "node:crypto";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, desc, eq, gte } from "drizzle-orm";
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

export function auditRetentionCutoff(retentionDays: number): Date {
	return new Date(Date.now() - retentionDays * 24 * 60 * 60 * 1000);
}

export async function listAuditEvents(
	userId: string,
	page: Pagination,
	options: { retentionDays?: number } = {},
) {
	const conditions = [eq(auditEvent.userId, userId)];
	if (options.retentionDays !== undefined) {
		conditions.push(
			gte(auditEvent.createdAt, auditRetentionCutoff(options.retentionDays)),
		);
	}
	return db
		.select()
		.from(auditEvent)
		.where(and(...conditions))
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

function csvCell(value: unknown): string {
	if (value === null || value === undefined) return "";
	return `"${String(value).replace(/"/g, '""')}"`;
}

export function auditEventsCsv(
	rows: Array<typeof auditEvent.$inferSelect>,
): string {
	const header = [
		"id",
		"action",
		"target",
		"ip_address",
		"created_at",
		"metadata",
	];
	const lines = [header.map(csvCell).join(",")];
	for (const row of rows) {
		lines.push(
			[
				row.id,
				row.action,
				row.target,
				row.ipAddress,
				row.createdAt?.toISOString() ?? "",
				row.metadata,
			]
				.map(csvCell)
				.join(","),
		);
	}
	return `${lines.join("\n")}\n`;
}
