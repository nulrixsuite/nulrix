import type { Scope } from "@nulrix/core";
import type {
	AppCategory,
	AppManifest,
	AppStatus,
	AppVisibility,
} from "@nulrix/registry";

export type FetchLike = (
	input: string | URL | Request,
	init?: RequestInit,
) => Promise<Response>;

export type NulrixClientOptions = {
	baseUrl?: string;
	apiKey?: string;
	fetch?: FetchLike;
	headers?: Record<string, string>;
};

export type RequestOptions = {
	idempotencyKey?: string;
	headers?: Record<string, string>;
};

export type RateLimitInfo = {
	limit: number | null;
	remaining: number | null;
	reset: number | null;
};

export class NulrixApiError extends Error {
	readonly status: number;
	readonly body: unknown;
	readonly retryAfter: number | null;
	readonly rateLimit: RateLimitInfo;

	constructor(
		message: string,
		status: number,
		body: unknown,
		headers: Headers,
	) {
		super(message);
		this.name = "NulrixApiError";
		this.status = status;
		this.body = body;
		this.retryAfter = parseIntegerHeader(headers, "retry-after");
		this.rateLimit = {
			limit: parseIntegerHeader(headers, "ratelimit-limit"),
			remaining: parseIntegerHeader(headers, "ratelimit-remaining"),
			reset: parseIntegerHeader(headers, "ratelimit-reset"),
		};
	}
}

function parseIntegerHeader(headers: Headers, name: string): number | null {
	const raw = headers.get(name);
	if (raw === null) return null;
	const value = Number(raw);
	return Number.isFinite(value) ? value : null;
}

type QueryValue = string | number | boolean | undefined | null;

function buildQuery(query?: Record<string, QueryValue>): string {
	if (!query) return "";
	const params = new URLSearchParams();
	for (const [key, value] of Object.entries(query)) {
		if (value === undefined || value === null || value === "") continue;
		params.set(key, String(value));
	}
	const encoded = params.toString();
	return encoded ? `?${encoded}` : "";
}

export type PaginationParams = { limit?: number; offset?: number };

export type MeResponse = {
	id: string;
	name: string;
	email: string;
	npub: string;
	pubkey: string;
	wallet: {
		id: string;
		address: string;
		public_key: string;
		derivation: string;
	};
	plan: {
		id: string;
		name: string;
		limits: {
			requests_per_minute: number;
			apps: number;
			seats: number;
			audit_retention_days: number;
			audit_export: boolean;
			transaction_fee_bps: number;
			transaction_fee_percent: string;
		};
	};
	key: { id: string; name: string; scopes: Scope[] };
};

export type ApiKeyRecord = {
	id: string;
	name: string;
	preview: string;
	scopes: Scope[];
	status: string;
	last_used_at: string | null;
	created_at: string | null;
};

export type AgentRecord = {
	id: string;
	name: string;
	npub: string;
	description: string;
	status: string;
	scopes: Scope[];
	last_seen_at: string | null;
	created_at: string | null;
};

export type IntentRecord = {
	id: string;
	subject: string;
	from: string;
	to: string;
	preview: string;
	kind: string;
	size: string;
	status: string;
	lease: string;
	payload: string;
	nostr_event_id: string | null;
	transport: string;
	created_at: string | null;
	updated_at: string | null;
};

export type PostRecord = {
	id: string;
	author: string;
	npub: string;
	content: string;
	tags: string[];
	boosts: number;
	zaps: number;
	nostr_event_id: string | null;
	replies?: ReplyRecord[];
	created_at: string | null;
};

export type ReplyRecord = {
	id: string;
	author: string;
	npub: string;
	content: string;
	nostr_event_id: string | null;
	created_at: string | null;
};

export type InvoiceRecord = {
	id: string;
	customer: string;
	amount: number;
	currency: string;
	status: string;
	method: string;
	memo: string;
	provider_invoice_id: string | null;
	payment_url: string | null;
	provider_status: string | null;
	created_at: string;
	updated_at: string;
};

export type PayoutRecord = {
	id: string;
	amount: number;
	direction?: string;
	destination: string;
	status: string;
	created_at: string | null;
};

export type RailStatus = "pending" | "settled" | "failed" | "refunded";

export type RailTransactionRecord = {
	id: string;
	direction: "incoming" | "outgoing";
	source_address: string;
	destination: string;
	agent_id: string | null;
	memo: string;
	reference: string;
	amount: number;
	fee: number;
	net: number;
	fee_bps: number;
	fee_percent: string;
	currency: string;
	status: RailStatus;
	detail: string;
	internal: boolean;
	created_at: string | null;
	updated_at: string | null;
	settled_at: string | null;
};

