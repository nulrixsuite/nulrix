import { randomUUID } from "node:crypto";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { db } from "./db";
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
