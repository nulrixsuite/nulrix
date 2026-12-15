export type DeliveryStatus =
	| "received"
	| "claimed"
	| "running"
	| "acked"
	| "failed";

export type InvoiceStatus =
	| "waiting"
	| "confirming"
	| "finished"
	| "partially_paid"
	| "expired"
	| "failed"
	| "refunded";

export type AgentStatus = "active" | "paused";
export type KeyStatus = "active" | "revoked";
export type SubscriptionStatus = "active" | "past_due" | "canceled" | "paused";
export type SubscriptionInterval = "month" | "year";

export const ALL_SCOPES = [
	"auth:*",
	"inbox:read",
	"inbox:write",
	"wallet:pay",
	"wallet:manage",
	"mesh:read",
	"mesh:write",
] as const;

export type Scope = (typeof ALL_SCOPES)[number];

export function isScope(value: unknown): value is Scope {
	return (
		typeof value === "string" &&
		(ALL_SCOPES as readonly string[]).includes(value)
	);
}

export type InboxItem = {
	id: string;
	subject: string;
	from: string;
	to: string;
	preview: string;
	kind: string;
	size: string;
	receivedAt: string;
	status: DeliveryStatus;
	lease: string;
	payload: string;
	attachment?: { name: string; hash: string; size: string };
};

export type Invoice = {
	id: string;
	customer: string;
	amount: number;
	currency: "USD";
	status: InvoiceStatus;
	createdAt: string;
	method: string;
	memo: string;
	providerInvoiceId: string | null;
	paymentUrl: string | null;
	providerStatus: string | null;
};

export type Subscription = {
	id: string;
	name: string;
	plan: string;
	amount: number;
	interval: SubscriptionInterval;
	status: SubscriptionStatus;
	nextBilling: string;
};

export type Relay = {
	name: string;
};

export type Agent = {
	id: string;
	name: string;
	npub: string;
	description: string;
	status: AgentStatus;
	scopes: Scope[];
	lastSeen: string;
};

export type Reply = {
	id: string;
	author: string;
	npub: string;
	content: string;
	createdAt: string;
};

export type Post = {
	id: string;
	author: string;
	npub: string;
	content: string;
	tags: string[];
	createdAt: string;
	boosts: number;
	zaps: number;
	replies: Reply[];
};

export type ApiKey = {
	id: string;
	name: string;
	preview: string;
	scopes: Scope[];
	createdAt: string;
	lastUsed: string;
	status: KeyStatus;
};

export type WorkspacePrefs = {
	autoClaim: boolean;
	requireAck: boolean;
	digest: boolean;
	powToll: boolean;
};

export type SecurityPrefs = {
	passkeyPayout: boolean;
	hideNsec: boolean;
};

export type Profile = {
	name: string;
	email: string;
	npub: string | null;
	bio: string;
	relays: Relay[];
	prefs: WorkspacePrefs;
	security: SecurityPrefs;
};

export type Payout = {
	id: string;
	amount: number;
	destination: string;
	status: string;
	createdAt: string;
};

export type ActivityEntry = {
	id: string;
	action: string;
	target: string | null;
	detail: string | null;
	at: string;
};

export type Wallet = {
	address: string;
	publicKey: string;
	derivation: string;
	createdAt: string;
};

export type WorkspaceSnapshot = {
	profile: Profile;
	wallet: Wallet;
	inbox: InboxItem[];
	invoices: Invoice[];
	subscriptions: Subscription[];
	payouts: Payout[];
	agents: Agent[];
	apiKeys: ApiKey[];
	posts: Post[];
	activity: ActivityEntry[];
};

export function formatMoney(value: number) {
	return value.toLocaleString("en-US", {
		style: "currency",
		currency: "USD",
		maximumFractionDigits: 2,
	});
}

export function formatNumber(value: number) {
	return value.toLocaleString("en-US");
}

export function availableBalance(
	invoices: Array<{ status: string; amount: number }>,
	payouts: Array<{ status: string; amount: number }>,
) {
	const finished = invoices
		.filter((entry) => entry.status === "finished")
		.reduce((total, entry) => total + entry.amount, 0);
	const requested = payouts
		.filter((entry) => entry.status === "requested")
		.reduce((total, entry) => total + entry.amount, 0);
	return Math.max(0, Number((finished - requested).toFixed(2)));
}

let dayFormat: Intl.DateTimeFormat | null = null;
let timeFormat: Intl.DateTimeFormat | null = null;

export function formatDay(value: string | Date) {
	dayFormat ??= new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
	});
	return dayFormat.format(typeof value === "string" ? new Date(value) : value);
}

export function formatDayTime(value: string | Date) {
	timeFormat ??= new Intl.DateTimeFormat("en-US", {
		month: "short",
		day: "numeric",
		hour: "numeric",
		minute: "2-digit",
	});
	return timeFormat.format(typeof value === "string" ? new Date(value) : value);
}

export function formatRelative(value: string | Date | null) {
	if (!value) return "Never";
	const date = typeof value === "string" ? new Date(value) : value;
	const seconds = Math.round((Date.now() - date.getTime()) / 1000);
	if (seconds < 60) return "just now";
	const minutes = Math.round(seconds / 60);
	if (minutes < 60) return `${minutes}m ago`;
	const hours = Math.round(minutes / 60);
	if (hours < 24) return `${hours}h ago`;
	const days = Math.round(hours / 24);
	if (days < 30) return `${days}d ago`;
	return formatDay(date);
}

export function leaseFor(status: DeliveryStatus) {
	switch (status) {
		case "received":
			return "claimable";
		case "claimed":
			return "held";
		case "running":
			return "held";
		case "acked":
			return "settled";
		case "failed":
			return "retry available";
	}
}

export function shortKey(value: string, head = 14, tail = 4) {
	if (value.length <= head + tail) return value;
	return `${value.slice(0, head)}…${value.slice(-tail)}`;
}
