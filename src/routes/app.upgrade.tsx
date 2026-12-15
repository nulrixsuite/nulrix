import {
	feePercentLabel,
	getPlan,
	PLAN_IDS,
	PLANS,
	planPriceLabel,
} from "@nulrix/core";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { CheckIcon, CloseIcon } from "../components/icons";
import { Badge, Button, Card, cn, PageHeader } from "../components/ui";
import { formatMoney } from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/upgrade")({
	component: UpgradePage,
});

function UpgradePage() {
	const {
		subscriptions,
		invoices,
		startSubscriptionCheckout,
		cancelSubscription,
	} = useAppStore();
	const [busy, setBusy] = useState<string | null>(null);
	const [notice, setNotice] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const active = subscriptions
		.filter((entry) => entry.status === "active")
		.sort((a, b) => getPlan(b.plan).priceCents - getPlan(a.plan).priceCents)[0];
	const current = getPlan(active?.plan);
	const pending = subscriptions
		.slice()
		.reverse()
		.find((entry) => entry.status === "pending");
	const pendingInvoice = pending
		? invoices.find((entry) => entry.id === pending.invoiceId)
		: undefined;

	async function checkout(plan: string) {
		setBusy(plan);
		setError(null);
		setNotice(null);
		try {
			const result = await startSubscriptionCheckout(plan);
			setNotice(
				result.invoice.paymentUrl
					? `Checkout ready for ${getPlan(plan).name}. Open the hosted invoice to pay ${formatMoney(result.invoice.amount)}.`
					: `${getPlan(plan).name} checkout created invoice ${result.invoice.id}. Add a payment link from Wallet to finish.`,
			);
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Checkout failed.");
		} finally {
			setBusy(null);
		}
	}

	async function cancel(id: string) {
		setBusy(id);
		setError(null);
		setNotice(null);
		try {
			await cancelSubscription(id);
			setNotice("Subscription canceled. Your plan returns to Free.");
		} catch (cause) {
			setError(cause instanceof Error ? cause.message : "Cancel failed.");
		} finally {
			setBusy(null);
		}
	}

	return (
		<div>
			<PageHeader
				title="Plans for individuals and teams"
				description="Upgrade for higher API rate limits, more registry apps, longer audit history, and team billing. Payments run through invoice checkout."
			/>

			{(notice || error) && (
				<div className="mb-5 flex items-center justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-2.5">
					<div className="flex items-center gap-2.5 text-sm">
						<span
							className={cn(
								"size-1.5 rounded-full",
								error ? "bg-danger" : "bg-secure",
							)}
						/>
						{error ?? notice}
					</div>
					<button
						type="button"
						onClick={() => {
							setNotice(null);
							setError(null);
						}}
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
							{current.name.slice(0, 1)}
						</span>
						<div>
							<div className="flex flex-wrap items-center gap-2">
								<p className="text-[15px] font-semibold">{current.name} plan</p>
								<Badge>Current</Badge>
								{active && <Badge tone="core">{active.status}</Badge>}
							</div>
							<p className="mt-1 max-w-xl text-sm leading-relaxed">
								{current.blurb}{" "}
								{current.limits.requestsPerMinute.toLocaleString()} API requests
								/ minute per key, {current.limits.apps} registry apps,{" "}
								{current.limits.auditRetentionDays}-day audit history, and a{" "}
								{feePercentLabel(current.limits.transactionFeeBps)} fee on
								routed agent transactions.
							</p>
						</div>
					</div>
					{active ? (
						<Button
							variant="secondary"
							disabled={busy !== null}
							onClick={() => cancel(active.id)}
						>
							{busy === active.id ? "Canceling…" : "Cancel subscription"}
						</Button>
					) : (
						<span className="text-xs">No paid subscription</span>
					)}
				</div>

				{pending && (
					<div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-raised px-4 py-3 text-sm">
						<div>
							<span className="font-semibold">
								{getPlan(pending.plan).name} checkout pending
							</span>
							{" · "}
							{formatMoney(pending.amount)} due on invoice{" "}
							<span className="font-mono text-xs">{pending.invoiceId}</span>
						</div>
						<div className="flex items-center gap-2">
							{pendingInvoice?.paymentUrl && (
								<a
									href={pendingInvoice.paymentUrl}
									target="_blank"
									rel="noreferrer"
									className="text-xs font-semibold text-core underline underline-offset-2"
								>
									Open checkout
								</a>
							)}
							<Link
								to="/app/wallet"
								className="text-xs underline underline-offset-2"
							>
								Wallet
							</Link>
							<Button
								variant="ghost"
								size="sm"
								disabled={busy !== null}
								onClick={() => cancel(pending.id)}
							>
								Cancel pending
							</Button>
						</div>
					</div>
				)}
			</Card>

			<div className="grid gap-4 @4xl:grid-cols-3">
				{PLAN_IDS.map((id) => {
					const plan = PLANS[id];
					const isCurrent = plan.id === current.id && !pending;
					return (
						<Card
							key={plan.id}
							className={cn(
								"flex flex-col p-6",
								plan.featured && "border-core",
							)}
						>
							<div className="flex items-center justify-between gap-2">
								<h2 className="text-[15px] font-semibold">{plan.name}</h2>
								<div className="flex items-center gap-1.5">
									{plan.featured && <Badge tone="core">Popular</Badge>}
									{plan.id === current.id && <Badge>Current</Badge>}
								</div>
							</div>
							<p className="mt-4 text-3xl font-semibold tracking-tight">
								{planPriceLabel(plan)}
								{plan.priceCents > 0 && (
									<span className="text-sm font-normal"> / month</span>
								)}
							</p>
							<p className="text-xs">{plan.audience}</p>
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
							{plan.priceCents === 0 ? (
								<Button variant="secondary" className="mt-6 w-full" disabled>
									{isCurrent ? "Current plan" : "Included"}
								</Button>
							) : (
								<Button
									variant={plan.featured ? "primary" : "secondary"}
									className="mt-6 w-full"
									disabled={busy !== null}
									onClick={() => checkout(plan.id)}
								>
									{busy === plan.id
										? "Starting checkout…"
										: isCurrent
											? "Renew plan"
											: `Choose ${plan.name}`}
								</Button>
							)}
						</Card>
					);
				})}
			</div>

			<div className="mt-6 grid gap-4 md:grid-cols-2">
				<Card className="p-5">
					<h2 className="text-[15px] font-semibold">How checkout works</h2>
					<p className="mt-3 text-sm leading-relaxed">
						Choosing a paid plan creates an invoice and a pending subscription.
						A hosted payment link is attached when NOWPayments is configured;
						once the invoice is marked finished, the subscription activates,
						competing subscriptions are canceled, and your plan limits apply
						immediately to API keys.
					</p>
				</Card>
				<Card className="p-5">
					<h2 className="text-[15px] font-semibold">Team billing and audit</h2>
					<p className="mt-3 text-sm leading-relaxed">
						Team includes up to {PLANS.team.limits.seats} seats,{" "}
						{PLANS.team.limits.apps} registry apps,{" "}
						{PLANS.team.limits.requestsPerMinute.toLocaleString()} API requests
						/ minute per key, {PLANS.team.limits.auditRetentionDays}-day audit
						history with CSV export, and a{" "}
						{feePercentLabel(PLANS.team.limits.transactionFeeBps)} fee on routed
						agent transactions.
					</p>
				</Card>
			</div>
		</div>
	);
}
