import { randomUUID } from "node:crypto";
import { and, eq, lt } from "drizzle-orm";
import { apiError } from "./api-auth";
import { db } from "./db";
import { idempotencyKey } from "./schema";

const RETENTION_MS = 24 * 60 * 60 * 1000;

export async function withIdempotency(
	request: Request,
	scope: { userId: string; endpoint: string },
	run: () => Promise<Response>,
): Promise<Response> {
	const header = request.headers.get("idempotency-key");
	if (header === null) return run();
	const key = header.trim();
	if (!key || key.length > 255) {
		return apiError("`Idempotency-Key` must be 1 to 255 characters.", 400);
	}
	const now = new Date();
	await db
		.delete(idempotencyKey)
		.where(
			and(
				eq(idempotencyKey.userId, scope.userId),
				lt(idempotencyKey.createdAt, new Date(now.getTime() - RETENTION_MS)),
			),
		);
	const where = and(
		eq(idempotencyKey.userId, scope.userId),
		eq(idempotencyKey.endpoint, scope.endpoint),
		eq(idempotencyKey.key, key),
	);
	const [claim] = await db
		.insert(idempotencyKey)
		.values({
			id: `idem-${randomUUID().slice(0, 12)}`,
			userId: scope.userId,
			endpoint: scope.endpoint,
			key,
			createdAt: now,
		})
		.onConflictDoNothing()
		.returning();
	if (!claim) {
		const [existing] = await db
			.select()
			.from(idempotencyKey)
			.where(where)
			.limit(1);
		if (!existing) {
			return apiError("Could not process the Idempotency-Key.", 500);
		}
		if (existing.status === null || existing.body === null) {
			return apiError(
				"A request with this Idempotency-Key is still in progress.",
				409,
			);
		}
		return new Response(existing.body, {
			status: existing.status,
			headers: {
				"content-type": "application/json; charset=utf-8",
				"cache-control": "no-store",
				"idempotent-replayed": "true",
			},
		});
	}
	let response: Response;
	try {
		response = await run();
	} catch (error) {
		await db.delete(idempotencyKey).where(eq(idempotencyKey.id, claim.id));
		throw error;
	}
	const body = await response.clone().text();
	if (response.status < 500) {
		await db
			.update(idempotencyKey)
			.set({ status: response.status, body })
			.where(eq(idempotencyKey.id, claim.id));
	} else {
		await db.delete(idempotencyKey).where(eq(idempotencyKey.id, claim.id));
	}
	return response;
}
