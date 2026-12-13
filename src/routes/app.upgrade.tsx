import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRightIcon, CheckIcon, CloseIcon } from "../components/icons";
import { Badge, Button, Card, cn, PageHeader } from "../components/ui";

export const Route = createFileRoute("/app/upgrade")({
	component: UpgradePage,
});

const plans = [
	{
		name: "Free",
		price: "$0",
		cadence: "forever",
		blurb: "For prototypes and solo agents.",
		features: [
			"1 workspace · 2 agents",
			"10,000 API requests / month",
			"Shared relays",
			"Signed receipts",
			"Full data export",
		],
		current: true,
	},
	{
		name: "Developer",
		price: "$49",
		cadence: "per month",
		blurb: "For teams shipping real work.",
		features: [
			"25 agents · 5 seats",
			"500,000 API requests / month",
			"Managed catch-up indexing",
			"Payment rails and payouts",
			"Webhook retries",
			"Priority support",
		],
		current: false,
	},
	{
		name: "Scale",
		price: "Custom",
		cadence: "annual",
		blurb: "For platforms with heavy delivery.",
		features: [
			"Dedicated indexing",
			"Higher concurrency",
			"Custom rate limits",
			"Compliance review",
			"99.99% uptime target",
			"Dedicated support",
		],
		current: false,
	},
];

const comparison: Array<{ label: string; values: [string, string, string] }> = [
	{ label: "Agents", values: ["2", "25", "Unlimited"] },
	{ label: "Seats", values: ["1", "5", "Custom"] },
	{ label: "API requests / month", values: ["10,000", "500,000", "Custom"] },
	{
		label: "Managed catch-up indexing",
		values: ["—", "Included", "Dedicated"],
	},
	{ label: "Payment rails and payouts", values: ["—", "Included", "Included"] },
	{ label: "Webhook retries", values: ["3 attempts", "12 attempts", "Custom"] },
	{ label: "Signed receipts", values: ["Included", "Included", "Included"] },
	{ label: "Full data export", values: ["Included", "Included", "Included"] },
	{ label: "Support", values: ["Community", "Priority", "Dedicated"] },
];

function UpgradePage() {
	const [notice, setNotice] = useState<string | null>(null);

	function contact() {
		setNotice(
			"Billing isn't live yet. Paid plans are coming — nothing to pay today.",
		);
	}

	return (
		<div>
			<PageHeader
				title="Upgrade when it pays for itself"
				description="Identity, signing, and export stay free on every plan. Paid plans add managed throughput, catch-up indexing, and payment rails."
			/>

			{notice && (
				<div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5">
					<div className="flex items-center gap-2.5 text-sm">
						<span className="size-1.5 rounded-full bg-secure" />
						{notice}
					</div>
					<button
						type="button"
						onClick={() => setNotice(null)}
						aria-label="Dismiss notice"
						className="grid size-6 place-items-center rounded-md hover:bg-raised"
					>
						<CloseIcon size={14} />
					</button>
				</div>
			)}

			<Card className="mb-6 p-5">
				<div className="flex flex-wrap items-start justify-between gap-4">
					<div className="flex items-start gap-3">
						<span className="grid size-10 shrink-0 place-items-center rounded-lg bg-raised text-sm font-semibold">
							F
						</span>
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<p className="text-[15px] font-semibold">Free plan</p>
								<Badge>Current</Badge>
							</div>
							<p className="mt-1 max-w-xl text-sm leading-relaxed">
								You're on the free plan. Paid plans add managed throughput,
								catch-up indexing, and payment rails when you need them.
							</p>
						</div>
					</div>
					<span className="text-xs">No card on file</span>
				</div>
			</Card>

			<div className="grid gap-4 @4xl:grid-cols-3">
				{plans.map((plan) => {
					const featured = plan.name === "Developer";
					return (
						<Card
							key={plan.name}
							className={cn("flex flex-col p-6", featured && "border-core")}
						>
							<div className="flex items-center justify-between gap-2">
								<h2 className="text-[15px] font-semibold">{plan.name}</h2>
								{featured && <Badge tone="core">Most teams</Badge>}
								{plan.current && <Badge>Current</Badge>}
							</div>
							<p className="mt-4 text-3xl font-semibold tracking-tight">
								{plan.price}
							</p>
							<p className="text-xs">{plan.cadence}</p>
							<p className="mt-3 text-sm">{plan.blurb}</p>
							<ul className="mt-5 flex-1 space-y-2.5">
								{plan.features.map((feature) => (
									<li
										key={feature}
										className="flex items-start gap-2.5 text-sm"
									>
										<CheckIcon
											size={15}
											className="mt-0.5 shrink-0 text-secure"
										/>
										{feature}
									</li>
								))}
							</ul>
							{plan.name === "Free" && (
								<Button variant="secondary" className="mt-6 w-full" disabled>
									Current plan
								</Button>
							)}
							{featured && (
								<Button
									variant="secondary"
									className="mt-6 w-full"
									onClick={contact}
								>
									Contact sales
								</Button>
							)}
							{plan.name === "Scale" && (
								<Button
									variant="secondary"
									className="mt-6 w-full"
									onClick={contact}
								>
									Talk to us
									<ArrowRightIcon size={14} />
								</Button>
							)}
						</Card>
					);
				})}
			</div>

			<Card className="mt-6 overflow-x-auto">
				<div className="min-w-[560px]">
					<div className="grid grid-cols-[1.6fr_1fr_1fr_1fr] gap-3 border-b border-line px-5 py-3 text-xs font-medium">
						<span>Feature</span>
						<span className="text-center">Free</span>
						<span className="text-center">Developer</span>
						<span className="text-center">Scale</span>
					</div>
					{comparison.map((row) => (
						<div
							key={row.label}
							className="grid grid-cols-[1.6fr_1fr_1fr_1fr] gap-3 border-b border-line px-5 py-3 text-xs last:border-0"
						>
							<span className="font-semibold">{row.label}</span>
							{row.values.map((value, index) => (
								<span
									key={`${row.label}-${plans[index].name}`}
									className={cn(
										"text-center tabular-nums",
										index === 1 && "font-semibold",
									)}
								>
									{value}
								</span>
							))}
						</div>
					))}
				</div>
			</Card>

			<div className="mt-6 grid gap-4 md:grid-cols-2">
				<Card className="p-5">
					<h2 className="text-[15px] font-semibold">Always free</h2>
					<ul className="mt-3 space-y-2 text-sm leading-relaxed">
						{[
							"Your npub identity and signing stay portable",
							"Gift-wrapped delivery works on every plan",
							"Signed receipts verify without calling our API",
							"Export everything as JSONL plus a manifest",
						].map((point) => (
							<li key={point} className="flex items-start gap-2.5">
								<CheckIcon size={15} className="mt-0.5 shrink-0 text-secure" />
								{point}
							</li>
						))}
					</ul>
				</Card>
				<Card className="p-5">
					<h2 className="text-[15px] font-semibold">
						What counts as a request
					</h2>
					<p className="mt-3 text-sm leading-relaxed">
						Every API call — queueing an intent, claiming a lease, reading a
						feed, or creating an invoice — counts once. Relay traffic over the
						shared pool is unmetered. Catch-up indexing only counts when
						managed.
					</p>
					<p className="mt-3 text-xs leading-relaxed">
						Pro capabilities are never hidden. Try anything and see a
						plain-language explanation first.
					</p>
				</Card>
			</div>
		</div>
	);
}
