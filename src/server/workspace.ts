import { createHash, randomBytes, randomUUID } from "node:crypto";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, asc, desc, eq } from "drizzle-orm";
import {
	type ActivityEntry,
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
	isScope,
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
import { recordAudit } from "./audit";
import { getAuth } from "./auth";
import { db } from "./db";
import { recordEvent } from "./events";
import {
	canTransition,
	DELIVERY_STATUSES,
	queueIntent,
	toInboxItem,
} from "./intents";
import { createHostedInvoice, paymentsConfigured } from "./payments";
import {
	agent,
	apiKey,
	auditEvent,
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

function requireText(value: unknown, field: string, max = 280): string {
	if (typeof value !== "string" || !value.trim()) {
		throw new Error(`${field} is required.`);
	}
	const trimmed = value.trim();
	if (trimmed.length > max) {
		throw new Error(`${field} must be ${max} characters or fewer.`);
	}
	return trimmed;
}

function optionalText(value: unknown, field: string, max = 2000): string {
	if (value === undefined || value === null) return "";
	if (typeof value !== "string") throw new Error(`${field} must be text.`);
	const trimmed = value.trim();
	if (trimmed.length > max) {
		throw new Error(`${field} must be ${max} characters or fewer.`);
	}
	return trimmed;
}

function requireScopes(
	value: unknown,
	{ allowEmpty = false }: { allowEmpty?: boolean } = {},
): Scope[] {
	if (!Array.isArray(value)) throw new Error("Scopes must be a list.");
	const scopes = value.filter(isScope);
	if (scopes.length !== value.length) {
		throw new Error("That scope does not exist.");
	}
	if (!allowEmpty && scopes.length === 0) {
		throw new Error("Grant at least one scope.");
	}
	return [...new Set(scopes)];
}

function requireNpub(value: unknown): string {
	const npub = requireText(value, "Agent npub", 200);
	if (!npub.startsWith("npub1")) {
		throw new Error("Agent npub must start with npub1.");
	}
	return npub;
}

function requireAmount(value: unknown): number {
	const amount = typeof value === "number" ? value : Number.NaN;
	if (!Number.isFinite(amount) || amount <= 0) {
		throw new Error("Enter an amount greater than zero.");
	}
	if (amount > 1_000_000) {
		throw new Error("That amount is above the per-request limit.");
	}
	return Math.round(amount * 100) / 100;
}

function requireBool(value: unknown, field: string): boolean {
	if (typeof value !== "boolean") {
		throw new Error(`${field} must be on or off.`);
	}
	return value;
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
		activityRows,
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
		db
			.select()
			.from(auditEvent)
			.where(eq(auditEvent.userId, user.id))
			.orderBy(desc(auditEvent.createdAt))
			.limit(20),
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
		activity: activityRows.map(toActivity),
	};
	return snapshot;
}

function toActivity(row: {
	id: string;
	action: string;
	target: string | null;
	metadata: string;
	createdAt: Date;
}): ActivityEntry {
	return {
		id: row.id,
		action: row.action,
		target: row.target,
		detail: activityDetail(
			parseJson<Record<string, unknown>>(row.metadata, {}),
		),
		at: formatRelative(row.createdAt),
	};
}

function activityDetail(metadata: Record<string, unknown>): string | null {
	const value = metadata.status ?? metadata.mapped;
	return typeof value === "string" ? value : null;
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

function toInvoice(row: {
	id: string;
	customer: string;
	amountCents: number;
	status: string;
	method: string;
	memo: string;
	createdAt: Date;
	providerInvoiceId?: string | null;
	paymentUrl?: string | null;
	providerStatus?: string | null;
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
		providerInvoiceId: row.providerInvoiceId ?? null,
		paymentUrl: row.paymentUrl ?? null,
		providerStatus: row.providerStatus ?? null,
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
		const [row] = await db
			.select({ status: intent.status })
			.from(intent)
			.where(and(eq(intent.id, data.id), eq(intent.userId, user.id)))
			.limit(1);
		if (!row) throw new Error("Intent not found.");
		if (!canTransition(row.status as DeliveryStatus, data.status)) {
			throw new Error(
				`Cannot move an intent from ${row.status} to ${data.status}.`,
			);
		}
		const [updated] = await db
			.update(intent)
			.set({
				status: data.status,
				lease: leaseFor(data.status),
				updatedAt: new Date(),
			})
			.where(
				and(
					eq(intent.id, data.id),
					eq(intent.userId, user.id),
					eq(intent.status, row.status),
				),
			)
			.returning({ id: intent.id });
		if (!updated) {
			throw new Error("Intent status changed. Reload and retry.");
		}
		await recordEvent({
			userId: user.id,
			type: "intent.updated",
			target: data.id,
			payload: { status: data.status },
		});
	});

export const createIntentFn = createServerFn({ method: "POST" })
	.validator((data: { subject: string; to: string; payload: string }) => data)
	.handler(async ({ data }): Promise<InboxItem> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		return queueIntent({
			userId: user.id,
			senderName: user.name,
			senderNpub: current.npub ?? "",
			subject: optionalText(data.subject, "Subject", 200),
			to: requireText(data.to, "Recipient", 200),
			payload: optionalText(data.payload, "Payload", 20000),
		}).then(toInboxItem);
	});

// Invoice ids are the global primary key, so numbering cannot be per-user.
async function nextInvoiceId() {
	const rows = await db.select({ id: invoice.id }).from(invoice);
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
		const id = await nextInvoiceId();
		const amount = requireAmount(data.amount);
		const row = {
			id,
			userId: user.id,
			customer: requireText(data.customer, "Customer handle", 120),
			amountCents: Math.round(amount * 100),
			currency: "USD",
			status: "waiting",
			method: "Manual",
			memo: optionalText(data.memo, "Memo", 500),
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(invoice).values(row);
		await recordAudit({
			userId: user.id,
			action: "invoice.created",
			target: id,
			metadata: { amount },
		});
		await recordEvent({
			userId: user.id,
			type: "invoice.created",
			target: id,
			payload: { amount },
		});
		return toInvoice(row);
	});

export const createInvoicePaymentLinkFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(async ({ data }): Promise<Invoice> => {
		const user = await requireUser();
		const [row] = await db
			.select()
			.from(invoice)
			.where(and(eq(invoice.id, data.id), eq(invoice.userId, user.id)))
			.limit(1);
		if (!row) throw new Error("Invoice not found.");
		if (row.paymentUrl) return toInvoice(row);
		if (!paymentsConfigured()) {
			throw new Error(
				"NOWPayments is not configured. Add NOWPAYMENTS_API and NOWPAYMENTS_IPN.",
			);
		}
		if (row.status !== "waiting" && row.status !== "confirming") {
			throw new Error("Only open invoices can take a payment link.");
		}
		const hosted = await createHostedInvoice({
			orderId: row.id,
			amount: row.amountCents / 100,
			description: `${row.id} · ${row.customer}`,
		});
		const [updated] = await db
			.update(invoice)
			.set({
				providerInvoiceId: hosted.id,
				paymentUrl: hosted.invoiceUrl,
				providerStatus: "waiting",
				method: "NOWPayments",
				updatedAt: new Date(),
			})
			.where(and(eq(invoice.id, row.id), eq(invoice.userId, user.id)))
			.returning();
		await recordAudit({
			userId: user.id,
			action: "invoice.payment_link",
			target: row.id,
		});
		await recordEvent({
			userId: user.id,
			type: "invoice.updated",
			target: row.id,
			payload: {
				providerStatus: "waiting",
				paymentUrl: hosted.invoiceUrl,
			},
		});
		return toInvoice(updated);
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
		await recordAudit({
			userId: user.id,
			action: "invoice.status",
			target: data.id,
			metadata: { status: data.status },
		});
		await recordEvent({
			userId: user.id,
			type: "invoice.updated",
			target: data.id,
			payload: { status: data.status },
		});
	});

export const requestPayoutFn = createServerFn({ method: "POST" })
	.validator((data: { amount: number; destination: string }) => data)
	.handler(async ({ data }): Promise<Payout> => {
		const user = await requireUser();
		const amount = requireAmount(data.amount);
		const destination = requireText(data.destination, "Destination", 200);
		const row = {
			id: `payout-${randomUUID().slice(0, 8)}`,
			userId: user.id,
			amountCents: Math.round(amount * 100),
			destination,
			status: "requested",
			createdAt: new Date(),
		};
		await db.transaction(async (tx) => {
			const invoiceRows = await tx
				.select()
				.from(invoice)
				.where(eq(invoice.userId, user.id));
			const payoutRows = await tx
				.select()
				.from(payout)
				.where(eq(payout.userId, user.id));
			const balance = availableBalance(
				invoiceRows.map(toInvoice),
				payoutRows.map(toPayout),
			);
			if (amount > balance) {
				throw new Error("That is more than your available balance.");
			}
			await tx.insert(payout).values(row);
		});
		await recordAudit({
			userId: user.id,
			action: "payout.requested",
			target: row.id,
			metadata: { amount, destination },
		});
		await recordEvent({
			userId: user.id,
			type: "payout.requested",
			target: row.id,
			payload: { amount },
		});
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
			content: requireText(data.content, "Post", 4000),
			tags: JSON.stringify(["note"]),
			boosts: 0,
			zaps: 0,
			createdAt: new Date(),
		};
		await db.insert(post).values(row);
		await recordEvent({
			userId: user.id,
			type: "post.created",
			target: row.id,
		});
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
			content: requireText(data.content, "Reply", 4000),
			createdAt: new Date(),
		};
		await db.insert(reply).values(row);
		await recordEvent({
			userId: user.id,
			type: "reply.created",
			target: row.postId,
			payload: { replyId: row.id },
		});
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
			name: requireText(data.name, "Agent name", 80),
			npub: requireNpub(data.npub),
			description: optionalText(data.description, "Description", 500),
			status: "active",
			scopes: JSON.stringify(requireScopes(data.scopes)),
			lastSeenAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(agent).values(row);
		await recordAudit({
			userId: user.id,
			action: "agent.created",
			target: row.id,
		});
		await recordEvent({
			userId: user.id,
			type: "agent.created",
			target: row.id,
		});
		return toAgent(row);
	});