export type RailFeeScheduleEntry = {
	id: string;
	name: string;
	fee_bps: number;
	fee_percent: string;
};

export type RailFeesResponse = {
	plan: { id: string; name: string };
	fee_bps: number;
	fee_percent: string;
	schedule: RailFeeScheduleEntry[];
};

export type SubscriptionRecord = {
	id: string;
	name: string;
	plan: string;
	amount: number;
	currency: string;
	interval: string;
	status: string;
	next_billing_at: string | null;
	created_at: string | null;
	invoice_id: string | null;
	payment_url: string | null;
};

export type AuditEventRecord = {
	id: string;
	action: string;
	target: string | null;
	metadata: Record<string, unknown>;
	ip_address: string | null;
	created_at: string | null;
};

export type AppRecord = {
	id: string;
	slug: string;
	name: string;
	description: string;
	visibility: AppVisibility;
	status: AppStatus;
	category: AppCategory | null;
	tags: string[];
	homepage_url: string | null;
	repository_url: string | null;
	readme: string;
	latest_version: string | null;
	manifest: AppManifest | null;
	owner: string | null;
	is_owner?: boolean;
	created_at: string | null;
	updated_at: string | null;
	published_at: string | null;
};

export type AppReleaseRecord = {
	id: string;
	version: string;
	checksum: string;
	changelog: string;
	manifest: AppManifest;
	published_at: string | null;
};

export class NulrixClient {
	private readonly baseUrl: string;
	private readonly apiKey: string | undefined;
	private readonly fetchImpl: FetchLike;
	private readonly extraHeaders: Record<string, string>;

	constructor(options: NulrixClientOptions = {}) {
		this.baseUrl = (options.baseUrl ?? "http://localhost:3006").replace(
			/\/+$/,
			"",
		);
		this.apiKey = options.apiKey;
		this.fetchImpl = options.fetch ?? globalThis.fetch.bind(globalThis);
		this.extraHeaders = options.headers ?? {};
	}

	private async request<T>(
		method: string,
		path: string,
		input: {
			query?: Record<string, QueryValue>;
			body?: unknown;
			options?: RequestOptions;
		} = {},
	): Promise<T> {
		const response = await this.send(method, path, input);
		return (await response.json()) as T;
	}

	private async send(
		method: string,
		path: string,
		input: {
			query?: Record<string, QueryValue>;
			body?: unknown;
			options?: RequestOptions;
		} = {},
	): Promise<Response> {
		const headers: Record<string, string> = {
			accept: "application/json",
			...this.extraHeaders,
			...(input.options?.headers ?? {}),
		};
		if (this.apiKey) headers.authorization = `Bearer ${this.apiKey}`;
		if (input.options?.idempotencyKey) {
			headers["idempotency-key"] = input.options.idempotencyKey;
		}
		let body: string | undefined;
		if (input.body !== undefined) {
			headers["content-type"] = "application/json";
			body = JSON.stringify(input.body);
		}
		const response = await this.fetchImpl(
			`${this.baseUrl}${path}${buildQuery(input.query)}`,
			{ method, headers, body },
		);
		if (!response.ok) {
			const text = await response.text();
			let parsed: unknown = text;
			try {
				parsed = JSON.parse(text);
			} catch {
				// Keep raw text error bodies.
			}
			const message =
				parsed &&
				typeof parsed === "object" &&
				"error" in parsed &&
				typeof (parsed as { error?: unknown }).error === "string"
					? (parsed as { error: string }).error
					: `Request failed with status ${response.status}.`;
			throw new NulrixApiError(
				message,
				response.status,
				parsed,
				response.headers,
			);
		}
		return response;
	}

	me(): Promise<MeResponse> {
		return this.request("GET", "/api/v1/me");
	}

	async listKeys(params: PaginationParams = {}): Promise<ApiKeyRecord[]> {
		const result = await this.request<{ items: ApiKeyRecord[] }>(
			"GET",
			"/api/v1/keys",
			{ query: { ...params } },
		);
		return result.items;
	}

	createKey(
		input: { name: string; scopes: Scope[] },
		options?: RequestOptions,
	): Promise<ApiKeyRecord & { secret: string }> {
		return this.request("POST", "/api/v1/keys", { body: input, options });
	}

	async revokeKey(id: string): Promise<void> {
		await this.request("DELETE", `/api/v1/keys/${encodeURIComponent(id)}`);
	}

	async listAgents(params: PaginationParams = {}): Promise<AgentRecord[]> {
		const result = await this.request<{ items: AgentRecord[] }>(
			"GET",
			"/api/v1/agents",
			{ query: { ...params } },
		);
		return result.items;
	}

