import {
	index,
	integer,
	sqliteTable,
	text,
	uniqueIndex,
} from "drizzle-orm/sqlite-core";

const timestamp = (name: string) =>
	integer(name, { mode: "timestamp" }).notNull();

const nullableTimestamp = (name: string) =>
	integer(name, { mode: "timestamp" });

export const user = sqliteTable("user", {
	id: text("id").primaryKey(),
	name: text("name").notNull(),
	email: text("email").notNull().unique(),
	emailVerified: integer("email_verified", { mode: "boolean" })
		.notNull()
		.default(false),
	image: text("image"),
	npub: text("npub"),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const session = sqliteTable("session", {
	id: text("id").primaryKey(),
	expiresAt: timestamp("expires_at"),
	token: text("token").notNull().unique(),
	ipAddress: text("ip_address"),
	userAgent: text("user_agent"),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const account = sqliteTable("account", {
	id: text("id").primaryKey(),
	accountId: text("account_id").notNull(),
	providerId: text("provider_id").notNull(),
	userId: text("user_id")
		.notNull()
		.references(() => user.id, { onDelete: "cascade" }),
	accessToken: text("access_token"),
	refreshToken: text("refresh_token"),
	idToken: text("id_token"),
	accessTokenExpiresAt: nullableTimestamp("access_token_expires_at"),
	refreshTokenExpiresAt: nullableTimestamp("refresh_token_expires_at"),
	scope: text("scope"),
	password: text("password"),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const verification = sqliteTable("verification", {
	id: text("id").primaryKey(),
	identifier: text("identifier").notNull(),
	value: text("value").notNull(),
	expiresAt: timestamp("expires_at"),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const passkey = sqliteTable(
	"passkey",
	{
		id: text("id").primaryKey(),
		name: text("name"),
		publicKey: text("public_key").notNull(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		credentialID: text("credential_id").notNull().unique(),
		counter: integer("counter").notNull().default(0),
		deviceType: text("device_type").notNull(),
		backedUp: integer("backed_up", { mode: "boolean" })
			.notNull()
			.default(false),
		transports: text("transports"),
		createdAt: nullableTimestamp("created_at"),
		aaguid: text("aaguid"),
	},
	(table) => [index("passkey_user_idx").on(table.userId)],
);

export const profile = sqliteTable("profile", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	npub: text("npub"),
	bio: text("bio").notNull().default(""),
	relays: text("relays").notNull().default("[]"),
	auto_claim: integer("auto_claim", { mode: "boolean" })
		.notNull()
		.default(true),
	require_ack: integer("require_ack", { mode: "boolean" })
		.notNull()
		.default(true),
	digest: integer("digest", { mode: "boolean" }).notNull().default(false),
	pow_toll: integer("pow_toll", { mode: "boolean" }).notNull().default(true),
	passkey_payout: integer("passkey_payout", { mode: "boolean" })
		.notNull()
		.default(true),
	hide_nsec: integer("hide_nsec", { mode: "boolean" }).notNull().default(true),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const agent = sqliteTable(
	"agent",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		npub: text("npub").notNull(),
		description: text("description").notNull().default(""),
		status: text("status").notNull().default("active"),
		scopes: text("scopes").notNull().default("[]"),
		lastSeenAt: nullableTimestamp("last_seen_at"),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
	},
	(table) => [index("agent_user_idx").on(table.userId)],
);

export const apiKey = sqliteTable(
	"api_key",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		preview: text("preview").notNull(),
		hash: text("hash").notNull().unique(),
		scopes: text("scopes").notNull().default("[]"),
		status: text("status").notNull().default("active"),
		lastUsedAt: nullableTimestamp("last_used_at"),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
	},
	(table) => [index("api_key_user_idx").on(table.userId)],
);

export const auditEvent = sqliteTable(
	"audit_event",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		action: text("action").notNull(),
		target: text("target"),
		metadata: text("metadata").notNull().default("{}"),
		ipAddress: text("ip_address"),
		createdAt: timestamp("created_at"),
	},
	(table) => [index("audit_event_user_idx").on(table.userId, table.createdAt)],
);

export const intent = sqliteTable(
	"intent",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		subject: text("subject").notNull(),
		senderName: text("sender_name").notNull(),
		senderNpub: text("sender_npub").notNull().default(""),
		recipientNpub: text("recipient_npub").notNull().default(""),
		preview: text("preview").notNull().default(""),
		kind: text("kind").notNull().default("intent"),
		size: text("size").notNull().default("0 B"),
		payload: text("payload").notNull().default("{}"),
		status: text("status").notNull().default("received"),
		lease: text("lease").notNull().default("claimable"),
		nostrEventId: text("nostr_event_id"),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
	},
	(table) => [index("intent_user_idx").on(table.userId)],
);

export const invoice = sqliteTable(
	"invoice",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		customer: text("customer").notNull(),
		amountCents: integer("amount_cents").notNull(),
		currency: text("currency").notNull().default("USD"),
		status: text("status").notNull().default("waiting"),
		method: text("method").notNull().default("USDC · Base"),
		memo: text("memo").notNull().default(""),
		providerInvoiceId: text("provider_invoice_id"),
		paymentUrl: text("payment_url"),
		providerStatus: text("provider_status"),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
	},
	(table) => [
		index("invoice_user_idx").on(table.userId),
		index("invoice_provider_idx").on(table.providerInvoiceId),
	],
);

export const paymentEvent = sqliteTable(
	"payment_event",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		invoiceId: text("invoice_id")
			.notNull()
			.references(() => invoice.id, { onDelete: "cascade" }),
		providerInvoiceId: text("provider_invoice_id").notNull(),
		providerPaymentId: text("provider_payment_id"),
		status: text("status").notNull(),
		payload: text("payload").notNull(),
		receivedAt: timestamp("received_at"),
	},
	(table) => [index("payment_event_invoice_idx").on(table.invoiceId)],
);

export const workspaceEvent = sqliteTable(
	"workspace_event",
	{
		seq: integer("seq").primaryKey({ autoIncrement: true }),
		id: text("id").notNull().unique(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		type: text("type").notNull(),
		target: text("target"),
		payload: text("payload").notNull().default("{}"),
		createdAt: timestamp("created_at"),
	},
	(table) => [index("workspace_event_user_idx").on(table.userId, table.seq)],
);

export const subscription = sqliteTable(
	"subscription",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		name: text("name").notNull(),
		plan: text("plan").notNull(),
		amountCents: integer("amount_cents").notNull(),
		interval: text("interval").notNull().default("month"),
		status: text("status").notNull().default("active"),
		invoiceId: text("invoice_id").references(() => invoice.id, {
			onDelete: "set null",
		}),
		nextBillingAt: nullableTimestamp("next_billing_at"),
		canceledAt: nullableTimestamp("canceled_at"),
		createdAt: timestamp("created_at"),
	},
	(table) => [
		index("subscription_user_idx").on(table.userId),
		index("subscription_invoice_idx").on(table.invoiceId),
	],
);

export const app = sqliteTable(
	"app",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		slug: text("slug").notNull(),
		name: text("name").notNull(),
		description: text("description").notNull().default(""),
		visibility: text("visibility").notNull().default("public"),
		status: text("status").notNull().default("draft"),
		category: text("category"),
		tags: text("tags").notNull().default("[]"),
		homepageUrl: text("homepage_url"),
		repositoryUrl: text("repository_url"),
		readme: text("readme").notNull().default(""),
		latestVersion: text("latest_version"),
		latestManifest: text("latest_manifest"),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
		publishedAt: nullableTimestamp("published_at"),
	},
	(table) => [
		uniqueIndex("app_slug_idx").on(table.slug),
		index("app_user_idx").on(table.userId),
		index("app_registry_idx").on(table.status, table.visibility),
	],
);

export const appRelease = sqliteTable(
	"app_release",
	{
		id: text("id").primaryKey(),
		appId: text("app_id")
			.notNull()
			.references(() => app.id, { onDelete: "cascade" }),
		version: text("version").notNull(),
		checksum: text("checksum").notNull(),
		manifest: text("manifest").notNull(),
		changelog: text("changelog").notNull().default(""),
		publishedAt: timestamp("published_at"),
	},
	(table) => [
		uniqueIndex("app_release_version_idx").on(table.appId, table.version),
		index("app_release_app_idx").on(table.appId),
	],
);

export const payout = sqliteTable(
	"payout",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		amountCents: integer("amount_cents").notNull(),
		destination: text("destination").notNull(),
		status: text("status").notNull().default("requested"),
		createdAt: timestamp("created_at"),
	},
	(table) => [index("payout_user_idx").on(table.userId)],
);

export const idempotencyKey = sqliteTable(
	"idempotency_key",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		endpoint: text("endpoint").notNull(),
		key: text("key").notNull(),
		status: integer("status"),
		body: text("body"),
		createdAt: timestamp("created_at"),
	},
	(table) => [
		uniqueIndex("idempotency_scope_idx").on(
			table.userId,
			table.endpoint,
			table.key,
		),
		index("idempotency_created_idx").on(table.createdAt),
	],
);

export const post = sqliteTable(
	"post",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		author: text("author").notNull(),
		npub: text("npub").notNull().default(""),
		content: text("content").notNull(),
		tags: text("tags").notNull().default("[]"),
		boosts: integer("boosts").notNull().default(0),
		zaps: integer("zaps").notNull().default(0),
		nostrEventId: text("nostr_event_id"),
		createdAt: timestamp("created_at"),
	},
	(table) => [index("post_user_idx").on(table.userId)],
);