export const setAgentStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: AgentStatus }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		if (data.status !== "active" && data.status !== "paused") {
			throw new Error("Unknown agent status.");
		}
		await db
			.update(agent)
			.set({ status: data.status, updatedAt: new Date() })
			.where(and(eq(agent.id, data.id), eq(agent.userId, user.id)));
		await recordAudit({
			userId: user.id,
			action: "agent.status",
			target: data.id,
			metadata: { status: data.status },
		});
		await recordEvent({
			userId: user.id,
			type: "agent.updated",
			target: data.id,
			payload: { status: data.status },
		});
	});

export const setAgentScopesFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; scopes: Scope[] }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await db
			.update(agent)
			.set({
				scopes: JSON.stringify(
					requireScopes(data.scopes, { allowEmpty: true }),
				),
				updatedAt: new Date(),
			})
			.where(and(eq(agent.id, data.id), eq(agent.userId, user.id)));
		await recordAudit({
			userId: user.id,
			action: "agent.scopes",
			target: data.id,
		});
		await recordEvent({
			userId: user.id,
			type: "agent.updated",
			target: data.id,
		});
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
			name: requireText(data.name, "Key name", 80),
			preview,
			hash,
			scopes: JSON.stringify(requireScopes(data.scopes)),
			status: "active",
			lastUsedAt: null,
			createdAt: new Date(),
			updatedAt: new Date(),
		};
		await db.insert(apiKey).values(row);
		await recordAudit({
			userId: user.id,
			action: "api_key.created",
			target: row.id,
		});
		await recordEvent({
			userId: user.id,
			type: "api_key.created",
			target: row.id,
		});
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
		await recordAudit({
			userId: user.id,
			action: "api_key.revoked",
			target: data.id,
		});
		await recordEvent({
			userId: user.id,
			type: "api_key.revoked",
			target: data.id,
		});
	});

