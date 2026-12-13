import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRightIcon, CloseIcon, PlusIcon } from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	Button,
	Card,
	CopyButton,
	cn,
	Field,
	Input,
	InvoiceBadge,
	Monogram,
	PageHeader,
	SectionHeader,
	Stat,
	Textarea,
} from "../components/ui";
import {
	formatMoney,
	type Invoice,
	type InvoiceStatus,
	invoiceBreakdown,
	NEXT_PAYOUT,
	PLATFORM_FEES,
	SELF,
	SUBSCRIPTIONS,
	WALLET_BALANCE,
} from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/wallet")({
	component: WalletPage,
});

const recurring = SUBSCRIPTIONS.filter(
	(subscription) => subscription.status === "active",
).reduce((total, subscription) => total + subscription.amount, 0);

function WalletPage() {
	const { invoices } = useAppStore();
	const { open } = useRail();
	const [notice, setNotice] = useState<string | null>(null);

	function openInvoice(id: string) {
		open("invoice-detail", 560, (controls) => (
			<InvoicePanel id={id} controls={controls} />
		));
	}

	function openNewInvoice() {
		open("invoice-create", 420, (controls) => (
			<NewInvoicePanel
				controls={controls}
				onCreated={(invoice) =>
					setNotice(
						`Invoice ${invoice.id} created for ${invoice.customer} · ${formatMoney(invoice.amount)}.`,
					)
				}
			/>
		));
	}

	function openPayout() {
		open("payout-request", 420, (controls) => (
			<PayoutPanel
				controls={controls}
				onRequested={(amount) =>
					setNotice(
						`Payout of ${formatMoney(amount)} requested. Funds arrive on ${NEXT_PAYOUT}.`,
					)
				}
			/>
		));
	}

	const stats = [
		{
			label: "Available balance",
			value: formatMoney(WALLET_BALANCE),
			hint: "Ready to withdraw",
		},
		{
			label: "Fees this month",
			value: formatMoney(PLATFORM_FEES),
			hint: "Recorded before payout",
		},
		{
			label: "Recurring revenue",
			value: `${formatMoney(recurring)}/mo`,
			hint: `${SUBSCRIPTIONS.length} subscriptions`,
		},
		{
			label: "Next payout",
			value: NEXT_PAYOUT,
			hint: "All settled invoices included",
		},
	];

	return (
		<div>
			<PageHeader
				title="Money that reconciles"
				description="Invoices, subscriptions, and payouts with every fee line recorded before money moves."
				actions={
					<Button size="sm" onClick={openNewInvoice}>
						<PlusIcon size={15} />
						New invoice
					</Button>
				}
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

			<div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-4">
				{stats.map((stat) => (
					<Stat
						key={stat.label}
						label={stat.label}
						value={stat.value}
						hint={stat.hint}
					/>
				))}
			</div>

			<div className="mt-6 grid gap-6 @4xl:grid-cols-3">
				<Card className="min-w-0 @4xl:col-span-2">
					<div className="px-5 py-4">
						<SectionHeader
							title="Invoices"
							description={`${invoices.length} total this period`}
							action={
								<Button size="sm" variant="secondary" onClick={openNewInvoice}>
									<PlusIcon size={14} />
									Create
								</Button>
							}
						/>
					</div>
					<div>
						{invoices.map((invoice) => (
							<button
								key={invoice.id}
								type="button"
								onClick={() => openInvoice(invoice.id)}
								className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left hover:bg-raised md:px-5"
							>
								<Monogram name={invoice.customer} />
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-semibold">
										{invoice.id} · {invoice.customer}
									</p>
									<p className="truncate text-xs">{invoice.memo}</p>
								</div>
								<div className="text-right">
									<p className="text-sm font-semibold tabular-nums">
										{formatMoney(invoice.amount)}
									</p>
									<p className="text-xs">{invoice.createdAt}</p>
								</div>
								<div className="hidden shrink-0 sm:block">
									<InvoiceBadge status={invoice.status} />
								</div>
								<ChevronRightIcon size={14} className="shrink-0" />
							</button>
						))}
					</div>
				</Card>

				<div className="space-y-6">
					<Card className="p-5">
						<SectionHeader
							title="Payouts"
							action={<Badge tone="secure">ready</Badge>}
						/>
						<p className="mt-4 text-xs">Next payout · {NEXT_PAYOUT}</p>
						<p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
							{formatMoney(WALLET_BALANCE)}
						</p>
						<p className="mt-3 text-xs leading-relaxed">
							Routed to your handle. A flat 0.80 USD network fee applies at
							settlement.
						</p>
						<Button
							size="sm"
							variant="secondary"
							className="mt-4 w-full"
							onClick={openPayout}
						>
							Request payout
						</Button>
					</Card>

					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Subscriptions"
								action={<Badge>{SUBSCRIPTIONS.length}</Badge>}
							/>
						</div>
						<div>
							{SUBSCRIPTIONS.map((subscription) => (
								<div
									key={subscription.id}
									className="border-t border-line px-5 py-3.5"
								>
									<div className="flex items-center justify-between gap-3">
										<p className="truncate text-sm font-semibold">
											{subscription.name}
										</p>
										<Badge
											tone={
												subscription.status === "active" ? "secure" : "social"
											}
										>
											{subscription.status.replaceAll("_", " ")}
										</Badge>
									</div>
									<div className="mt-1 flex items-center justify-between gap-3 text-xs">
										<span>
											{subscription.plan} · {subscription.interval}ly
										</span>
										<span className="tabular-nums">
											{formatMoney(subscription.amount)} ·{" "}
											{subscription.nextBilling}
										</span>
									</div>
								</div>
							))}
						</div>
					</Card>
				</div>
			</div>
		</div>
	);
}

