import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, asc, desc, eq } from "drizzle-orm";
import {
	type Agent,
	type AgentStatus,
	type ApiKey,
	availableBalance,
	type DeliveryStatus,
	formatDay,
	formatDayTime,
	formatRelative,
	type InboxItem,
	type Invoice,
	type InvoiceStatus,
	leaseFor,
	type Payout,
	type Post,
	type Profile,
	type Relay,
	type Reply,
	type Scope,
	type SecurityPrefs,
	type Subscription,
	type SubscriptionInterval,
	type SubscriptionStatus,
	type WorkspacePrefs,
	type WorkspaceSnapshot,
} from "../lib/data";
import { getAuth } from "./auth";
import { db } from "./db";
import {
	agent,
	apiKey,
	intent,
	invoice,
	payout,
	post,
	profile,
	reply,
	subscription,
	user,
} from "./schema";

const DEFAULT_RELAYS: Relay[] = [];
const INVOICE_STATUSES: InvoiceStatus[] = [
	"waiting",
	"confirming",
	"finished",
	"partially_paid",
	"expired",
	"failed",
	"refunded",
];
const DELIVERY_STATUSES: DeliveryStatus[] = [
	"received",
	"claimed",
	"running",
	"acked",
	"failed",
];

async function requireUser() {
	const session = await getAuth().api.getSession({
		headers: getRequestHeaders(),
	});
	if (!session) {
		throw new Error("Not signed in.");
	}
	return session.user;
}

function parseJson<T>(value: string, fallback: T): T {
	try {
		return JSON.parse(value) as T;
	} catch {
		return fallback;
	}
}

function profileRow(userId: string) {
	return db.select().from(profile).where(eq(profile.userId, userId)).limit(1);
}

async function ensureProfile(userId: string) {
	const [existing] = await profileRow(userId);
	if (existing) return existing;
	await db
		.insert(profile)
		.values({ userId, createdAt: new Date(), updatedAt: new Date() })
		.onConflictDoNothing();
	const [created] = await profileRow(userId);
	return created;
}

async function loadSnapshot(user: { id: string; name: string; email: string }) {
	const current = await ensureProfile(user.id);
	const [
		agentRows,
		keyRows,
		intentRows,
		invoiceRows,
		subscriptionRows,
		payoutRows,
		postRows,
		replyRows,
	] = await Promise.all([
		db
			.select()
			.from(agent)
			.where(eq(agent.userId, user.id))
			.orderBy(desc(agent.createdAt)),
		db
			.select()
			.from(apiKey)
			.where(eq(apiKey.userId, user.id))
			.orderBy(desc(apiKey.createdAt)),
		db
			.select()
			.from(intent)
			.where(eq(intent.userId, user.id))
			.orderBy(desc(intent.createdAt)),
		db
			.select()
			.from(invoice)
			.where(eq(invoice.userId, user.id))
			.orderBy(desc(invoice.createdAt)),
		db
			.select()
			.from(subscription)
			.where(eq(subscription.userId, user.id))
			.orderBy(asc(subscription.createdAt)),
		db
			.select()
			.from(payout)
			.where(eq(payout.userId, user.id))
			.orderBy(desc(payout.createdAt)),
		db
			.select()
			.from(post)
			.where(eq(post.userId, user.id))
			.orderBy(desc(post.createdAt)),
		db
			.select({ reply: reply })
			.from(reply)
			.innerJoin(post, eq(reply.postId, post.id))
			.where(eq(post.userId, user.id))
			.orderBy(asc(reply.createdAt)),
	]);

	const repliesByPost = new Map<string, Reply[]>();
	for (const { reply: row } of replyRows) {
		const list = repliesByPost.get(row.postId) ?? [];
		list.push(toReply(row));
		repliesByPost.set(row.postId, list);
	}

	const snapshot: WorkspaceSnapshot = {
		profile: toProfile(user, current),
		inbox: intentRows.map(toInboxItem),
		invoices: invoiceRows.map(toInvoice),
		subscriptions: subscriptionRows.map(toSubscription),
		payouts: payoutRows.map(toPayout),
		agents: agentRows.map(toAgent),
		apiKeys: keyRows.map(toApiKey),
		posts: postRows.map((row) => toPost(row, repliesByPost.get(row.id) ?? [])),
	};
	return snapshot;
}

export const getWorkspaceSnapshotFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<WorkspaceSnapshot> => {
		const user = await requireUser();
		return loadSnapshot(user);
	},
);