export const saveProfileFn = createServerFn({ method: "POST" })
	.validator((data: { name: string; npub: string; bio: string }) => data)
	.handler(async ({ data }) => {
		const current = await requireUser();
		const name = requireText(data.name, "Display name", 80);
		const rawNpub = optionalText(data.npub, "Public handle", 200);
		if (rawNpub && !rawNpub.startsWith("npub1")) {
			throw new Error("Public handle must start with npub1.");
		}
		const npub = rawNpub || null;
		const bio = optionalText(data.bio, "Bio", 500);
		await ensureProfile(current.id);
		await Promise.all([
			db
				.update(user)
				.set({ name, npub, updatedAt: new Date() })
				.where(eq(user.id, current.id)),
			db
				.update(profile)
				.set({ npub, bio, updatedAt: new Date() })
				.where(eq(profile.userId, current.id)),
		]);
		await recordEvent({
			userId: current.id,
			type: "profile.updated",
		});
	});

export const saveSettingsFn = createServerFn({ method: "POST" })
	.validator((data: { prefs: WorkspacePrefs; security: SecurityPrefs }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await ensureProfile(user.id);
		await db
			.update(profile)
			.set({
				auto_claim: requireBool(data.prefs.autoClaim, "Auto-claim"),
				require_ack: requireBool(data.prefs.requireAck, "Require ack"),
				digest: requireBool(data.prefs.digest, "Digest"),
				pow_toll: requireBool(data.prefs.powToll, "Proof-of-work toll"),
				passkey_payout: requireBool(
					data.security.passkeyPayout,
					"Passkey for payouts",
				),
				hide_nsec: requireBool(data.security.hideNsec, "Keep keys local"),
				updatedAt: new Date(),
			})
			.where(eq(profile.userId, user.id));
		await recordAudit({
			userId: user.id,
			action: "settings.updated",
			metadata: {
				passkeyPayout: data.security.passkeyPayout,
				hideNsec: data.security.hideNsec,
			},
		});
		await recordEvent({
			userId: user.id,
			type: "settings.updated",
		});
	});

