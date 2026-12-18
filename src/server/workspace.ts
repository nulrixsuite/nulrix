import { feePercentLabel } from "@nulrix/core";
import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { and, asc, desc, eq, gte, or } from "drizzle-orm";
import {
	type ActivityEntry,
	type Agent,
	type AgentStatus,
	type ApiKey,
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
	type RailStatus,
	type RailTransaction,
	type Relay,
	type Reply,
	type Scope,
	type SecurityPrefs,
	type Subscription,
	type SubscriptionInterval,
	type SubscriptionStatus,
	type Wallet,
	type WorkspacePrefs,
	type WorkspaceSnapshot,
} from "../lib/data";
import { createAgent } from "./agents";
import { createApiKey, revokeApiKey } from "./api-keys";
import {
	auditEventsCsv,
	auditRetentionCutoff,
	listAuditEvents,
	recordAudit,
} from "./audit";
import { getAuth } from "./auth";
import { db } from "./db";
import { recordEvent } from "./events";
import {
	canTransition,
	DELIVERY_STATUSES,
	queueIntent,
	toInboxItem,
} from "./intents";
import { attachPaymentLink, createInvoice, setInvoiceStatus } from "./invoices";
import { createPost, createReply } from "./mesh";
import { ensureNostrIdentity } from "./nostr/identity";
import { ensureMasterWallet } from "./nostr/wallet";
import { createPayout } from "./payouts";
import { getPlanForUser } from "./plans";
import { createRailTransaction, updateRailTransaction } from "./rails";
import {
	agent,
	apiKey,
	app,
	auditEvent,
	intent,
	invoice,
	payout,
	post,
	profile,
	railTransaction,
	reply,
	subscription,
	user,
} from "./schema";
import {
	cancelSubscription,
	startSubscriptionCheckout,
	syncSubscriptionForInvoice,
} from "./subscriptions";

const DEFAULT_RELAYS: Relay[] = [];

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
	const identity = await ensureNostrIdentity(userId);
	const [existing] = await profileRow(userId);
	if (!existing) {
		await db
			.insert(profile)
			.values({
				userId,
				npub: identity.npub,
				createdAt: new Date(),
				updatedAt: new Date(),
			})
			.onConflictDoNothing();
	} else if (existing.npub !== identity.npub) {
		const now = new Date();
		await Promise.all([
			db
				.update(profile)
				.set({ npub: identity.npub, updatedAt: now })
				.where(eq(profile.userId, userId)),
			db
				.update(user)
				.set({ npub: identity.npub, updatedAt: now })
				.where(eq(user.id, userId)),
		]);
	}
	const [created] = await profileRow(userId);
	if (!created) throw new Error("Could not create the workspace profile.");
	return created;
}

