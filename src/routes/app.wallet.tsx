import {
	feePercentLabel,
	PLAN_IDS,
	PLANS,
	splitRailAmount,
} from "@nulrix/core";
import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRightIcon, CloseIcon, PlusIcon } from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	type BadgeTone,
	Button,
	buttonClass,
	Card,
	CopyButton,
	cn,
	Field,
	Input,
	InvoiceBadge,
	Monogram,
	PageHeader,
	SectionHeader,
	Select,
	Stat,
	Textarea,
} from "../components/ui";
import {
	availableBalance,
	formatMoney,
	type Invoice,
	type InvoiceStatus,
	type RailStatus,
	type RailTransaction,
	shortKey,
} from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/wallet")({
	component: WalletPage,
});

function WalletPage() {
	const {
		invoices,
		subscriptions,
		payouts,
		railTransactions,
		wallet,
		plan,
		agents,
	} = useAppStore();
	const { open } = useRail();
	const [notice, setNotice] = useState<string | null>(null);

	const feeBps = plan.limits.transactionFeeBps;
	const feeLabel = feePercentLabel(feeBps);
	const recurring = subscriptions
		.filter((subscription) => subscription.status === "active")
		.reduce((total, subscription) => total + subscription.amount, 0);
	const balance = availableBalance(invoices, payouts, railTransactions);
	const waiting = invoices.filter((invoice) => invoice.status === "waiting");
	const activeRails = railTransactions.filter(
		(transaction) =>
			transaction.status === "pending" || transaction.status === "settled",
	).length;

	function openInvoice(id: string) {
		open("invoice-detail", 560, (controls) => (
			<InvoicePanel id={id} controls={controls} />
		));
	}

	function openRail(id: string) {
		open("rail-detail", 560, (controls) => (
			<RailTransactionPanel id={id} controls={controls} />
		));
	}

	function openNewRail() {
		open("rail-create", 560, (controls) => (
			<NewRailTransactionPanel
				controls={controls}
				balance={balance}
				walletAddress={wallet.address}
				agents={agents}
				feeBps={feeBps}
				onCreated={(transaction) =>
					setNotice(
						`Rail ${transaction.id} routed ${formatMoney(transaction.amount)} with a ${formatMoney(transaction.fee)} fee (${transaction.feePercent}).`,
					)
				}
			/>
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
				balance={balance}
				destination={wallet.address}
				onRequested={(amount) =>
					setNotice(
						`Payout of ${formatMoney(amount)} recorded. It will be reviewed before settlement.`,
					)
				}
			/>
		));
	}

	const stats = [
		{
			label: "Available balance",
			value: formatMoney(balance),
			hint: "Invoices + rail credits − holds",
		},
		{
			label: "Invoices",
			value: String(invoices.length),
			hint: `${waiting.length} waiting`,
		},
		{
			label: "Recurring revenue",
			value: `${formatMoney(recurring)}/mo`,
			hint: `${subscriptions.length} subscriptions`,
		},
		{
			label: "Agent rails",
			value: String(railTransactions.length),
			hint: `${activeRails} active · ${feeLabel} fee`,
		},
	];

	return (
		<div>
			<PageHeader
				title="Money that reconciles"
				description="Invoices, agent transaction rails, subscriptions, and payouts in one ledger. Every routed transaction carries your plan fee."
				actions={
					<>
						<Button size="sm" variant="secondary" onClick={openNewInvoice}>
							<PlusIcon size={15} />
							New invoice
						</Button>
						<Button size="sm" onClick={openNewRail}>
							<PlusIcon size={15} />
							Send on rails
						</Button>
					</>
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

			<Card className="mb-5 flex flex-wrap items-center justify-between gap-3 px-5 py-4">
				<div className="min-w-0">
					<p className="text-xs font-medium">Master wallet</p>
					<p className="mt-1 truncate font-mono text-xs">{wallet.address}</p>
					<p className="mt-1 text-[11px]">
						Derived deterministically from your Nostr identity · one wallet per
						identity
					</p>
				</div>
				<CopyButton value={wallet.address} label="Copy address" />
			</Card>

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
				<div className="min-w-0 space-y-6 @4xl:col-span-2">
					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Agent transaction rails"
								description={`${feeLabel} plan fee on every routed transaction · ${railTransactions.length} total`}
								action={
									<Button size="sm" variant="secondary" onClick={openNewRail}>
										<PlusIcon size={14} />
										Route
									</Button>
								}
							/>
						</div>
						<div>
							{railTransactions.slice(0, 6).map((transaction) => {
								const counterparty =
									transaction.direction === "outgoing"
										? transaction.destination
										: transaction.sourceAddress;
								return (
									<button
										key={transaction.id}
										type="button"
										onClick={() => openRail(transaction.id)}
										className="flex w-full items-center gap-3 border-t border-line px-4 py-3.5 text-left hover:bg-raised md:px-5"
									>
										<Monogram name={counterparty} />
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-semibold">
												{transaction.direction === "outgoing" ? "To" : "From"}{" "}
												{shortKey(counterparty, 16, 6)}
											</p>
											<p className="truncate text-xs">
												{transaction.memo ||
													transaction.reference ||
													(transaction.agentId
														? `Agent ${transaction.agentId}`
														: "Wallet transfer")}
											</p>
										</div>
										<div className="text-right">
											<p className="text-sm font-semibold tabular-nums">
												{transaction.direction === "outgoing" ? "−" : "+"}
												{formatMoney(transaction.amount)}
											</p>
											<p className="text-xs tabular-nums">
												{transaction.direction === "outgoing"
													? `fee ${formatMoney(transaction.fee)}`
													: `net ${formatMoney(transaction.net)}`}
											</p>
										</div>
										<div className="hidden shrink-0 sm:block">
											<RailStatusBadge status={transaction.status} />
										</div>
										<ChevronRightIcon size={14} className="shrink-0" />
									</button>
								);
							})}
							{railTransactions.length === 0 && (
								<p className="border-t border-line px-5 py-10 text-center text-sm">
									No routed transactions yet. Send agent payments through your
									master wallet to track fees and settlement.
								</p>
							)}
							{railTransactions.length > 6 && (
								<p className="border-t border-line px-5 py-3 text-center text-xs">
									Showing 6 of {railTransactions.length} · newer activity
									appears first
								</p>
							)}
						</div>
					</Card>

					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Invoices"
								description={`${invoices.length} total this period`}
								action={
									<Button
										size="sm"
										variant="secondary"
										onClick={openNewInvoice}
									>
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
							{invoices.length === 0 && (
								<p className="border-t border-line px-5 py-10 text-center text-sm">
									No invoices yet. Create one to start a payable ledger.
								</p>
							)}
						</div>
					</Card>
				</div>

				<div className="space-y-6">
					<Card className="p-5">
						<SectionHeader title="Payouts" />
						<p className="mt-4 text-xs">Available to withdraw</p>
						<p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
							{formatMoney(balance)}
						</p>
						<p className="mt-3 text-xs leading-relaxed">
							Payouts draw from finished invoices and settled inbound rails,
							minus requests and reserved outgoing transactions.
						</p>
						<Button
							size="sm"
							variant="secondary"
							className="mt-4 w-full"
							onClick={openPayout}
							disabled={balance <= 0}
						>
							Request payout
						</Button>
						{payouts.length > 0 && (
							<div className="mt-4 divide-y divide-line border-t border-line">
								{payouts.slice(0, 4).map((payout) => (
									<div
										key={payout.id}
										className="flex items-center justify-between gap-3 py-2.5 text-xs"
									>
										<div className="min-w-0">
											<p className="font-medium tabular-nums">
												{formatMoney(payout.amount)}
											</p>
											<p className="truncate font-mono text-[11px]">
												{payout.destination}
											</p>
										</div>
										<div className="shrink-0 text-right">
											<p className="capitalize">{payout.status}</p>
											<p>{payout.createdAt}</p>
										</div>
									</div>
								))}
							</div>
						)}
					</Card>

					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Subscriptions"
								action={<Badge>{subscriptions.length}</Badge>}
							/>
						</div>
						<div>
							{subscriptions.map((subscription) => (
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
							{subscriptions.length === 0 && (
								<p className="border-t border-line px-5 py-8 text-center text-sm">
									No subscriptions yet.
								</p>
							)}
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Rail fees"
							description="Take rate on agent transactions routed through your plan."
						/>
						<div className="mt-4 space-y-2">
							{PLAN_IDS.map((id) => {
								const item = PLANS[id];
								const current = item.id === plan.id;
								const bps = item.limits.transactionFeeBps;
								return (
									<div
										key={id}
										className={cn(
											"flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-xs",
											current
												? "border-core bg-raised"
												: "border-line bg-panel",
										)}
									>
										<span className="font-medium">
											{item.name}
											{current ? " · current" : ""}
										</span>
										<span className="font-semibold tabular-nums">
											{feePercentLabel(bps)} per transaction
										</span>
									</div>
								);
							})}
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
	const { invoices, setInvoiceStatus, createInvoicePaymentLink } =
		useAppStore();
	const [error, setError] = useState<string | null>(null);
	const [linkPending, setLinkPending] = useState(false);
	const invoice = invoices.find((entry) => entry.id === id);

	if (!invoice) {
		return (
			<RailPanel controls={controls} title="Invoice">
				<p className="text-sm">This invoice is no longer available.</p>
			</RailPanel>
		);
	}

	const invoiceId = invoice.id;
	const canTakeLink =
		invoice.status === "waiting" || invoice.status === "confirming";

	function move(next: InvoiceStatus) {
		setError(null);
		void setInvoiceStatus(invoiceId, next).catch((failure) => {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not update the invoice.",
			);
		});
	}

	async function createPaymentLink() {
		setError(null);
		setLinkPending(true);
		try {
			await createInvoicePaymentLink(invoiceId);
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not create a payment link.",
			);
		} finally {
			setLinkPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title={`Invoice ${invoice.id}`}
			subtitle={invoice.customer}
			footer={
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<CopyButton value={invoice.id} label="Copy id" />
						<div className="flex flex-wrap items-center justify-end gap-2">
							{invoice.paymentUrl ? (
								<>
									<CopyButton value={invoice.paymentUrl} label="Copy link" />
									<a
										href={invoice.paymentUrl}
										target="_blank"
										rel="noreferrer"
										className={buttonClass("secondary", "sm")}
									>
										Open link
									</a>
								</>
							) : (
								<Button
									size="sm"
									variant="secondary"
									onClick={createPaymentLink}
									disabled={linkPending || !canTakeLink}
								>
									{linkPending ? "Creating…" : "Payment link"}
								</Button>
							)}
							{invoice.status === "waiting" && (
								<Button size="sm" onClick={() => move("confirming")}>
									Confirm payment
								</Button>
							)}
							{invoice.status === "confirming" && (
								<Button size="sm" onClick={() => move("finished")}>
									Mark paid
								</Button>
							)}
						</div>
					</div>
					{error && (
						<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
							{error}
						</p>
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
							...(invoice.providerStatus
								? [
										{
											label: "Gateway status",
											value: (
												<span className="capitalize">
													{invoice.providerStatus.replaceAll("_", " ")}
												</span>
											),
										},
									]
								: []),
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

				<RailSection title="Amount">
					<RailMeta
						rows={[
							{
								label: "Invoice total",
								value: (
									<span className="tabular-nums">
										{formatMoney(invoice.amount)}
									</span>
								),
							},
							{
								label: "Net to balance",
								value: (
									<span className="tabular-nums">
										{formatMoney(invoice.amount)}
									</span>
								),
							},
						]}
					/>
					<p className="mt-3 text-xs leading-relaxed">
						Invoice settlement stays fee-free. Agent transaction rails carry
						your plan fee separately. Statuses advance from NOWPayments
						webhooks, or manually while reconciling: waiting → confirming →
						finished.
					</p>
				</RailSection>

				<RailSection title="Settlement">
					{invoice.paymentUrl ? (
						<>
							<RailMeta
								rows={[
									{ label: "Gateway", value: "NOWPayments" },
									{
										label: "Gateway status",
										value: (
											<span className="capitalize">
												{invoice.providerStatus ?? "waiting"}
											</span>
										),
									},
								]}
							/>
							<p className="mt-3 text-xs leading-relaxed">
								Share the hosted link with your customer. Signed IPNs update
								this invoice and count it toward your balance when finished.
							</p>
						</>
					) : (
						<p className="text-xs leading-relaxed">
							Create a hosted NOWPayments link to accept crypto. Until then the
							invoice is settled manually once you record that payment arrived.
						</p>
					)}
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
	const [amount, setAmount] = useState("");
	const [memo, setMemo] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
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
		setPending(true);
		try {
			const invoice = await addInvoice({ customer, amount: parsed, memo });
			onCreated(invoice);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not create invoice.",
			);
		} finally {
			setPending(false);
		}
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
						placeholder="0.00"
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
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Creating…" : "Create invoice"}
				</Button>
				<p className="text-xs leading-relaxed">
					Invoice creation applies no fee. The full amount counts toward your
					available balance once the invoice is finished.
				</p>
			</form>
		</RailPanel>
	);
}

const railTone: Record<RailStatus, BadgeTone> = {
	pending: "automation",
	settled: "secure",
	failed: "danger",
	refunded: "social",
};

function RailStatusBadge({ status }: { status: RailStatus }) {
	return <Badge tone={railTone[status]}>{status}</Badge>;
}

function RailTransactionPanel({
	id,
	controls,
}: {
	id: string;
	controls: RailControls;
}) {
	const { railTransactions, setRailTransactionStatus } = useAppStore();
	const [error, setError] = useState<string | null>(null);
	const [detail, setDetail] = useState("");
	const [pending, setPending] = useState(false);
	const transaction = railTransactions.find((entry) => entry.id === id);

	if (!transaction) {
		return (
			<RailPanel controls={controls} title="Rail transaction">
				<p className="text-sm">This rail transaction is no longer available.</p>
			</RailPanel>
		);
	}

	const transactionId = transaction.id;
	const canManage = transaction.direction === "outgoing";
	const canSettle = canManage && transaction.status === "pending";
	const canFail = canManage && transaction.status === "pending";
	const canRefund = canManage && transaction.status === "settled";

	async function move(next: RailStatus) {
		setError(null);
		setPending(true);
		try {
			await setRailTransactionStatus(
				transactionId,
				next,
				detail.trim() || undefined,
			);
			setDetail("");
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not update the rail transaction.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title={`Rail ${transaction.id}`}
			subtitle={`${transaction.direction} · ${transaction.status}`}
			footer={
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<CopyButton value={transaction.id} label="Copy id" />
						<div className="flex flex-wrap items-center justify-end gap-2">
							{canSettle && (
								<Button
									size="sm"
									onClick={() => void move("settled")}
									disabled={pending}
								>
									{pending ? "Updating…" : "Settle"}
								</Button>
							)}
							{canFail && (
								<Button
									size="sm"
									variant="secondary"
									onClick={() => void move("failed")}
									disabled={pending}
								>
									Mark failed
								</Button>
							)}
							{canRefund && (
								<Button
									size="sm"
									variant="danger"
									onClick={() => void move("refunded")}
									disabled={pending}
								>
									Refund
								</Button>
							)}
						</div>
					</div>
					{error && (
						<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
							{error}
						</p>
					)}
				</div>
			}
		>
			<div className="space-y-4">
				<RailSection title="Summary">
					<RailMeta
						rows={[
							{
								label: "Direction",
								value: (
									<span className="capitalize">{transaction.direction}</span>
								),
							},
							{
								label: "Status",
								value: <RailStatusBadge status={transaction.status} />,
							},
							{
								label: "Amount",
								value: (
									<span className="tabular-nums">
										{formatMoney(transaction.amount)}
									</span>
								),
							},
							{
								label: "Plan fee",
								value: (
									<span className="tabular-nums">
										{formatMoney(transaction.fee)} ({transaction.feePercent})
									</span>
								),
							},
							{
								label: "Net to recipient",
								value: (
									<span className="tabular-nums">
										{formatMoney(transaction.net)}
									</span>
								),
							},
							...(transaction.agentId
								? [{ label: "Agent", value: transaction.agentId }]
								: []),
							...(transaction.memo
								? [{ label: "Memo", value: transaction.memo }]
								: []),
							...(transaction.reference
								? [{ label: "Reference", value: transaction.reference }]
								: []),
							{ label: "Created", value: transaction.createdAt },
							...(transaction.settledAt
								? [{ label: "Settled", value: transaction.settledAt }]
								: []),
							...(transaction.detail
								? [{ label: "Detail", value: transaction.detail }]
								: []),
						]}
					/>
				</RailSection>

				<RailSection title="Route">
					<p className="text-xs">Source wallet</p>
					<p className="mt-1 font-mono text-xs break-all">
						{transaction.sourceAddress}
					</p>
					<p className="mt-3 text-xs">Destination</p>
					<p className="mt-1 font-mono text-xs break-all">
						{transaction.destination}
					</p>
				</RailSection>

				<RailSection
					title="Lifecycle"
					aside={<Badge>{transaction.feePercent} fee</Badge>}
				>
					<p className="text-xs leading-relaxed">
						Pending transactions can settle or fail. Settled transactions can be
						refunded. Only the sending workspace can advance a transaction.
					</p>
					{canManage && (canSettle || canFail || canRefund) && (
						<div className="mt-3">
							<Field label="Status note (optional)">
								<Input
									value={detail}
									onChange={(event) => setDetail(event.target.value)}
									placeholder="Recorded with this status update"
									maxLength={280}
								/>
							</Field>
						</div>
					)}
				</RailSection>
			</div>
		</RailPanel>
	);
}

function NewRailTransactionPanel({
	controls,
	balance,
	walletAddress,
	agents,
	feeBps,
	onCreated,
}: {
	controls: RailControls;
	balance: number;
	walletAddress: string;
	agents: Array<{ id: string; name: string; status: string }>;
	feeBps: number;
	onCreated: (transaction: RailTransaction) => void;
}) {
	const { addRailTransaction } = useAppStore();
	const [destination, setDestination] = useState("");
	const [amount, setAmount] = useState("");
	const [agentId, setAgentId] = useState("");
	const [memo, setMemo] = useState("");
	const [reference, setReference] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	const parsedAmount = Number(amount);
	const amountCents =
		Number.isFinite(parsedAmount) && parsedAmount > 0
			? Math.round(parsedAmount * 100)
			: null;
	const preview =
		amountCents !== null ? splitRailAmount(amountCents, feeBps) : null;

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const trimmedDestination = destination.trim();
		if (!trimmedDestination) {
			setError("Add a destination wallet or handle.");
			return;
		}
		if (trimmedDestination.toLowerCase() === walletAddress.toLowerCase()) {
			setError("Destination must be a different wallet.");
			return;
		}
		if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
			setError("Enter an amount greater than zero.");
			return;
		}
		if (parsedAmount > 1_000_000) {
			setError("That amount is above the per-request limit.");
			return;
		}
		if (parsedAmount > balance) {
			setError("That is more than your available balance.");
			return;
		}
		setPending(true);
		setError(null);
		try {
			const transaction = await addRailTransaction({
				destination: trimmedDestination,
				amount: parsedAmount,
				memo: memo.trim(),
				reference: reference.trim(),
				...(agentId ? { agentId } : {}),
			});
			onCreated(transaction);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not route the transaction.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="Send on rails"
			subtitle={`Available ${formatMoney(balance)} · ${feePercentLabel(feeBps)} plan fee`}
		>
			<form onSubmit={submit} className="space-y-4">
				<Field
					label="Destination"
					hint="A Nulrix wallet address settles internally; other addresses record an external route."
				>
					<Input
						value={destination}
						onChange={(event) => setDestination(event.target.value)}
						placeholder="nrx1…"
						className="font-mono text-xs"
					/>
				</Field>
				<Field label="Amount (USD)">
					<Input
						type="number"
						min="0.01"
						step="0.01"
						value={amount}
						onChange={(event) => setAmount(event.target.value)}
						placeholder="0.00"
					/>
				</Field>
				<Field label="Agent (optional)">
					<Select
						value={agentId}
						onChange={(event) => setAgentId(event.target.value)}
					>
						<option value="">No agent</option>
						{agents.map((agent) => (
							<option key={agent.id} value={agent.id}>
								{agent.name} · {agent.status}
							</option>
						))}
					</Select>
				</Field>
				<Field label="Memo (optional)">
					<Textarea
						value={memo}
						onChange={(event) => setMemo(event.target.value)}
						placeholder="Payment for research task"
						className="min-h-20"
						maxLength={280}
					/>
				</Field>
				<Field label="Reference (optional)">
					<Input
						value={reference}
						onChange={(event) => setReference(event.target.value)}
						placeholder="invoice-1042"
						maxLength={120}
					/>
				</Field>
				<div className="rounded-lg border border-line bg-surface p-3 text-xs">
					<div className="flex items-center justify-between gap-3">
						<span>Amount</span>
						<span className="font-semibold tabular-nums">
							{preview && amountCents !== null
								? formatMoney(amountCents / 100)
								: "—"}
						</span>
					</div>
					<div className="mt-1.5 flex items-center justify-between gap-3">
						<span>Plan fee ({feePercentLabel(feeBps)})</span>
						<span className="font-semibold tabular-nums">
							{preview ? formatMoney(preview.feeCents / 100) : "—"}
						</span>
					</div>
					<div className="mt-1.5 flex items-center justify-between gap-3">
						<span>Recipient receives</span>
						<span className="font-semibold tabular-nums">
							{preview ? formatMoney(preview.netCents / 100) : "—"}
						</span>
					</div>
				</div>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Routing…" : "Route transaction"}
				</Button>
				<p className="text-xs leading-relaxed">
					The fee is locked at creation time from your current plan. Pending
					transactions reserve the gross amount until they settle or fail.
				</p>
			</form>
		</RailPanel>
	);
}

function PayoutPanel({
	controls,
	balance,
	destination: initialDestination,
	onRequested,
}: {
	controls: RailControls;
	balance: number;
	destination: string;
	onRequested: (amount: number) => void;
}) {
	const { requestPayout } = useAppStore();
	const [amount, setAmount] = useState(balance.toFixed(2));
	const [destination, setDestination] = useState(initialDestination);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const parsed = Number(amount);
		if (!Number.isFinite(parsed) || parsed <= 0) {
			setError("Enter an amount greater than zero.");
			return;
		}
		if (parsed > balance) {
			setError("That is more than your available balance.");
			return;
		}
		if (!destination.trim()) {
			setError("Add a destination for the payout.");
			return;
		}
		setPending(true);
		try {
			await requestPayout(parsed, destination);
			onRequested(parsed);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not request payout.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="Request payout"
			subtitle={`Available ${formatMoney(balance)}`}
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
						placeholder="npub1…"
						className="font-mono text-xs"
					/>
				</Field>
				<div className="rounded-lg border border-line bg-surface p-3 text-xs">
					<div className="flex items-center justify-between">
						<span>Deducted from</span>
						<span className="font-semibold">invoice + rail balance</span>
					</div>
					<div className="mt-1.5 flex items-center justify-between">
						<span>Settlement</span>
						<span className="font-semibold">After review</span>
					</div>
				</div>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Recording…" : "Request payout"}
				</Button>
			</form>
		</RailPanel>
	);
}