	createAgent(
		input: {
			name: string;
			npub: string;
			description?: string;
			scopes: Scope[];
		},
		options?: RequestOptions,
	): Promise<AgentRecord> {
		return this.request("POST", "/api/v1/agents", { body: input, options });
	}

	getAgent(id: string): Promise<AgentRecord> {
		return this.request("GET", `/api/v1/agents/${encodeURIComponent(id)}`);
	}

	updateAgent(
		id: string,
		input: {
			status?: "active" | "paused";
			scopes?: Scope[];
			description?: string;
		},
	): Promise<AgentRecord> {
		return this.request("PATCH", `/api/v1/agents/${encodeURIComponent(id)}`, {
			body: input,
		});
	}

	async listIntents(
		params: PaginationParams & { status?: string } = {},
	): Promise<IntentRecord[]> {
		const result = await this.request<{ items: IntentRecord[] }>(
			"GET",
			"/api/v1/inbox/intents",
			{ query: { ...params } },
		);
		return result.items;
	}

	createIntent(
		input: { to: string; subject?: string; payload?: string },
		options?: RequestOptions,
	): Promise<IntentRecord> {
		return this.request("POST", "/api/v1/inbox/intents", {
			body: input,
			options,
		});
	}

	getIntent(id: string): Promise<IntentRecord> {
		return this.request(
			"GET",
			`/api/v1/inbox/intents/${encodeURIComponent(id)}`,
		);
	}

	updateIntentStatus(id: string, status: string): Promise<IntentRecord> {
		return this.request(
			"PATCH",
			`/api/v1/inbox/intents/${encodeURIComponent(id)}`,
			{ body: { status } },
		);
	}

	async listPosts(params: PaginationParams = {}): Promise<PostRecord[]> {
		const result = await this.request<{ items: PostRecord[] }>(
			"GET",
			"/api/v1/mesh/posts",
			{ query: { ...params } },
		);
		return result.items;
	}

	createPost(
		input: { content: string },
		options?: RequestOptions,
	): Promise<PostRecord> {
		return this.request("POST", "/api/v1/mesh/posts", { body: input, options });
	}

	getPost(id: string): Promise<PostRecord> {
		return this.request("GET", `/api/v1/mesh/posts/${encodeURIComponent(id)}`);
	}

	createReply(
		postId: string,
		input: { content: string },
		options?: RequestOptions,
	): Promise<ReplyRecord> {
		return this.request(
			"POST",
			`/api/v1/mesh/posts/${encodeURIComponent(postId)}/replies`,
			{ body: input, options },
		);
	}

	async listInvoices(
		params: PaginationParams & { status?: string } = {},
	): Promise<InvoiceRecord[]> {
		const result = await this.request<{ items: InvoiceRecord[] }>(
			"GET",
			"/api/v1/wallet/invoices",
			{ query: { ...params } },
		);
		return result.items;
	}

	createInvoice(
		input: { customer: string; amount: number; memo?: string },
		options?: RequestOptions,
	): Promise<InvoiceRecord> {
		return this.request("POST", "/api/v1/wallet/invoices", {
			body: input,
			options,
		});
	}

	getInvoice(id: string): Promise<InvoiceRecord> {
		return this.request(
			"GET",
			`/api/v1/wallet/invoices/${encodeURIComponent(id)}`,
		);
	}

	updateInvoiceStatus(id: string, status: string): Promise<InvoiceRecord> {
		return this.request(
			"PATCH",
			`/api/v1/wallet/invoices/${encodeURIComponent(id)}`,
			{ body: { status } },
		);
	}

	createInvoicePaymentLink(id: string): Promise<InvoiceRecord> {
		return this.request(
			"POST",
			`/api/v1/wallet/invoices/${encodeURIComponent(id)}/payment-link`,
		);
	}

	async listPayouts(params: PaginationParams = {}): Promise<PayoutRecord[]> {
		const result = await this.request<{ items: PayoutRecord[] }>(
			"GET",
			"/api/v1/wallet/payouts",
			{ query: { ...params } },
		);
		return result.items;
	}

	createPayout(
		input: { amount: number; destination: string },
		options?: RequestOptions,
	): Promise<PayoutRecord> {
		return this.request("POST", "/api/v1/wallet/payouts", {
			body: input,
			options,
		});
	}

	getPayout(id: string): Promise<PayoutRecord> {
		return this.request(
			"GET",
			`/api/v1/wallet/payouts/${encodeURIComponent(id)}`,
		);
	}

	getRailFees(): Promise<RailFeesResponse> {
		return this.request("GET", "/api/v1/rails/fees");
	}

