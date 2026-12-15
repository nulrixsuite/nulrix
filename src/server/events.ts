import { randomUUID } from "node:crypto";
import { db } from "./db";
import { workspaceEvent } from "./schema";

export type WorkspaceEventType =
	| "intent.received"
	| "intent.updated"
	| "invoice.created"
	| "invoice.updated"
	| "subscription.updated"
	| "payout.requested"
	| "rail.created"
	| "rail.updated"
	| "agent.created"
	| "agent.updated"
	| "api_key.created"
	| "api_key.revoked"
	| "profile.updated"
	| "settings.updated"
	| "relay.updated"
	| "post.created"
	| "reply.created"
	| "app.created"
	| "app.updated"
	| "app.published";

export async function recordEvent(input: {
	userId: string;
	type: WorkspaceEventType;
	target?: string | null;
	payload?: Record<string, unknown>;
}): Promise<void> {
	try {
		await db.insert(workspaceEvent).values({
			id: `evt-${randomUUID().slice(0, 12)}`,
			userId: input.userId,
			type: input.type,
			target: input.target ?? null,
			payload: JSON.stringify(input.payload ?? {}),
			createdAt: new Date(),
		});
	} catch (error) {
		console.error(
			JSON.stringify({
				level: "error",
				msg: "event_failed",
				type: input.type,
				error: error instanceof Error ? error.message : String(error),
			}),
		);
	}
}
