import { randomUUID } from "node:crypto";
import { and, asc, desc, eq, inArray } from "drizzle-orm";
import { db } from "./db";
import { recordEvent } from "./events";
import { nostrClient } from "./nostr/client";
import { pubkeyHexToNpub } from "./nostr/crypto";
import type { Pagination } from "./pagination";
import { post, reply } from "./schema";

export class MeshError extends Error {
	constructor(
		message: string,
		readonly status: number,
	) {
		super(message);
		this.name = "MeshError";
	}
}

function parseContent(value: unknown, label: string): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new MeshError(`${label} is required.`, 400);
	}
	const content = value.trim();
	if (content.length > 4000) {
		throw new MeshError(`${label} must be 4000 characters or fewer.`, 400);
	}
	return content;
}

export async function createPost(input: {
	userId: string;
	author: string;
	npub: string;
	content: unknown;
}): Promise<typeof post.$inferSelect> {
	const content = parseContent(input.content, "Post");
	const event = await nostrClient(input.userId).publish({
		kind: 1,
		tags: [["t", "mesh"]],
		content,
	});
	const row: typeof post.$inferSelect = {
		id: `post-${randomUUID().slice(0, 8)}`,
		userId: input.userId,
		author: input.author,
		npub: pubkeyHexToNpub(event.pubkey) ?? input.npub,
		content,
		tags: JSON.stringify(["note"]),
		boosts: 0,
		zaps: 0,
		nostrEventId: event.id,
		createdAt: new Date(),
	};
	await db.insert(post).values(row);
	await recordEvent({
		userId: input.userId,
		type: "post.created",
		target: row.id,
	});
	return row;
}

export async function createReply(input: {
	userId: string;
	author: string;
	npub: string;
	postId: string;
	content: unknown;
}): Promise<typeof reply.$inferSelect> {
	const [parent] = await db
		.select({ id: post.id, nostrEventId: post.nostrEventId })
		.from(post)
		.where(and(eq(post.id, input.postId), eq(post.userId, input.userId)))
		.limit(1);
	if (!parent) {
		throw new MeshError("Post not found.", 404);
	}
	const content = parseContent(input.content, "Reply");
	const event = await nostrClient(input.userId).publish({
		kind: 1,
		tags: [
			["e", parent.nostrEventId ?? parent.id],
			["t", "mesh"],
		],
		content,
	});
	const row: typeof reply.$inferSelect = {
		id: `reply-${randomUUID().slice(0, 8)}`,
		postId: input.postId,
		userId: input.userId,
		author: input.author,
		npub: pubkeyHexToNpub(event.pubkey) ?? input.npub,
		content,
		nostrEventId: event.id,
		createdAt: new Date(),
	};
	await db.insert(reply).values(row);
	await recordEvent({
		userId: input.userId,
		type: "reply.created",
		target: row.postId,
		payload: { replyId: row.id },
	});
	return row;
}

export function serializeReply(row: typeof reply.$inferSelect) {
	return {
		id: row.id,
		author: row.author,
		npub: row.npub,
		content: row.content,
		nostr_event_id: row.nostrEventId,
		created_at: row.createdAt?.toISOString() ?? null,
	};
}

export function serializePost(
	row: typeof post.$inferSelect,
	replies: Array<typeof reply.$inferSelect>,
) {
	let tags: string[] = [];
	try {
		const parsed = JSON.parse(row.tags);
		if (Array.isArray(parsed)) {
			tags = parsed.filter((tag): tag is string => typeof tag === "string");
		}
	} catch {
		tags = [];
	}
	return {
		id: row.id,
		author: row.author,
		npub: row.npub,
		content: row.content,
		tags,
		boosts: row.boosts,
		zaps: row.zaps,
		nostr_event_id: row.nostrEventId,
		created_at: row.createdAt?.toISOString() ?? null,
		replies: replies.map(serializeReply),
	};
}

export async function getPost(userId: string, id: string) {
	const [row] = await db
		.select()
		.from(post)
		.where(and(eq(post.id, id), eq(post.userId, userId)))
		.limit(1);
	if (!row) return null;
	const replies = await db
		.select()
		.from(reply)
		.where(and(eq(reply.postId, id), eq(reply.userId, userId)))
		.orderBy(asc(reply.createdAt));
	return { row, replies };
}

export async function listPosts(userId: string, page: Pagination) {
	const rows = await db
		.select()
		.from(post)
		.where(eq(post.userId, userId))
		.orderBy(desc(post.createdAt))
		.limit(page.limit)
		.offset(page.offset);
	if (rows.length === 0) return [];
	const replies = await db
		.select()
		.from(reply)
		.where(
			and(
				eq(reply.userId, userId),
				inArray(
					reply.postId,
					rows.map((row) => row.id),
				),
			),
		)
		.orderBy(asc(reply.createdAt));
	const byPost = new Map<string, Array<typeof reply.$inferSelect>>();
	for (const entry of replies) {
		const bucket = byPost.get(entry.postId);
		if (bucket) bucket.push(entry);
		else byPost.set(entry.postId, [entry]);
	}
	return rows.map((row) => serializePost(row, byPost.get(row.id) ?? []));
}
