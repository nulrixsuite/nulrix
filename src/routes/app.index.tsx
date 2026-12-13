import { createFileRoute, Link } from "@tanstack/react-router";
import {
	AgentsIcon,
	ArrowRightIcon,
	InboxIcon,
	MeshIcon,
	WalletIcon,
} from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	buttonClass,
	Card,
	CodeBlock,
	cn,
	DeliveryBadge,
	Monogram,
	PageHeader,
	SectionHeader,
	Stat,
} from "../components/ui";
import {
	availableBalance,
	type DeliveryStatus,
	formatMoney,
	formatNumber,
} from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/")({
	component: Overview,
});

const stageMeta: Array<{
	status: DeliveryStatus;
	label: string;
	dot: string;
}> = [
	{ status: "received", label: "Received", dot: "bg-placeholder" },
	{ status: "claimed", label: "Claimed", dot: "bg-automation" },
	{ status: "running", label: "Running", dot: "bg-core" },
	{ status: "acked", label: "Acked", dot: "bg-secure" },
	{ status: "failed", label: "Failed", dot: "bg-danger" },
];

function Overview() {
	const { inbox, agents, invoices, payouts, profile } = useAppStore();
	const { open } = useRail();

	const queue = inbox.filter(
		(item) => item.status === "received" || item.status === "claimed",
	).length;
	const activeAgents = agents.filter(
		(agent) => agent.status === "active",
	).length;
	const pausedAgents = agents.length - activeAgents;
	const acked = inbox.filter((item) => item.status === "acked").length;
	const balance = availableBalance(invoices, payouts);

	const stats = [
		{
			label: "Inbox queue",
			value: formatNumber(queue),
			hint: "Received or waiting for a claim",
			to: "/app/inbox" as const,
		},
		{
			label: "Delivered",
			value: formatNumber(acked),
			hint: "Acked in this workspace",
			to: "/app/inbox" as const,
		},
		{
			label: "Wallet balance",
			value: formatMoney(balance),
			hint: "Available for payout",
			to: "/app/wallet" as const,
		},
		{
			label: "Active agents",
			value: formatNumber(activeAgents),
			hint: `${pausedAgents} paused · ${agents.length} total`,
			to: "/app/agents" as const,
		},
	];

	function openActivity(id: string) {
		open("dashboard-activity", 560, (controls) => (
			<ActivityPanel id={id} controls={controls} />
		));
	}

	return (
		<div>
			<PageHeader
				title="Control room"
				description="A live view of your identities, delivery queue, and payment rails."
				actions={
					<>
						<Link to="/app/agents" className={buttonClass("secondary", "sm")}>
							Manage agents
						</Link>
						<Link to="/app/inbox" className={buttonClass("primary", "sm")}>
							Open inbox
							<ArrowRightIcon size={14} />
						</Link>
					</>
				}
			/>

			<div className="grid gap-3 sm:grid-cols-2 @4xl:grid-cols-4">
				{stats.map((stat) => (
					<Link key={stat.label} to={stat.to} className="group">
						<Stat
							label={stat.label}
							value={stat.value}
							hint={stat.hint}
							className="h-full transition-colors group-hover:border-line-strong"
						/>
					</Link>
				))}
			</div>

			<div className="mt-5 grid gap-5 @4xl:grid-cols-3">
				<div className="min-w-0 space-y-5 @4xl:col-span-2">
					<Card className="p-5">
						<SectionHeader
							title="Delivery pipeline"
							action={
								<Link
									to="/app/inbox"
									className="text-xs font-medium hover:text-core"
								>
									Open inbox
								</Link>
							}
						/>
						<div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-5 sm:grid-cols-5">
							{stageMeta.map((stage) => {
								const count = inbox.filter(
									(item) => item.status === stage.status,
								).length;
								return (
									<div key={stage.status}>
										<div className="flex items-center gap-1.5 text-xs">
											<span
												className={cn("size-1.5 rounded-full", stage.dot)}
											/>
											{stage.label}
										</div>
										<p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums">
											{count}
										</p>
									</div>
								);
							})}
						</div>
						<p className="mt-5 border-t border-line pt-3 text-xs leading-relaxed">
							Expired leases return to the queue. Nothing double-runs.
						</p>
					</Card>

					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Recent activity"
								action={
									<Link
										to="/app/inbox"
										className="text-xs font-medium hover:text-core"
									>
										All intents
									</Link>
								}
							/>
						</div>
						<div>
							{inbox.slice(0, 5).map((item) => (
								<button
									key={item.id}
									type="button"
									onClick={() => openActivity(item.id)}
									className="flex w-full items-center gap-3 border-t border-line px-5 py-3 text-left hover:bg-raised"
								>
									<Monogram name={item.from} />
									<div className="min-w-0 flex-1">
										<p className="truncate text-sm font-medium">
											{item.subject}
										</p>
										<p className="truncate text-xs">{item.preview}</p>
									</div>
									<div className="hidden shrink-0 sm:block">
										<DeliveryBadge status={item.status} />
									</div>
									<span className="w-14 shrink-0 text-right text-xs">
										{item.receivedAt}
									</span>
								</button>
							))}
							{inbox.length === 0 && (
								<p className="border-t border-line px-5 py-8 text-center text-sm">
									No intents yet. Open the inbox to queue the first one.
								</p>
							)}
						</div>
					</Card>
				</div>

				<div className="space-y-5">
					<Card className="p-5">
						<SectionHeader title="Quick actions" />
						<div className="mt-3 -mx-2">
							{[
								{
									label: "Open inbox",
									to: "/app/inbox" as const,
									icon: InboxIcon,
								},
								{
									label: "Create an invoice",
									to: "/app/wallet" as const,
									icon: WalletIcon,
								},
								{
									label: "Post to mesh",
									to: "/app/mesh" as const,
									icon: MeshIcon,
								},
								{
									label: "Manage agents",
									to: "/app/agents" as const,
									icon: AgentsIcon,
								},
							].map((action) => {
								const Icon = action.icon;
								return (
									<Link
										key={action.label}
										to={action.to}
										className="flex items-center gap-2.5 rounded-md px-2 py-2 text-sm hover:bg-raised"
									>
										<Icon size={15} />
										<span className="flex-1">{action.label}</span>
										<ArrowRightIcon size={13} />
									</Link>
								);
							})}
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Relay health"
							description="Canonical events propagate through these relays."
						/>
						<div className="mt-4 space-y-2.5">
							{profile.relays.map((relay) => (
								<div
									key={relay.name}
									className="flex items-center justify-between gap-3"
								>
									<span className="flex min-w-0 items-center gap-2">
										<span
											className={cn(
												"size-1.5 shrink-0 rounded-full",
												relay.status === "healthy" ? "bg-secure" : "bg-social",
											)}
										/>
										<span className="truncate font-mono text-xs">
											{relay.name}
										</span>
									</span>
									<span className="tabular-nums text-xs">{relay.latency}</span>
								</div>
							))}
							{profile.relays.length === 0 && (
								<p className="text-xs leading-relaxed">
									No relays configured yet. Add one in settings to start
									publishing.
								</p>
							)}
						</div>
						<Link
							to="/app/settings"
							className="mt-4 inline-flex items-center gap-1 text-xs font-medium hover:text-core"
						>
							Manage relays
							<ArrowRightIcon size={12} />
						</Link>
					</Card>
				</div>
			</div>
		</div>
	);
}

function ActivityPanel({
	id,
	controls,
}: {
	id: string;
	controls: RailControls;
}) {
	const { inbox } = useAppStore();
	const item = inbox.find((entry) => entry.id === id);

	return (
		<RailPanel
			controls={controls}
			title={item?.subject ?? "Activity"}
			subtitle={item ? `${item.from} · ${item.receivedAt}` : undefined}
		>
			{item ? (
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
					</RailSection>
					<RailSection title="Route">
						<p className="text-xs">From</p>
						<p className="mt-1 font-mono text-xs break-all">{item.from}</p>
						<p className="mt-3 text-xs">To</p>
						<p className="mt-1 font-mono text-xs break-all">{item.to}</p>
					</RailSection>
					<RailSection title="Payload">
						<CodeBlock code={item.payload} />
					</RailSection>
				</div>
			) : (
				<p className="text-sm">This activity is no longer available.</p>
			)}
		</RailPanel>
	);
}
