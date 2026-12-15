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
		cadence: "available today",
		blurb: "The full workspace while billing is unfinished.",
		features: [
			"Unlimited intents and agents in preview",
			"Scoped API keys with instant revocation",
			"120 API requests / minute per key",
			"Email and passkey sign-in",
		],
		current: true,
	},
	{
		name: "Developer",
		price: "Planned",
		cadence: "billing is not live",
		blurb: "For teams that need metered throughput.",
		features: [
			"Planned · metered API throughput",
			"Planned · higher per-key rate limits",
			"Planned · priority support",
		],
		current: false,
	},
	{
		name: "Scale",
		price: "Custom",
		cadence: "planned",
		blurb: "For platforms with heavy delivery.",
		features: [
			"Planned · custom rate limits",
			"Planned · dedicated support",
			"Planned · compliance review",
		],
		current: false,
	},
];

const comparison: Array<{ label: string; values: [string, string, string] }> = [
	{ label: "Status", values: ["Available", "Planned", "Planned"] },
	{ label: "Intents", values: ["Unlimited preview", "Metered", "Custom"] },
	{ label: "API keys", values: ["Scoped", "Scoped", "Scoped"] },
	{
		label: "Rate limit per key",
		values: ["120 / min", "Higher", "Custom"],
	},
	{ label: "Passkeys", values: ["Included", "Included", "Included"] },
	{ label: "Support", values: ["Community", "Priority", "Dedicated"] },
	{ label: "Billing", values: ["Not live", "Not live", "Not live"] },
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
				description="The workspace is free while we finish billing. Paid plans will add metered throughput and priority support — nothing to pay today."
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
								You're on the free plan. Everything in the workspace is free
								while billing is unfinished. Paid plans only add metered
								throughput and support when they ship.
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
							"Google, GitHub, AgentID, and passkey sign-in",
							"Scoped API keys with instant revocation",
							"Lease lifecycle with conflict guards",
							"AGPL-3.0 source",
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
						Every authenticated API call against your key counts toward the
						current limit of 120 requests per minute. Dashboard actions are not
						counted against that limit.
					</p>
					<p className="mt-3 text-xs leading-relaxed">
						Paid plans are not available yet. Nothing here charges money.
					</p>
				</Card>
			</div>
		</div>
	);
}