function toProfile(
	user: { id: string; name: string; email: string },
	row: {
		npub: string | null;
		bio: string;
		relays: string;
		auto_claim: boolean;
		require_ack: boolean;
		digest: boolean;
		pow_toll: boolean;
		passkey_payout: boolean;
		hide_nsec: boolean;
	},
): Profile {
	return {
		name: user.name,
		email: user.email,
		npub: row.npub,
		bio: row.bio,
		relays: parseJson<Relay[]>(row.relays, DEFAULT_RELAYS),
		prefs: {
			autoClaim: row.auto_claim,
			requireAck: row.require_ack,
			digest: row.digest,
			powToll: row.pow_toll,
		},
		security: {
			passkeyPayout: row.passkey_payout,
			hideNsec: row.hide_nsec,
		},
	};
}

function toInboxItem(row: {
	id: string;
	subject: string;
	senderName: string;
	senderNpub: string;
	recipientNpub: string;
	preview: string;
	kind: string;
	size: string;
	payload: string;
	status: string;
	lease: string;
	createdAt: Date;
}): InboxItem {
	return {
		id: row.id,
		subject: row.subject,
		from: row.senderName,
		to: row.recipientNpub,
		preview: row.preview,
		kind: row.kind,
		size: row.size,
		receivedAt: formatRelative(row.createdAt),
		status: row.status as DeliveryStatus,
		lease: row.lease,
		payload: row.payload,
	};
}

function toInvoice(row: {
	id: string;
	customer: string;
	amountCents: number;
	status: string;
	method: string;
	memo: string;
	createdAt: Date;
}): Invoice {
	return {
		id: row.id,
		customer: row.customer,
		amount: row.amountCents / 100,
		currency: "USD",
		status: row.status as InvoiceStatus,
		createdAt: formatDay(row.createdAt),
		method: row.method,
		memo: row.memo,
	};
}

function toSubscription(row: {
	id: string;
	name: string;
	plan: string;
	amountCents: number;
	interval: string;
	status: string;
	nextBillingAt: Date | null;
}): Subscription {
	return {
		id: row.id,
		name: row.name,
		plan: row.plan,
		amount: row.amountCents / 100,
		interval: (row.interval as SubscriptionInterval) ?? "month",
		status: row.status as SubscriptionStatus,
		nextBilling: row.nextBillingAt ? formatDay(row.nextBillingAt) : "—",
	};
}

function toPayout(row: {
	id: string;
	amountCents: number;
	destination: string;
	status: string;
	createdAt: Date;
}): Payout {
	return {
		id: row.id,
		amount: row.amountCents / 100,
		destination: row.destination,
		status: row.status,
		createdAt: formatDayTime(row.createdAt),
	};
}

function toAgent(row: {
	id: string;
	name: string;
	npub: string;
	description: string;
	status: string;
	scopes: string;
	lastSeenAt: Date | null;
}): Agent {
	return {
		id: row.id,
		name: row.name,
		npub: row.npub,
		description: row.description,
		status: row.status as AgentStatus,
		scopes: parseJson<Scope[]>(row.scopes, []),
		lastSeen: formatRelative(row.lastSeenAt),
	};
}

function toApiKey(row: {
	id: string;
	name: string;
	preview: string;
	scopes: string;
	createdAt: Date;
	lastUsedAt: Date | null;
	status: string;
}): ApiKey {
	return {
		id: row.id,
		name: row.name,
		preview: row.preview,
		scopes: parseJson<Scope[]>(row.scopes, []),
		createdAt: formatDay(row.createdAt),
		lastUsed: formatRelative(row.lastUsedAt),
		status: row.status as ApiKey["status"],
	};
}

function toPost(
	row: {
		id: string;
		author: string;
		npub: string;
		content: string;
		tags: string;
		createdAt: Date;
		boosts: number;
		zaps: number;
	},
	replies: Reply[],
): Post {
	return {
		id: row.id,
		author: row.author,
		npub: row.npub,
		content: row.content,
		tags: parseJson<string[]>(row.tags, []),
		createdAt: formatRelative(row.createdAt),
		boosts: row.boosts,
		zaps: row.zaps,
		replies,
	};
}

function toReply(row: {
	id: string;
	author: string;
	npub: string;
	content: string;
	createdAt: Date;
}): Reply {
	return {
		id: row.id,
		author: row.author,
		npub: row.npub,
		content: row.content,
		createdAt: formatRelative(row.createdAt),
	};
}

export const setIntentStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: DeliveryStatus }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		if (!DELIVERY_STATUSES.includes(data.status)) {
			throw new Error("Unknown delivery status.");
		}
		await db
			.update(intent)
			.set({
				status: data.status,
				lease: leaseFor(data.status),
				updatedAt: new Date(),
			})
			.where(and(eq(intent.id, data.id), eq(intent.userId, user.id)));
	});

