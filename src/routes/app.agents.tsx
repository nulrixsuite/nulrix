import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import {
	CheckIcon,
	CloseIcon,
	PlusIcon,
	SearchIcon,
} from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	AgentBadge,
	Badge,
	Button,
	Card,
	CopyButton,
	cn,
	EmptyState,
	Field,
	FieldGroup,
	Input,
	Monogram,
	PageHeader,
	Stat,
	Tag,
	Textarea,
} from "../components/ui";
import {
	type Agent,
	type AgentStatus,
	ALL_SCOPES,
	type Scope,
} from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/agents")({
	component: AgentsPage,
});

type AgentFilter = "all" | AgentStatus;

const FILTERS: Array<{ id: AgentFilter; label: string }> = [
	{ id: "all", label: "All" },
	{ id: "active", label: "Active" },
	{ id: "paused", label: "Paused" },
];

function AgentsPage() {
	const { agents, setAgentStatus } = useAppStore();
	const { open } = useRail();
	const [filter, setFilter] = useState<AgentFilter>("all");
	const [query, setQuery] = useState("");
	const [notice, setNotice] = useState<string | null>(null);

	const term = query.trim().toLowerCase();
	const visible = agents.filter((agent) => {
		const byStatus = filter === "all" || agent.status === filter;
		const byQuery =
			term.length === 0 ||
			agent.name.toLowerCase().includes(term) ||
			agent.description.toLowerCase().includes(term);
		return byStatus && byQuery;
	});

	const activeCount = agents.filter(
		(agent) => agent.status === "active",
	).length;
	const scopeCount = agents.reduce(
		(total, agent) => total + agent.scopes.length,
		0,
	);

	function openAgent(id: string) {
		open("agent-detail", 560, (controls) => (
			<AgentPanel id={id} controls={controls} />
		));
	}

	function toggleStatus(id: string, next: AgentStatus) {
		void setAgentStatus(id, next).catch(() =>
			setNotice("Could not update the agent."),
		);
	}

	function openRegister() {
		open("agent-create", 560, (controls) => (
			<NewAgentPanel
				controls={controls}
				onCreated={(agent) =>
					setNotice(
						`${agent.name} registered with ${agent.scopes.length} ${
							agent.scopes.length === 1 ? "scope" : "scopes"
						}.`,
					)
				}
			/>
		));
	}

	return (
		<div>
			<PageHeader
				title="Agent roster"
				description="Every agent gets its own identity, a revocable scope set, and a shared inbox lease."
				actions={
					<Button size="sm" onClick={openRegister}>
						<PlusIcon size={15} />
						Register agent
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

			<div className="grid gap-3 sm:grid-cols-3">
				<Stat
					label="Active agents"
					value={activeCount}
					hint="Claiming and acknowledging work"
				/>
				<Stat
					label="Paused"
					value={agents.length - activeCount}
					hint="Keep identity, stop delivery"
				/>
				<Stat
					label="Scopes granted"
					value={scopeCount}
					hint="Least privilege by default"
				/>
			</div>

			<div className="mt-5 flex flex-wrap items-center justify-between gap-3">
				<div className="flex flex-wrap items-center gap-1 rounded-lg border border-line bg-panel p-0.5">
					{FILTERS.map((entry) => {
						const count =
							entry.id === "all"
								? agents.length
								: agents.filter((agent) => agent.status === entry.id).length;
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
						placeholder="Search agents"
						aria-label="Search agents"
						className="h-8 pl-8 text-xs"
					/>
				</div>
			</div>

			{visible.length === 0 ? (
				<EmptyState
					title={agents.length === 0 ? "No agents yet" : "No agents match"}
					description={
						agents.length === 0
							? "Register an agent with its public key to give it an identity and a scope set."
							: "Nothing matches this filter. Register an agent or clear the search."
					}
					action={
						<Button size="sm" onClick={openRegister}>
							<PlusIcon size={15} />
							Register agent
						</Button>
					}
				/>
			) : (
				<div className="mt-4 grid gap-4 @lg:grid-cols-2 @5xl:grid-cols-3">
					{visible.map((agent) => (
						<Card key={agent.id} className="flex flex-col">
							<button
								type="button"
								onClick={() => openAgent(agent.id)}
								className="flex-1 p-5 text-left"
							>
								<div className="flex items-start justify-between gap-3">
									<div className="flex min-w-0 items-center gap-3">
										<Monogram name={agent.name} />
										<div className="min-w-0">
											<p className="text-sm font-medium">{agent.name}</p>
											<p className="truncate font-mono text-[11px]">
												{agent.npub}
											</p>
										</div>
									</div>
									<AgentBadge status={agent.status} />
								</div>
								<p className="mt-3 text-sm leading-relaxed">
									{agent.description}
								</p>
								<div className="mt-3 flex flex-wrap gap-1.5">
									{agent.scopes.map((scope) => (
										<Tag key={scope}>{scope}</Tag>
									))}
								</div>
							</button>
							<div className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-xs">
								<span>Last seen {agent.lastSeen}</span>
								<div className="flex items-center gap-1.5">
									<Button
										size="sm"
										variant="ghost"
										onClick={() =>
											toggleStatus(
												agent.id,
												agent.status === "active" ? "paused" : "active",
											)
										}
									>
										{agent.status === "active" ? "Pause" : "Resume"}
									</Button>
									<Button
										size="sm"
										variant="secondary"
										onClick={() => openAgent(agent.id)}
									>
										Open
									</Button>
								</div>
							</div>
						</Card>
					))}
				</div>
			)}
		</div>
	);
}

function ScopePicker({
	scopes,
	onToggle,
}: {
	scopes: Scope[];
	onToggle: (scope: Scope) => void;
}) {
	return (
		<div className="space-y-1.5">
			{ALL_SCOPES.map((scope) => {
				const included = scopes.includes(scope);
				return (
					<button
						key={scope}
						type="button"
						onClick={() => onToggle(scope)}
						className={cn(
							"flex w-full items-center justify-between gap-2 rounded-md px-2.5 py-2 text-left font-mono text-xs",
							included ? "bg-raised" : "hover:bg-raised",
						)}
					>
						<span>{scope}</span>
						<span
							className={cn(
								"grid size-4 shrink-0 place-items-center rounded-[4px] border",
								included
									? "border-core bg-core text-white"
									: "border-line-strong",
							)}
						>
							{included && <CheckIcon size={10} />}
						</span>
					</button>
				);
			})}
		</div>
	);
}

function AgentPanel({ id, controls }: { id: string; controls: RailControls }) {
	const { agents, setAgentStatus, setAgentScopes } = useAppStore();
	const [error, setError] = useState<string | null>(null);
	const agent = agents.find((entry) => entry.id === id);

	if (!agent) {
		return (
			<RailPanel controls={controls} title="Agent">
				<p className="text-sm">This agent is no longer available.</p>
			</RailPanel>
		);
	}

	const agentId = agent.id;
	const nextStatus: AgentStatus =
		agent.status === "active" ? "paused" : "active";

	function fail(failure: unknown, fallback: string) {
		setError(failure instanceof Error ? failure.message : fallback);
	}

	function toggleStatus() {
		setError(null);
		void setAgentStatus(agentId, nextStatus).catch((failure) =>
			fail(failure, "Could not update the agent."),
		);
	}

	function toggleScope(scope: Scope) {
		if (!agent) return;
		const next = agent.scopes.includes(scope)
			? agent.scopes.filter((entry) => entry !== scope)
			: [...agent.scopes, scope];
		setError(null);
		void setAgentScopes(agentId, next).catch((failure) =>
			fail(failure, "Could not update scopes."),
		);
	}

	return (
		<RailPanel
			controls={controls}
			title={agent.name}
			subtitle={`${agent.status} · last seen ${agent.lastSeen}`}
			footer={
				<div className="space-y-2">
					<div className="flex items-center justify-between gap-2">
						<CopyButton value={agent.npub} label="Copy npub" />
						<Button
							size="sm"
							variant={agent.status === "active" ? "secondary" : "primary"}
							onClick={toggleStatus}
						>
							{agent.status === "active" ? "Pause agent" : "Resume agent"}
						</Button>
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
				<RailSection title="Identity">
					<div className="flex items-center gap-3">
						<Monogram name={agent.name} />
						<div className="min-w-0">
							<p className="text-sm font-medium">{agent.name}</p>
							<p className="truncate font-mono text-[11px]">{agent.npub}</p>
						</div>
					</div>
					<RailMeta
						rows={[
							{ label: "Status", value: <AgentBadge status={agent.status} /> },
							{ label: "Last seen", value: agent.lastSeen },
							{ label: "Scopes", value: `${agent.scopes.length} granted` },
						]}
					/>
					<p className="mt-3 text-xs leading-relaxed">{agent.description}</p>
				</RailSection>

				<RailSection
					title="Scopes"
					aside={
						<Badge>
							{agent.scopes.length} of {ALL_SCOPES.length}
						</Badge>
					}
				>
					<ScopePicker scopes={agent.scopes} onToggle={toggleScope} />
					<p className="mt-3 text-xs leading-relaxed">
						Scopes apply immediately. Removing one revokes new calls without
						rotating the agent's identity.
					</p>
				</RailSection>

				<RailSection title="Delivery">
					<RailMeta
						rows={[
							{ label: "Inbox", value: "shared with workspace" },
							{ label: "Lease", value: "held until acked" },
							{ label: "Ack", value: "PATCH status via API" },
						]}
					/>
				</RailSection>
			</div>
		</RailPanel>
	);
}

function NewAgentPanel({
	controls,
	onCreated,
}: {
	controls: RailControls;
	onCreated: (agent: Agent) => void;
}) {
	const { addAgent } = useAppStore();
	const [name, setName] = useState("");
	const [npub, setNpub] = useState("");
	const [description, setDescription] = useState("");
	const [scopes, setScopes] = useState<Scope[]>(["inbox:read"]);
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	function toggleScope(scope: Scope) {
		setScopes((prev) =>
			prev.includes(scope)
				? prev.filter((entry) => entry !== scope)
				: [...prev, scope],
		);
	}

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!name.trim()) {
			setError("Give the agent a name so its identity is readable.");
			return;
		}
		if (!npub.trim().startsWith("npub1")) {
			setError("Add the agent's npub. The secret key stays with its runner.");
			return;
		}
		setPending(true);
		try {
			const agent = await addAgent({ name, description, scopes, npub });
			onCreated(agent);
			controls.close();
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not register agent.",
			);
		} finally {
			setPending(false);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title="Register agent"
			subtitle="Create a new identity with a revocable scope set."
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Agent name">
					<Input
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="Treasury Runner"
					/>
				</Field>
				<Field
					label="Agent npub"
					hint="The public key its runner signs acknowledgements with."
				>
					<Input
						value={npub}
						onChange={(event) => setNpub(event.target.value)}
						placeholder="npub1…"
						className="font-mono text-xs"
					/>
				</Field>
				<Field
					label="What it does"
					hint="Shown anywhere this identity appears."
				>
					<Textarea
						value={description}
						onChange={(event) => setDescription(event.target.value)}
						placeholder="Claims payout intents and acks delivery."
						className="min-h-20"
					/>
				</Field>
				<FieldGroup label="Scopes">
					<ScopePicker scopes={scopes} onToggle={toggleScope} />
				</FieldGroup>
				{error && (
					<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
						{error}
					</p>
				)}
				<Button type="submit" className="w-full" disabled={pending}>
					{pending ? "Registering…" : "Register agent"}
				</Button>
				<p className="text-xs leading-relaxed">
					Only the public key reaches Nulrix. The signing key stays with the
					runner you control.
				</p>
			</form>
		</RailPanel>
	);
}
