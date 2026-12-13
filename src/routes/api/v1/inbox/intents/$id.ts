import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import type { DeliveryStatus } from "../../../../../lib/data";
import { leaseFor } from "../../../../../lib/data";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { db } from "../../../../../server/db";
import { canTransition, serializeIntent } from "../../../../../server/intents";
import { intent } from "../../../../../server/schema";

const STATUSES: DeliveryStatus[] = [
	"received",
	"claimed",
	"running",
	"acked",
	"failed",
];

export const Route = createFileRoute("/api/v1/inbox/intents/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "inbox:read");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select()
					.from(intent)
					.where(
						and(eq(intent.id, params.id), eq(intent.userId, caller.userId)),
					)
					.limit(1);
				if (!row) return apiError("Intent not found.", 404);
				return json(serializeIntent(row));
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "inbox:write");
				if (caller instanceof Response) return caller;
				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return apiError("Body must be JSON.", 400);
				}
				const status = (body as Record<string, unknown>).status;
				if (
					typeof status !== "string" ||
					!STATUSES.includes(status as DeliveryStatus)
				) {
					return apiError(
						`\`status\` must be one of ${STATUSES.join(", ")}.`,
						400,
					);
				}
				const next = status as DeliveryStatus;
				const [current] = await db
					.select({ status: intent.status })
					.from(intent)
					.where(
						and(eq(intent.id, params.id), eq(intent.userId, caller.userId)),
					)
					.limit(1);
				if (!current) return apiError("Intent not found.", 404);
				if (!canTransition(current.status as DeliveryStatus, next)) {
					return apiError(
						`Cannot move an intent from ${current.status} to ${next}.`,
						409,
					);
				}
				const [row] = await db
					.update(intent)
					.set({ status: next, lease: leaseFor(next), updatedAt: new Date() })
					.where(
						and(
							eq(intent.id, params.id),
							eq(intent.userId, caller.userId),
							eq(intent.status, current.status),
						),
					)
					.returning();
				if (!row) {
					return apiError("Intent status changed. Reload and retry.", 409);
				}
				return json(serializeIntent(row));
			},
		},
	},
});