const lifecycle: InvoiceStatus[] = ["waiting", "confirming", "finished"];

function InvoicePanel({
	id,
	controls,
}: {
	id: string;
	controls: RailControls;
}) {
	const { invoices, setInvoiceStatus } = useAppStore();
	const invoice = invoices.find((entry) => entry.id === id);

	if (!invoice) {
		return (
			<RailPanel controls={controls} title="Invoice">
				<p className="text-sm">This invoice is no longer available.</p>
			</RailPanel>
		);
	}

	const breakdown = invoiceBreakdown(invoice);
	const lines = [
		{ label: "Gross", value: formatMoney(breakdown.gross) },
		{ label: "Gateway fee (1%)", value: `−${formatMoney(breakdown.gateway)}` },
		{ label: "Network fee", value: `−${formatMoney(breakdown.network)}` },
		{
			label: "Platform fee (5%)",
			value: `−${formatMoney(breakdown.platform)}`,
		},
		{ label: "Net payout", value: formatMoney(breakdown.net) },
	];

	return (
		<RailPanel
			controls={controls}
			title={`Invoice ${invoice.id}`}
			subtitle={invoice.customer}
			footer={
				<div className="flex items-center justify-between gap-2">
					<CopyButton value={invoice.id} label="Copy id" />
					{invoice.status === "waiting" && (
						<Button
							size="sm"
							onClick={() => setInvoiceStatus(invoice.id, "confirming")}
						>
							Simulate payment
						</Button>
					)}
					{invoice.status === "confirming" && (
						<Button
							size="sm"
							onClick={() => setInvoiceStatus(invoice.id, "finished")}
						>
							Mark finished
						</Button>
					)}
				</div>
			}
		>
			<div className="space-y-4">
				<RailSection title="Summary">
					<RailMeta
						rows={[
							{ label: "Customer", value: invoice.customer },
							{
								label: "Amount",
								value: (
									<span className="tabular-nums">
										{formatMoney(invoice.amount)}
									</span>
								),
							},
							{
								label: "Status",
								value: <InvoiceBadge status={invoice.status} />,
							},
							{ label: "Method", value: invoice.method },
							{ label: "Created", value: invoice.createdAt },
							{ label: "Memo", value: invoice.memo },
						]}
					/>
				</RailSection>

				<RailSection title="Lifecycle" aside={<Badge>idempotent</Badge>}>
					<div className="grid grid-cols-3 gap-1.5">
						{lifecycle.map((status) => (
							<div
								key={status}
								className={cn(
									"rounded-md px-2 py-2 text-center text-xs font-medium",
									invoice.status === status
										? "bg-core text-white"
										: "bg-raised",
								)}
							>
								{status}
							</div>
						))}
					</div>
					{!lifecycle.includes(invoice.status) && (
						<p className="mt-2 text-xs">
							Terminal state: <InvoiceBadge status={invoice.status} />
						</p>
					)}
				</RailSection>

				<RailSection title="Ledger">
					<div className="space-y-2.5">
						{lines.map((line, index) => (
							<div
								key={line.label}
								className={cn(
									"flex items-center justify-between gap-3 text-sm",
									index === lines.length - 1 &&
										"border-t border-line pt-2.5 font-semibold",
								)}
							>
								<span>{line.label}</span>
								<span className="tabular-nums">{line.value}</span>
							</div>
						))}
					</div>
					<p className="mt-3 text-xs leading-relaxed">
						Payment IDs and statuses are stored once. Replayed webhooks are
						ignored.
					</p>
				</RailSection>

				<RailSection title="Receipt">
					<p className="text-xs leading-relaxed">
						Settled invoices emit a signed receipt. Any compatible client can
						verify it without calling our API.
					</p>
				</RailSection>
			</div>
		</RailPanel>
	);
}

