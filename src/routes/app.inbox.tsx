import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	ChevronRightIcon,
	CloseIcon,
	PlusIcon,
	SearchIcon,
} from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	Button,
	Card,
	CodeBlock,
	CopyButton,
	cn,
	DeliveryBadge,
	EmptyState,
	Field,
	Input,
	Monogram,
	PageHeader,
	Textarea,
} from "../components/ui";
import type { DeliveryStatus } from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/inbox")({
	component: InboxPage,
});

const FILTERS: Array<{ id: "all" | DeliveryStatus; label: string }> = [
	{ id: "all", label: "All" },
	{ id: "received", label: "Received" },
	{ id: "claimed", label: "Claimed" },
	{ id: "running", label: "Running" },
	{ id: "acked", label: "Acked" },
	{ id: "failed", label: "Failed" },
];

function InboxPage() {
	const { inbox } = useAppStore();
	const { open } = useRail();
	const [filter, setFilter] = useState<"all" | DeliveryStatus>("all");
	const [query, setQuery] = useState("");
	const [notice, setNotice] = useState<string | null>(null);

	const term = query.trim().toLowerCase();
	const visible = inbox.filter((item) => {
		const byStatus = filter === "all" || item.status === filter;
		const byQuery =
			term.length === 0 ||
			item.subject.toLowerCase().includes(term) ||
			item.from.toLowerCase().includes(term);
		return byStatus && byQuery;
	});

	function openItem(id: string) {
		open("inbox-detail", 560, (controls) => (
			<IntentPanel id={id} controls={controls} />
		));
	}

	function openComposer() {
		open("inbox-compose", 420, (controls) => (
			<ComposePanel
				controls={controls}
				onQueued={(subject, to) =>
					setNotice(`“${subject}” queued to ${to}. Delivery has started.`)
				}
			/>
		));
	}

	return (
		<div>
			<PageHeader
				title="Delivery queue"
				description="Task intents with leased execution. Claim work, acknowledge it, and never double-run."
				actions={
					<Button onClick={openComposer} size="sm">
						<PlusIcon size={15} />
						New intent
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

			<div className="mb-4 flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-panel p-0.5">
					{FILTERS.map((entry) => {
						const count =
							entry.id === "all"
								? inbox.length
								: inbox.filter((item) => item.status === entry.id).length;
						return (
							<button
								key={entry.id}
								type="button"
								onClick={() => setFilter(entry.id)}
								className={cn(
									"inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium",
									filter === entry.id ? "bg-surface" : "hover:bg-raised",
								)}
							>
								{entry.label}
								<span className="text-[11px] tabular-nums">{count}</span>
							</button>
						);
					})}
				</div>
				<div className="relative w-full sm:w-60">
					<SearchIcon
						size={14}
						className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2"
					/>
					<Input
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder="Filter by subject or sender"
						aria-label="Filter intents"
						className="h-8 pl-8 text-xs"
					/>
				</div>
			</div>

			{visible.length === 0 ? (
				<EmptyState
					title="No intents here"
					description="Nothing matches this filter right now. Queue an intent to see the lifecycle in action."
					action={
						<Button size="sm" onClick={openComposer}>
							<PlusIcon size={15} />
							New intent
						</Button>
					}
				/>
			) : (
				<Card>
					{visible.map((item) => (
						<button
							key={item.id}
							type="button"
							onClick={() => openItem(item.id)}
							className="flex w-full items-center gap-3 border-b border-line px-4 py-3.5 text-left last:border-0 hover:bg-raised md:px-5"
						>
							<Monogram name={item.from} />
							<div className="min-w-0 flex-1">
								<div className="flex items-center gap-2">
									<p className="truncate text-sm font-semibold">
										{item.subject}
									</p>
								</div>
								<p className="mt-0.5 truncate text-xs">
									{item.from} · {item.preview}
								</p>
							</div>
							<div className="hidden shrink-0 sm:block">
								<DeliveryBadge status={item.status} />
							</div>
							<span className="w-16 shrink-0 text-right text-xs">
								{item.receivedAt}
							</span>
							<ChevronRightIcon size={14} className="shrink-0" />
						</button>
					))}
				</Card>
			)}
		</div>
	);
}

const flow: DeliveryStatus[] = ["received", "claimed", "running", "acked"];

function IntentPanel({ id, controls }: { id: string; controls: RailControls }) {
	const { inbox, setInboxStatus } = useAppStore();
	const [error, setError] = useState<string | null>(null);
	const item = inbox.find((entry) => entry.id === id);

	if (!item) {
		return (
			<RailPanel controls={controls} title="Intent">
				<p className="text-sm">This intent is no longer available.</p>
			</RailPanel>
		);
	}

	const intentId = item.id;

	function move(next: DeliveryStatus) {
		setError(null);
		void setInboxStatus(intentId, next).catch((failure) => {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not update the intent.",
			);
		});
	}

	const actions: Array<{ label: string; next: DeliveryStatus }> = [];
	if (item.status === "received") {
		actions.push({ label: "Claim intent", next: "claimed" });
	} else if (item.status === "claimed") {
		actions.push({ label: "Start run", next: "running" });
	} else if (item.status === "running") {
		actions.push({ label: "Mark acked", next: "acked" });
	} else if (item.status === "failed") {
		actions.push({ label: "Retry intent", next: "received" });
	}

	return (
		<RailPanel
			controls={controls}
			title={item.subject}
			subtitle={`${item.from} · ${item.receivedAt}`}
			footer={
				actions.length > 0 ? (
					<div className="space-y-2">
						{actions.map((action) => (
							<Button
								key={action.next}
								size="sm"
								className="w-full"
								onClick={() => move(action.next)}
							>
								{action.label}
							</Button>
						))}
						{item.status !== "failed" && (
							<Button
								size="sm"
								variant="secondary"
								className="w-full"
								onClick={() => move("failed")}
							>
								Mark failed
							</Button>
						)}
						{error && (
							<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
								{error}
							</p>
						)}
					</div>
				) : undefined
			}
		>
			<div className="space-y-4">
				<RailSection title="Delivery">
					<RailMeta
						rows={[
							{
								label: "Status",
								value: <DeliveryBadge status={item.status} />,
							},
							{
								label: "Envelope",
								value: <code className="font-mono text-xs">{item.kind}</code>,
							},
							{ label: "Lease", value: item.lease },
							{ label: "Size", value: item.size },
						]}
					/>
					<div className="mt-4 flex flex-wrap gap-1.5">
						{flow.map((status) => (
							<span
								key={status}
								className={cn(
									"rounded-md px-2 py-0.5 text-[11px] font-medium",
									item.status === status ? "bg-core text-white" : "bg-raised",
								)}
							>
								{status}
							</span>
						))}
					</div>
				</RailSection>

				<RailSection title="Route">
					<p className="text-xs">From</p>
					<div className="mt-1 flex items-start justify-between gap-2">
						<p className="font-mono text-xs break-all">{item.from}</p>
					</div>
					<p className="mt-3 text-xs">To</p>
					<div className="mt-1 flex items-start justify-between gap-2">
						<p className="font-mono text-xs break-all">{item.to}</p>
						<CopyButton value={item.to} label="npub" />
					</div>
				</RailSection>

				<RailSection
					title="Lifecycle"
					aside={<Badge tone="automation">lease enforced</Badge>}
				>
					<ol className="mt-1 space-y-3 text-xs">
						{[
							[
								"received",
								"Queued and claimable. The payload is stored with the intent.",
							],
							[
								"claimed",
								"A runner holds the lease; another agent cannot claim it.",
							],
							[
								"running",
								"Execution in progress. A failure is recorded explicitly.",
							],
							[
								"acked",
								"Terminal completion. Acked intents cannot transition again.",
							],
						].map(([title, body], index) => (
							<li key={title} className="flex items-start gap-2.5">
								<span className="mt-px font-mono text-[11px]">
									{index + 1}.
								</span>
								<div>
									<p className="font-mono font-medium">{title}</p>
									<p className="mt-0.5 leading-relaxed">{body}</p>
								</div>
							</li>
						))}
					</ol>
				</RailSection>

				{item.attachment && (
					<RailSection title="Attachment">
						<div className="flex items-center justify-between gap-3">
							<div className="min-w-0">
								<p className="truncate text-sm font-semibold">
									{item.attachment.name}
								</p>
								<p className="mt-0.5 truncate font-mono text-[11px]">
									{item.attachment.hash} · {item.attachment.size}
								</p>
							</div>
							<Badge tone="secure">stored</Badge>
						</div>
					</RailSection>
				)}

				<RailSection title="Payload">
					<CodeBlock code={item.payload} />
				</RailSection>
			</div>
		</RailPanel>
	);
}