export const reply = sqliteTable(
	"reply",
	{
		id: text("id").primaryKey(),
		postId: text("post_id")
			.notNull()
			.references(() => post.id, { onDelete: "cascade" }),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		author: text("author").notNull(),
		npub: text("npub").notNull().default(""),
		content: text("content").notNull(),
		nostrEventId: text("nostr_event_id"),
		createdAt: timestamp("created_at"),
	},
	(table) => [index("reply_post_idx").on(table.postId)],
);

export const nostrIdentity = sqliteTable("nostr_identity", {
	userId: text("user_id")
		.primaryKey()
		.references(() => user.id, { onDelete: "cascade" }),
	pubkey: text("pubkey").notNull().unique(),
	npub: text("npub").notNull().unique(),
	keyCiphertext: text("key_ciphertext").notNull(),
	derivation: text("derivation").notNull().default("hkdf-sha256/v1"),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const nostrEvent = sqliteTable(
	"nostr_event",
	{
		id: text("id").primaryKey(),
		kind: integer("kind").notNull(),
		pubkey: text("pubkey").notNull(),
		createdAt: integer("created_at").notNull(),
		content: text("content").notNull().default(""),
		tags: text("tags").notNull().default("[]"),
		sig: text("sig").notNull(),
		ownerUserId: text("owner_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		receivedAt: timestamp("received_at"),
	},
	(table) => [
		index("nostr_event_pubkey_idx").on(table.pubkey, table.createdAt),
		index("nostr_event_kind_idx").on(table.kind, table.createdAt),
	],
);

export const wallet = sqliteTable("wallet", {
	id: text("id").primaryKey(),
	userId: text("user_id")
		.notNull()
		.unique()
		.references(() => user.id, { onDelete: "cascade" }),
	address: text("address").notNull().unique(),
	publicKey: text("public_key").notNull(),
	derivation: text("derivation").notNull().default("hkdf-sha256/v1"),
	createdAt: timestamp("created_at"),
	updatedAt: timestamp("updated_at"),
});

export const railTransaction = sqliteTable(
	"rail_transaction",
	{
		id: text("id").primaryKey(),
		userId: text("user_id")
			.notNull()
			.references(() => user.id, { onDelete: "cascade" }),
		recipientUserId: text("recipient_user_id").references(() => user.id, {
			onDelete: "set null",
		}),
		walletId: text("wallet_id")
			.notNull()
			.references(() => wallet.id, { onDelete: "cascade" }),
		agentId: text("agent_id").references(() => agent.id, {
			onDelete: "set null",
		}),
		sourceAddress: text("source_address").notNull(),
		destination: text("destination").notNull(),
		memo: text("memo").notNull().default(""),
		reference: text("reference").notNull().default(""),
		amountCents: integer("amount_cents").notNull(),
		feeBps: integer("fee_bps").notNull(),
		feeCents: integer("fee_cents").notNull(),
		netCents: integer("net_cents").notNull(),
		currency: text("currency").notNull().default("USD"),
		status: text("status").notNull().default("pending"),
		detail: text("detail").notNull().default(""),
		createdAt: timestamp("created_at"),
		updatedAt: timestamp("updated_at"),
		settledAt: nullableTimestamp("settled_at"),
	},
	(table) => [
		index("rail_transaction_user_idx").on(table.userId, table.createdAt),
		index("rail_transaction_recipient_idx").on(
			table.recipientUserId,
			table.createdAt,
		),
		index("rail_transaction_status_idx").on(table.status),
	],
);

export const schema = {
	user,
	session,
	account,
	verification,
	passkey,
	profile,
	agent,
	apiKey,
	auditEvent,
	intent,
	invoice,
	paymentEvent,
	workspaceEvent,
	subscription,
	app,
	appRelease,
	payout,
	idempotencyKey,
	post,
	reply,
	nostrIdentity,
	nostrEvent,
	wallet,
	railTransaction,
};