export const createIntentFn = createServerFn({ method: "POST" })
	.validator((data: { subject: string; to: string; payload: string }) => data)
	.handler(async ({ data }): Promise<InboxItem> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		const payload = data.payload.trim();
		const row = {
			id: `intent-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			subject: data.subject.trim() || "Untitled intent",
			senderName: user.name,
			senderNpub: current.npub ?? "",
			recipientNpub: data.to.trim(),
			preview: payload.slice(0, 96) || "An intent queued from the console.",
			kind: "kind:1059",
			size: `${Math.max(1, new TextEncoder().encode(payload).length)} B`,
			payload: payload || '{\n  "protocol_version": "tmp/1.2"\n}',
			status: "received",
			lease: leaseFor("received"),
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(intent).values(row);
		return toInboxItem(row);
	});

async function nextInvoiceId(userId: string) {
	const rows = await db
		.select({ id: invoice.id })
		.from(invoice)
		.where(eq(invoice.userId, userId));
	const highest = rows.reduce((max, row) => {
		const match = /^NRX-(\d+)$/.exec(row.id);
		return match ? Math.max(max, Number(match[1])) : max;
	}, 1000);
	for (let attempt = 0; attempt < 5; attempt += 1) {
		const candidate = `NRX-${highest + 1 + attempt}`;
		const [existing] = await db
			.select({ id: invoice.id })
			.from(invoice)
			.where(eq(invoice.id, candidate))
			.limit(1);
		if (!existing) return candidate;
	}
	return `NRX-${Date.now().toString().slice(-6)}`;
}

export const createInvoiceFn = createServerFn({ method: "POST" })
	.validator((data: { customer: string; amount: number; memo: string }) => data)
	.handler(async ({ data }): Promise<Invoice> => {
		const user = await requireUser();
		const id = await nextInvoiceId(user.id);
		const row = {
			id,
			userId: user.id,
			customer: data.customer.trim(),
			amountCents: Math.round(data.amount * 100),
			currency: "USD",
			status: "waiting",
			method: "USDC · Base",
			memo: data.memo.trim(),
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(invoice).values(row);
		return toInvoice(row);
	});

export const setInvoiceStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: InvoiceStatus }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		if (!INVOICE_STATUSES.includes(data.status)) {
			throw new Error("Unknown invoice status.");
		}
		await db
			.update(invoice)
			.set({ status: data.status, updatedAt: new Date() })
			.where(and(eq(invoice.id, data.id), eq(invoice.userId, user.id)));
	});

export const requestPayoutFn = createServerFn({ method: "POST" })
	.validator((data: { amount: number; destination: string }) => data)
	.handler(async ({ data }): Promise<Payout> => {
		const user = await requireUser();
		const [invoiceRows, payoutRows] = await Promise.all([
			db.select().from(invoice).where(eq(invoice.userId, user.id)),
			db.select().from(payout).where(eq(payout.userId, user.id)),
		]);
		const balance = availableBalance(
			invoiceRows.map(toInvoice),
			payoutRows.map(toPayout),
		);
		if (data.amount <= 0 || data.amount > balance) {
			throw new Error("That is more than your available balance.");
		}
		const row = {
			id: `payout-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			amountCents: Math.round(data.amount * 100),
			destination: data.destination.trim(),
			status: "requested",
			createdAt: new Date(),
		};
		await db.insert(payout).values(row);
		return toPayout(row);
	});

export const createPostFn = createServerFn({ method: "POST" })
	.validator((data: { content: string }) => data)
	.handler(async ({ data }): Promise<Post> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		const row = {
			id: `post-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			author: user.name,
			npub: current.npub ?? "",
			content: data.content.trim(),
			tags: JSON.stringify(["note"]),
			boosts: 0,
			zaps: 0,
			createdAt: new Date(),
		};
		await db.insert(post).values(row);
		return toPost(row, []);
	});

export const createReplyFn = createServerFn({ method: "POST" })
	.validator((data: { postId: string; content: string }) => data)
	.handler(async ({ data }): Promise<Reply> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		const [parent] = await db
			.select({ id: post.id })
			.from(post)
			.where(and(eq(post.id, data.postId), eq(post.userId, user.id)))
			.limit(1);
		if (!parent) {
			throw new Error("This thread is no longer available.");
		}
		const row = {
			id: `reply-${randomUUID().slice(0, 8)}`,
			postId: data.postId,
			userId: user.id,
			author: user.name,
			npub: current.npub ?? "",
			content: data.content.trim(),
			createdAt: new Date(),
		};
		await db.insert(reply).values(row);
		return toReply(row);
	});

export const createAgentFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			name: string;
			description: string;
			scopes: Scope[];
			npub: string;
		}) => data,
	)
	.handler(async ({ data }): Promise<Agent> => {
		const user = await requireUser();
		const row = {
			id: `agent-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			name: data.name.trim(),
			npub: data.npub.trim(),
			description: data.description.trim(),
			status: "active",
			scopes: JSON.stringify(data.scopes),
			lastSeenAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(agent).values(row);
		return toAgent(row);
	});