function ComposePanel({
	controls,
	onQueued,
}: {
	controls: RailControls;
	onQueued: (subject: string, to: string) => void;
}) {
	const { addInboxItem } = useAppStore();
	const [subject, setSubject] = useState("");
	const [to, setTo] = useState("");
	const [payload, setPayload] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!to.trim()) {
			setError("Add the recipient npub this intent is addressed to.");
			return;
		}
		setPending(true);
		try {
			const item = await addInboxItem({ subject, to, payload });
			onQueued(item.subject, item.to);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not queue the intent.",
			);
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="New intent"
			subtitle="Queue an intent into the delivery pipeline."
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Subject">
					<Input
						value={subject}
						onChange={(event) => setSubject(event.target.value)}
						placeholder="Weekly treasury reconciliation"
					/>
				</Field>
				<Field label="Recipient" hint="A handle or an npub address.">
					<Input
						value={to}
						onChange={(event) => setTo(event.target.value)}
						placeholder="npub1…"
						className="font-mono text-xs"
					/>
				</Field>
				<Field label="Payload" hint="Structured JSON is wrapped and delivered.">
					<Textarea
						value={payload}
						onChange={(event) => setPayload(event.target.value)}
						placeholder={'{\n  "intent": "console.echo"\n}'}
						className="min-h-36 font-mono text-xs"
					/>
				</Field>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Queueing…" : "Queue intent"}
				</Button>
				<p className="text-xs leading-relaxed">
					Intents stay queued with their payload until a runner claims and acks
					them.
				</p>
			</form>
		</RailPanel>
	);
}