function NewInvoicePanel({
	controls,
	onCreated,
}: {
	controls: RailControls;
	onCreated: (invoice: Invoice) => void;
}) {
	const { addInvoice } = useAppStore();
	const [customer, setCustomer] = useState("");
	const [amount, setAmount] = useState("240");
	const [memo, setMemo] = useState("");
	const [error, setError] = useState<string | null>(null);

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = Number(amount);
		if (!customer.trim()) {
			setError("Add a customer handle so the invoice can be delivered.");
			return;
		}
		if (!Number.isFinite(parsed) || parsed <= 0) {
			setError("Enter an amount greater than zero.");
			return;
		}
		const invoice = addInvoice({ customer, amount: parsed, memo });
		onCreated(invoice);
		controls.close();
	}

	return (
		<RailPanel
			controls={controls}
			title="New invoice"
			subtitle="Create a payable invoice with a full ledger."
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Customer handle">
					<Input
						value={customer}
						onChange={(event) => setCustomer(event.target.value)}
						placeholder="northwind.studio"
					/>
				</Field>
				<Field label="Amount (USD)">
					<Input
						type="number"
						min="1"
						step="0.01"
						value={amount}
						onChange={(event) => setAmount(event.target.value)}
					/>
				</Field>
				<Field label="Memo">
					<Textarea
						value={memo}
						onChange={(event) => setMemo(event.target.value)}
						placeholder="Partner brief — December"
						className="min-h-20"
					/>
				</Field>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full">
					Create invoice
				</Button>
				<p className="text-xs leading-relaxed">
					Gateway, network, platform, and net payout lines are computed at
					creation.
				</p>
			</form>
		</RailPanel>
	);
}

function PayoutPanel({
	controls,
	onRequested,
}: {
	controls: RailControls;
	onRequested: (amount: number) => void;
}) {
	const [amount, setAmount] = useState(WALLET_BALANCE.toFixed(2));
	const [destination, setDestination] = useState(SELF.npub);
	const [error, setError] = useState<string | null>(null);

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = Number(amount);
		if (!Number.isFinite(parsed) || parsed <= 0) {
			setError("Enter an amount greater than zero.");
			return;
		}
		if (parsed > WALLET_BALANCE) {
			setError("That is more than your available balance.");
			return;
		}
		onRequested(parsed);
		controls.close();
	}

	return (
		<RailPanel
			controls={controls}
			title="Request payout"
			subtitle={`Available ${formatMoney(WALLET_BALANCE)}`}
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Amount (USD)">
					<Input
						type="number"
						min="1"
						step="0.01"
						value={amount}
						onChange={(event) => setAmount(event.target.value)}
					/>
				</Field>
				<Field label="Destination" hint="Funds route to this handle.">
					<Input
						value={destination}
						onChange={(event) => setDestination(event.target.value)}
						className="font-mono text-xs"
					/>
				</Field>
				<div className="rounded-lg border border-line bg-surface p-3 text-xs">
					<div className="flex items-center justify-between">
						<span>Network fee</span>
						<span className="tabular-nums">$0.80</span>
					</div>
					<div className="mt-1.5 flex items-center justify-between">
						<span>Arrives</span>
						<span className="font-semibold">{NEXT_PAYOUT}</span>
					</div>
				</div>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full">
					Request payout
				</Button>
			</form>
		</RailPanel>
	);
}