	async listRailTransactions(
		params: PaginationParams & { status?: string } = {},
	): Promise<RailTransactionRecord[]> {
		const result = await this.request<{ items: RailTransactionRecord[] }>(
			"GET",
			"/api/v1/rails/transactions",
			{ query: { ...params } },
		);
		return result.items;
	}

	getRailTransaction(id: string): Promise<RailTransactionRecord> {
		return this.request(
			"GET",
			`/api/v1/rails/transactions/${encodeURIComponent(id)}`,
		);
	}

	createRailTransaction(
		input: {
			destination: string;
			amount: number;
			memo?: string;
			reference?: string;
			agentId?: string;
		},
		options?: RequestOptions,
	): Promise<RailTransactionRecord> {
		return this.request("POST", "/api/v1/rails/transactions", {
			body: input,
			options,
		});
	}

	updateRailTransactionStatus(
		id: string,
		input: { status: RailStatus; detail?: string },
	): Promise<RailTransactionRecord> {
		return this.request(
			"PATCH",
			`/api/v1/rails/transactions/${encodeURIComponent(id)}`,
			{ body: input },
		);
	}

	async listSubscriptions(
		params: PaginationParams = {},
	): Promise<SubscriptionRecord[]> {
		const result = await this.request<{ items: SubscriptionRecord[] }>(
			"GET",
			"/api/v1/subscriptions",
			{ query: { ...params } },
		);
		return result.items;
	}

	getSubscription(id: string): Promise<SubscriptionRecord> {
		return this.request(
			"GET",
			`/api/v1/subscriptions/${encodeURIComponent(id)}`,
		);
	}

	startSubscriptionCheckout(
		plan: "developer" | "team",
		options?: RequestOptions,
	): Promise<SubscriptionRecord & { invoice: InvoiceRecord }> {
		return this.request("POST", "/api/v1/subscriptions", {
			body: { plan },
			options,
		});
	}

	cancelSubscription(id: string): Promise<SubscriptionRecord> {
		return this.request(
			"PATCH",
			`/api/v1/subscriptions/${encodeURIComponent(id)}`,
			{ body: { status: "canceled" } },
		);
	}

	async listActivity(
		params: PaginationParams = {},
	): Promise<AuditEventRecord[]> {
		const result = await this.request<{ items: AuditEventRecord[] }>(
			"GET",
			"/api/v1/activity",
			{ query: { ...params } },
		);
		return result.items;
	}

	async exportActivityCsv(params: PaginationParams = {}): Promise<string> {
		const response = await this.send("GET", "/api/v1/activity", {
			query: { ...params, format: "csv" },
			options: { headers: { accept: "text/csv" } },
		});
		return response.text();
	}

	async listApps(
		params: PaginationParams & {
			q?: string;
			category?: string;
			mine?: boolean;
		} = {},
	): Promise<AppRecord[]> {
		const result = await this.request<{ items: AppRecord[] }>(
			"GET",
			"/api/v1/apps",
			{ query: { ...params } },
		);
		return result.items;
	}

	getApp(slug: string): Promise<AppRecord> {
		return this.request("GET", `/api/v1/apps/${encodeURIComponent(slug)}`);
	}

	createApp(
		input: {
			name: string;
			slug?: string;
			description?: string;
			visibility?: AppVisibility;
			category?: AppCategory;
			homepageUrl?: string;
			repositoryUrl?: string;
			readme?: string;
		},
		options?: RequestOptions,
	): Promise<AppRecord> {
		return this.request("POST", "/api/v1/apps", { body: input, options });
	}

	updateApp(
		slug: string,
		input: {
			name?: string;
			description?: string;
			visibility?: AppVisibility;
			category?: AppCategory;
			homepageUrl?: string;
			repositoryUrl?: string;
			readme?: string;
		},
	): Promise<AppRecord> {
		return this.request("PATCH", `/api/v1/apps/${encodeURIComponent(slug)}`, {
			body: input,
		});
	}

	publishApp(
		slug: string,
		input: {
			manifest: AppManifest;
			changelog?: string;
			readme?: string;
		},
		options?: RequestOptions,
	): Promise<AppRecord & { release: AppReleaseRecord }> {
		return this.request(
			"POST",
			`/api/v1/apps/${encodeURIComponent(slug)}/publish`,
			{ body: input, options },
		);
	}

	async listAppReleases(slug: string): Promise<AppReleaseRecord[]> {
		const result = await this.request<{ items: AppReleaseRecord[] }>(
			"GET",
			`/api/v1/apps/${encodeURIComponent(slug)}/releases`,
		);
		return result.items;
	}
}

export function createClient(options: NulrixClientOptions = {}): NulrixClient {
	return new NulrixClient(options);
}