async function loadSnapshot(user: { id: string; name: string; email: string }) {
	const current = await ensureProfile(user.id);
	const walletRow = await ensureMasterWallet(user.id);
	const plan = await getPlanForUser(user.id);
	const auditCutoff = auditRetentionCutoff(plan.limits.auditRetentionDays);
	const [
		agentRows,
		keyRows,
		appRows,
		intentRows,
		invoiceRows,
		subscriptionRows,
		payoutRows,
		railRows,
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
		db.select({ id: app.id }).from(app).where(eq(app.userId, user.id)),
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
			.from(railTransaction)
			.where(
				or(
					eq(railTransaction.userId, user.id),
					eq(railTransaction.recipientUserId, user.id),
				),
			)
			.orderBy(desc(railTransaction.createdAt)),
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
			.where(
				and(
					eq(auditEvent.userId, user.id),
					gte(auditEvent.createdAt, auditCutoff),
				),
			)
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
		plan,
		profile: toProfile(user, current),
		wallet: toWallet(walletRow),
		inbox: intentRows.map(toInboxItem),
		invoices: invoiceRows.map(toInvoice),
		subscriptions: subscriptionRows.map(toSubscription),
		payouts: payoutRows.map(toPayout),
		railTransactions: railRows.map((row) => toRailTransaction(row, user.id)),
		agents: agentRows.map(toAgent),
		apiKeys: keyRows.map(toApiKey),
		appsCount: appRows.length,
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

function toWallet(row: {
	address: string;
	publicKey: string;
	derivation: string;
	createdAt: Date | null;
}): Wallet {
	return {
		address: row.address,
		publicKey: row.publicKey,
		derivation: row.derivation,
		createdAt: row.createdAt ? formatDayTime(row.createdAt) : "—",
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
	invoiceId: string | null;
}): Subscription {
	return {
		id: row.id,
		name: row.name,
		plan: row.plan,
		amount: row.amountCents / 100,
		interval: (row.interval as SubscriptionInterval) ?? "month",
		status: row.status as SubscriptionStatus,
		nextBilling: row.nextBillingAt ? formatDay(row.nextBillingAt) : "—",
		invoiceId: row.invoiceId,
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

function toRailTransaction(
	row: {
		id: string;
		userId: string;
		recipientUserId: string | null;
		sourceAddress: string;
		destination: string;
		agentId: string | null;
		memo: string;
		reference: string;
		amountCents: number;
		feeBps: number;
		feeCents: number;
		netCents: number;
		currency: string;
		status: string;
		detail: string;
		createdAt: Date;
		settledAt: Date | null;
	},
	viewerUserId: string,
): RailTransaction {
	return {
		id: row.id,
		direction: row.userId === viewerUserId ? "outgoing" : "incoming",
		sourceAddress: row.sourceAddress,
		destination: row.destination,
		agentId: row.agentId,
		memo: row.memo,
		reference: row.reference,
		amount: row.amountCents / 100,
		fee: row.feeCents / 100,
		net: row.netCents / 100,
		feeBps: row.feeBps,
		feePercent: feePercentLabel(row.feeBps),
		currency: row.currency,
		status: row.status as RailStatus,
		detail: row.detail,
		createdAt: formatDayTime(row.createdAt),
		settledAt: row.settledAt ? formatDayTime(row.settledAt) : null,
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

export const exportAuditCsvFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<string> => {
		const user = await requireUser();
		const plan = await getPlanForUser(user.id);
		if (!plan.limits.auditExport) {
			throw new Error("CSV audit export requires the Developer or Team plan.");
		}
		const rows = await listAuditEvents(
			user.id,
			{ limit: 1000, offset: 0 },
			{ retentionDays: plan.limits.auditRetentionDays },
		);
		return auditEventsCsv(rows);
	},
);

export const createInvoiceFn = createServerFn({ method: "POST" })
	.validator((data: { customer: string; amount: number; memo: string }) => data)
	.handler(async ({ data }): Promise<Invoice> => {
		const user = await requireUser();
		const row = await createInvoice({
			userId: user.id,
			customer: data.customer,
			amount: data.amount,
			memo: data.memo,
		});
		return toInvoice(row);
	});

export const createInvoicePaymentLinkFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(async ({ data }): Promise<Invoice> => {
		const user = await requireUser();
		const row = await attachPaymentLink({ userId: user.id, id: data.id });
		return toInvoice(row);
	});

export const setInvoiceStatusFn = createServerFn({ method: "POST" })
	.validator((data: { id: string; status: InvoiceStatus }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		const row = await setInvoiceStatus({
			userId: user.id,
			id: data.id,
			status: data.status,
		});
		await syncSubscriptionForInvoice({
			invoiceId: row.id,
			userId: user.id,
			status: row.status as InvoiceStatus,
		});
	});

export const startSubscriptionCheckoutFn = createServerFn({ method: "POST" })
	.validator((data: { plan: string }) => data)
	.handler(
		async ({
			data,
		}): Promise<{ subscription: Subscription; invoice: Invoice }> => {
			const user = await requireUser();
			const result = await startSubscriptionCheckout({
				userId: user.id,
				plan: data.plan,
				customer: user.email || user.name,
			});
			return {
				subscription: toSubscription(result.row),
				invoice: toInvoice(result.invoice),
			};
		},
	);

export const cancelSubscriptionFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(async ({ data }): Promise<Subscription> => {
		const user = await requireUser();
		const row = await cancelSubscription({ userId: user.id, id: data.id });
		return toSubscription(row);
	});

export const requestPayoutFn = createServerFn({ method: "POST" })
	.validator((data: { amount: number; destination: string }) => data)
	.handler(async ({ data }): Promise<Payout> => {
		const user = await requireUser();
		const row = await createPayout({
			userId: user.id,
			amount: data.amount,
			destination: data.destination,
		});
		return toPayout(row);
	});

export const createRailTransactionFn = createServerFn({ method: "POST" })
	.validator(
		(data: {
			destination: string;
			amount: number;
			memo?: string;
			reference?: string;
			agentId?: string;
		}) => data,
	)
	.handler(async ({ data }): Promise<RailTransaction> => {
		const user = await requireUser();
		const plan = await getPlanForUser(user.id);
		const row = await createRailTransaction({
			userId: user.id,
			plan,
			body: data,
		});
		return toRailTransaction(row, user.id);
	});

export const setRailTransactionStatusFn = createServerFn({ method: "POST" })
	.validator(
		(data: { id: string; status: RailStatus; detail?: string }) => data,
	)
	.handler(async ({ data }): Promise<RailTransaction> => {
		const user = await requireUser();
		const row = await updateRailTransaction({
			userId: user.id,
			id: data.id,
			body: { status: data.status, detail: data.detail },
		});
		return toRailTransaction(row, user.id);
	});

export const createPostFn = createServerFn({ method: "POST" })
	.validator((data: { content: string }) => data)
	.handler(async ({ data }): Promise<Post> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		const row = await createPost({
			userId: user.id,
			author: user.name,
			npub: current.npub ?? "",
			content: data.content,
		});
		return toPost(row, []);
	});

export const createReplyFn = createServerFn({ method: "POST" })
	.validator((data: { postId: string; content: string }) => data)
	.handler(async ({ data }): Promise<Reply> => {
		const user = await requireUser();
		const current = await ensureProfile(user.id);
		const row = await createReply({
			userId: user.id,
			author: user.name,
			npub: current.npub ?? "",
			postId: data.postId,
			content: data.content,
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
		const row = await createAgent({
			userId: user.id,
			name: data.name,
			npub: data.npub,
			description: data.description,
			scopes: data.scopes,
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
		const { row, raw } = await createApiKey({
			userId: user.id,
			name: data.name,
			scopes: data.scopes,
		});
		return { key: toApiKey(row), raw };
	});

export const revokeApiKeyFn = createServerFn({ method: "POST" })
	.validator((data: { id: string }) => data)
	.handler(async ({ data }) => {
		const user = await requireUser();
		await revokeApiKey({ userId: user.id, id: data.id });
	});

export const saveProfileFn = createServerFn({ method: "POST" })
	.validator((data: { name: string; npub: string; bio: string }) => data)
	.handler(async ({ data }) => {
		const current = await requireUser();
		const identity = await ensureNostrIdentity(current.id);
		const name = requireText(data.name, "Display name", 80);
		const npub = identity.npub;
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
