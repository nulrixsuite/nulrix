import { and, desc, eq, gte, inArray, lte, type SQL } from "drizzle-orm";
import { db } from "../db";
import { nostrEvent } from "../schema";
import { type NostrEvent, verifyEvent } from "./events";

export type NostrFilter = {
	ids?: string[];
	authors?: string[];
	kinds?: number[];
	since?: number;
	until?: number;
	limit?: number;
	"#e"?: string[];
	"#p"?: string[];
	"#t"?: string[];
};

function parseTags(value: string): string[][] {
	try {
		const parsed = JSON.parse(value);
		if (!Array.isArray(parsed)) return [];
		return parsed.filter(
			(tag): tag is string[] =>
				Array.isArray(tag) &&
				tag.every((entry): entry is string => typeof entry === "string"),
		);
	} catch {
		return [];
	}
}

function rowToEvent(row: typeof nostrEvent.$inferSelect): NostrEvent {
	return {
		id: row.id,
		pubkey: row.pubkey,
		created_at: row.createdAt,
		kind: row.kind,
		tags: parseTags(row.tags),
		content: row.content,
		sig: row.sig,
	};
}

function matchesTagFilter(
	tags: string[][],
	key: string,
	values: string[] | undefined,
): boolean {
	if (!values || values.length === 0) return true;
	return values.some((value) =>
		tags.some((tag) => tag[0] === key && tag[1] === value),
	);
}

export async function publishNostrEvent(
	event: NostrEvent,
	ownerUserId: string | null = null,
): Promise<NostrEvent> {
	if (!verifyEvent(event)) {
		throw new Error("Refusing to store an invalid Nostr event.");
	}
	await db
		.insert(nostrEvent)
		.values({
			id: event.id,
			kind: event.kind,
			pubkey: event.pubkey,
			createdAt: event.created_at,
			content: event.content,
			tags: JSON.stringify(event.tags),
			sig: event.sig,
			ownerUserId,
			receivedAt: new Date(),
		})
		.onConflictDoNothing();
	return event;
}

export async function queryNostrEvents(
	filter: NostrFilter = {},
): Promise<NostrEvent[]> {
	const conditions: SQL[] = [];
	if (filter.ids?.length) conditions.push(inArray(nostrEvent.id, filter.ids));
	if (filter.authors?.length) {
		conditions.push(inArray(nostrEvent.pubkey, filter.authors));
	}
	if (filter.kinds?.length) {
		conditions.push(inArray(nostrEvent.kind, filter.kinds));
	}
	if (filter.since !== undefined) {
		conditions.push(gte(nostrEvent.createdAt, filter.since));
	}
	if (filter.until !== undefined) {
		conditions.push(lte(nostrEvent.createdAt, filter.until));
	}

	const hasTagFilter = Boolean(
		filter["#e"]?.length || filter["#p"]?.length || filter["#t"]?.length,
	);
	const limit = filter.limit ?? 100;
	const query = db
		.select()
		.from(nostrEvent)
		.where(conditions.length > 0 ? and(...conditions) : undefined)
		.orderBy(desc(nostrEvent.createdAt), desc(nostrEvent.id))
		.limit(hasTagFilter ? 2000 : limit);
	const rows = await query;
	const events = rows
		.map(rowToEvent)
		.filter(
			(event) =>
				matchesTagFilter(event.tags, "e", filter["#e"]) &&
				matchesTagFilter(event.tags, "p", filter["#p"]) &&
				matchesTagFilter(event.tags, "t", filter["#t"]),
		);
	return events.slice(0, limit);
}

export async function getNostrEvent(id: string): Promise<NostrEvent | null> {
	const [row] = await db
		.select()
		.from(nostrEvent)
		.where(eq(nostrEvent.id, id))
		.limit(1);
	return row ? rowToEvent(row) : null;
}