export const setAgentStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: AgentStatus }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await db
			.update(agent)
			.set({ status: data.status, updatedAt: new Date() })
			.where(and(eq(agent.id, data.id), eq(agent.userId, user.id)));
	});

export const setAgentScopesFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; scopes: Scope[] }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await db
			.update(agent)
			.set({ scopes: JSON.stringify(data.scopes), updatedAt: new Date() })
			.where(and(eq(agent.id, data.id), eq(agent.userId, user.id)));
	});

export const createApiKeyFn = createServerFn({ method: "POST" })
	.validator((data: { name: string; scopes: Scope[] }) => data)
	.handler(async ({ data }): Promise<{ key: ApiKey; raw: string }> => {
		const user = await requireUser();
		const raw = `nrx_live_${randomBytes(24).toString("hex")}`;
		const hash = createHash("sha256").update(raw).digest("hex");
		const preview = `${raw.slice(0, 13)}…${raw.slice(-4)}`;
		const row = {
			id: `key-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			name: data.name.trim(),
			preview,
			hash,
			scopes: JSON.stringify(data.scopes),
			status: "active",
			lastUsedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(apiKey).values(row);
		return { key: toApiKey(row), raw };
	});

export const revokeApiKeyFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await db
			.update(apiKey)
			.set({ status: "revoked", updatedAt: new Date() })
			.where(and(eq(apiKey.id, data.id), eq(apiKey.userId, user.id)));
	});

export const saveProfileFn = createServerFn({ method: "POST" })
	.validator((data: { name: string; npub: string; bio: string }) => data)
	.handler(async ({ data }) => {
		const current = await requireUser();
		const name = data.name.trim();
		if (!name) throw new Error("A display name is required.");
		const npub = data.npub.trim() || null;
		await ensureProfile(current.id);
		await Promise.all([
			db
				.update(user)
				.set({ name, npub, updatedAt: new Date() })
				.where(eq(user.id, current.id)),
			db
				.update(profile)
				.set({ npub, bio: data.bio.trim(), updatedAt: new Date() })
				.where(eq(profile.userId, current.id)),
		]);
	});

export const saveSettingsFn = createServerFn({ method: "POST" })
	.validator((data: { prefs: WorkspacePrefs; security: SecurityPrefs }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await ensureProfile(user.id);
		await db
			.update(profile)
			.set({
				auto_claim: data.prefs.autoClaim,
				require_ack: data.prefs.requireAck,
				digest: data.prefs.digest,
				pow_toll: data.prefs.powToll,
				passkey_payout: data.security.passkeyPayout,
				hide_nsec: data.security.hideNsec,
				updatedAt: new Date(),
			})
			.where(eq(profile.userId, user.id));
	});

export const addRelayFn = createServerFn({ method: "POST" })
	.validator((data: { name: string }) => data)
	.handler(async ({ data }): Promise<Relay[]> => {
		const user = await requireUser();
		const row = await ensureProfile(user.id);
		const existing = parseJson<Relay[]>(row.relays, []);
		const name = data.name.trim().replace(/^wss?:\/\//, "");
		if (!name || existing.some((relay) => relay.name === name)) {
			return existing;
		}
		const next = [
			...existing,
			{ name, latency: "—", status: "healthy" as const },
		];
		await db
			.update(profile)
			.set({ relays: JSON.stringify(next), updatedAt: new Date() })
			.where(eq(profile.userId, user.id));
		return next;
	});

export const removeRelayFn = createServerFn({ method: "POST" })
	.validator((data: { name: string }) => data)
	.handler(async ({ data }): Promise<Relay[]> => {
		const user = await requireUser();
		const row = await ensureProfile(user.id);
		const next = parseJson<Relay[]>(row.relays, []).filter(
			(relay) => relay.name !== data.name,
		);
		await db
			.update(profile)
			.set({ relays: JSON.stringify(next), updatedAt: new Date() })
			.where(eq(profile.userId, user.id));
		return next;
	});

export const signOutEverywhereFn = createServerFn({ method: "POST" }).handler(
	async () => {
		await requireUser();
		await getAuth().api.revokeSessions({ headers: getRequestHeaders() });
	},
);

export const deleteAccountFn = createServerFn({ method: "POST" }).handler(
	async () => {
		const current = await requireUser();
		await getAuth().api.revokeSessions({ headers: getRequestHeaders() });
		await db.delete(user).where(eq(user.id, current.id));
	},
);