export const addRelayFn = createServerFn({ method: "POST" })
	.validator((data: { name: string }) => data)
	.handler(async ({ data }): Promise<Relay[]> => {
		const user = await requireUser();
		const row = await ensureProfile(user.id);
		const existing = parseJson<Relay[]>(row.relays, []);
		const name = requireText(data.name, "Relay", 200)
			.replace(/^wss?:\/\//i, "")
			.replace(/\/+$/, "");
		if (!/^[a-z0-9.-]+(:\d+)?(\/[\w./-]*)?$/i.test(name)) {
			throw new Error("That relay address looks invalid.");
		}
		if (existing.some((relay) => relay.name === name)) {
			return existing;
		}
		if (existing.length >= 20) {
			throw new Error("Remove a relay before adding another.");
		}
		const next = [...existing, { name }];
		await db
			.update(profile)
			.set({ relays: JSON.stringify(next), updatedAt: new Date() })
			.where(eq(profile.userId, user.id));
		await recordEvent({
			userId: user.id,
			type: "relay.updated",
			payload: { added: name },
		});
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
		await recordEvent({
			userId: user.id,
			type: "relay.updated",
			payload: { removed: data.name },
		});
		return next;
	});

export const signOutEverywhereFn = createServerFn({ method: "POST" }).handler(
	async () => {
		const user = await requireUser();
		await getAuth().api.revokeSessions({ headers: getRequestHeaders() });
		await recordAudit({
			userId: user.id,
			action: "sessions.revoked",
		});
	},
);

export const deleteAccountFn = createServerFn({ method: "POST" }).handler(
	async () => {
		const current = await requireUser();
		await getAuth().api.revokeSessions({ headers: getRequestHeaders() });
		await db.delete(user).where(eq(user.id, current.id));
	},
);
