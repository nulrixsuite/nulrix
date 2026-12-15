import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronRightIcon, CloseIcon, PlusIcon } from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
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
	Stat,
	Textarea,
} from "../components/ui";
import {
	availableBalance,
	formatMoney,
	type Invoice,
	type InvoiceStatus,
} from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/wallet")({
	component: WalletPage,
});

function WalletPage() {
	const { invoices, subscriptions, payouts, wallet } = useAppStore();
	const { open } = useRail();
	const [notice, setNotice] = useState<string | null>(null);

	const recurring = subscriptions
		.filter((subscription) => subscription.status === "active")
		.reduce((total, subscription) => total + subscription.amount, 0);
	const balance = availableBalance(invoices, payouts);
	const waiting = invoices.filter((invoice) => invoice.status === "waiting");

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
			hint: "Finished invoices minus requests",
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
			label: "Payout requests",
			value: String(payouts.length),
			hint: "Awaiting settlement",
		},
	];

	return (
		<div>
			<PageHeader
				title="Money that reconciles"
				description="Invoices, subscriptions, and payouts in one ledger. Hosted NOWPayments links settle crypto payments automatically."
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
						{invoices.length === 0 && (
							<p className="border-t border-line px-5 py-10 text-center text-sm">
								No invoices yet. Create one to start a payable ledger.
							</p>
						)}
					</div>
				</Card>

				<div className="space-y-6">
					<Card className="p-5">
						<SectionHeader title="Payouts" />
						<p className="mt-4 text-xs">Available to withdraw</p>
						<p className="mt-1 text-2xl font-semibold tracking-tight tabular-nums">
							{formatMoney(balance)}
						</p>
						<p className="mt-3 text-xs leading-relaxed">
							Payouts deduct from settled invoice net and are recorded here
							before settlement.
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
						No fees are configured yet, so a finished invoice counts in full.
						Statuses advance from NOWPayments webhooks, or manually while
						reconciling: waiting → confirming → finished.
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
					No fees are applied. The full amount counts toward your available
					balance once the invoice is finished.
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
						<span className="font-semibold">settled invoice net</span>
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
