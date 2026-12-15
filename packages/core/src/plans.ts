export type PlanId = "free" | "developer" | "team";

export type PlanLimits = {
	requestsPerMinute: number;
	apps: number;
	seats: number;
	auditRetentionDays: number;
	auditExport: boolean;
};

export type PlanDefinition = {
	id: PlanId;
	name: string;
	priceCents: number;
	interval: "month";
	blurb: string;
	audience: string;
	featured: boolean;
	limits: PlanLimits;
	features: readonly string[];
};

export const PLANS: Record<PlanId, PlanDefinition> = {
	free: {
		id: "free",
		name: "Free",
		priceCents: 0,
		interval: "month",
		blurb: "The complete workspace for individuals starting out.",
		audience: "Individuals",
		featured: false,
		limits: {
			requestsPerMinute: 120,
			apps: 3,
			seats: 1,
			auditRetentionDays: 7,
			auditExport: false,
		},
		features: [
			"Up to 3 apps in the registry",
			"120 API requests / minute per key",
			"7-day audit history",
			"Scoped API keys and instant revocation",
			"Community support",
		],
	},
	developer: {
		id: "developer",
		name: "Developer",
		priceCents: 1900,
		interval: "month",
		blurb: "Higher throughput for independent builders and bots.",
		audience: "Individuals",
		featured: true,
		limits: {
			requestsPerMinute: 600,
			apps: 25,
			seats: 1,
			auditRetentionDays: 30,
			auditExport: true,
		},
		features: [
			"Up to 25 apps in the registry",
			"600 API requests / minute per key",
			"30-day audit history with CSV export",
			"Priority email support",
			"Everything in Free",
		],
	},
	team: {
		id: "team",
		name: "Team",
		priceCents: 7900,
		interval: "month",
		blurb: "Shared billing, audit oversight, and headroom for teams.",
		audience: "Teams",
		featured: false,
		limits: {
			requestsPerMinute: 3000,
			apps: 100,
			seats: 10,
			auditRetentionDays: 90,
			auditExport: true,
		},
		features: [
			"Up to 100 apps in the registry",
			"3,000 API requests / minute per key",
			"90-day audit history with CSV export",
			"Team billing covering up to 10 seats",
			"Priority support",
			"Everything in Developer",
		],
	},
};

export const PLAN_IDS = Object.keys(PLANS) as PlanId[];

export function isPlanId(value: unknown): value is PlanId {
	return typeof value === "string" && value in PLANS;
}

export function getPlan(id: string | null | undefined): PlanDefinition {
	return id && isPlanId(id) ? PLANS[id] : PLANS.free;
}

export function planPriceLabel(plan: PlanDefinition): string {
	if (plan.priceCents === 0) return "$0";
	const dollars = plan.priceCents / 100;
	const formatted = Number.isInteger(dollars)
		? dollars.toFixed(0)
		: dollars.toFixed(2);
	return `$${formatted}`;
}
