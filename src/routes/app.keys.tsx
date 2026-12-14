import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import {
	ArrowRightIcon,
	CheckIcon,
	ChevronRightIcon,
	KeyIcon,
	PlusIcon,
} from "../components/icons";
import type { RailControls } from "../components/rail";
import { RailMeta, RailPanel, RailSection, useRail } from "../components/rail";
import {
	Badge,
	Button,
	Card,
	CopyButton,
	cn,
	Field,
	FieldGroup,
	Input,
	KeyBadge,
	PageHeader,
	SectionHeader,
	Tag,
} from "../components/ui";
import { ALL_SCOPES, type ApiKey, type Scope } from "../lib/data";
import { useAppStore } from "../lib/store";

export const Route = createFileRoute("/app/keys")({
	component: KeysPage,
});

const SCOPE_NOTES: Record<Scope, string> = {
	"auth:*": "Create and revoke keys, read activity",
	"inbox:read": "Read intents, delivery state, and agents",
	"inbox:write": "Send intents and manage agents",
	"wallet:pay": "Create payment links",
	"wallet:manage": "Invoices, payouts, and subscriptions",
	"mesh:read": "Read posts and replies",
	"mesh:write": "Publish posts and replies",
};

function KeysPage() {
	const { apiKeys, revokeApiKey } = useAppStore();
	const { open } = useRail();

	const active = apiKeys.filter((key) => key.status === "active").length;
	const revoked = apiKeys.length - active;

	function openKey(id: string) {
		open("key-detail", 560, (controls) => (
			<KeyPanel id={id} controls={controls} onRevoked={revokeApiKey} />
		));
	}

	function openCreate() {
		open("key-create", 560, (controls) => (
			<CreateKeyPanel controls={controls} />
		));
	}

	return (
		<div>
			<PageHeader
				title="Machine access"
				description="Keys authenticate agents and workers against the API. Scope them tightly and rotate on your schedule."
				actions={
					<Button size="sm" onClick={openCreate}>
						<PlusIcon size={15} />
						Create key
					</Button>
				}
			/>

			<Card className="mb-5 p-4">
				<div className="flex items-start gap-3">
					<KeyIcon size={16} className="mt-0.5 shrink-0" />
					<div>
						<p className="text-sm font-medium">Keys are shown once</p>
						<p className="mt-0.5 text-xs leading-relaxed">
							Only a prefix is stored and displayed after creation. Revoking a
							key takes effect on the next request — no restart needed.
						</p>
					</div>
				</div>
			</Card>

			<div className="grid gap-6 @4xl:grid-cols-3">
				<div className="min-w-0 space-y-6 @4xl:col-span-2">
					<Card>
						<div className="px-5 py-4">
							<SectionHeader
								title="Keys"
								description={`${active} active · ${revoked} revoked`}
								action={
									<Button size="sm" variant="secondary" onClick={openCreate}>
										<PlusIcon size={14} />
										New
									</Button>
								}
							/>
						</div>
						<div>
							{apiKeys.map((key) => (
								<button
									key={key.id}
									type="button"
									onClick={() => openKey(key.id)}
									className="flex w-full items-center gap-3 border-t border-line px-4 py-4 text-left hover:bg-raised md:px-5"
								>
									<div className="min-w-0 flex-1">
										<div className="flex flex-wrap items-center gap-2">
											<p className="truncate text-sm font-medium">{key.name}</p>
											<KeyBadge status={key.status} />
										</div>
										<p className="mt-0.5 truncate font-mono text-xs">
											{key.preview}
										</p>
										<div className="mt-2 flex flex-wrap gap-1.5">
											{key.scopes.map((scope) => (
												<Tag key={scope}>{scope}</Tag>
											))}
										</div>
									</div>
									<div className="hidden shrink-0 text-right text-xs sm:block">
										<p>Created {key.createdAt}</p>
										<p className="mt-0.5">Used {key.lastUsed}</p>
									</div>
									<ChevronRightIcon size={14} className="shrink-0" />
								</button>
							))}
							{apiKeys.length === 0 && (
								<p className="border-t border-line px-5 py-10 text-center text-sm">
									No keys yet. Create one to authenticate an agent or worker.
								</p>
							)}
						</div>
					</Card>
				</div>

				<div className="space-y-6">
					<Card className="p-5">
						<SectionHeader title="Scopes in use" />
						<div className="mt-4 space-y-2.5">
							{ALL_SCOPES.map((scope) => {
								const count = apiKeys.filter(
									(key) =>
										key.status === "active" && key.scopes.includes(scope),
								).length;
								return (
									<div
										key={scope}
										className="flex items-center justify-between gap-3 text-xs"
									>
										<span className="font-mono">{scope}</span>
										<span className="tabular-nums">
											{count} {count === 1 ? "key" : "keys"}
										</span>
									</div>
								);
							})}
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader title="Scope guide" />
						<div className="mt-4 space-y-2.5">
							{ALL_SCOPES.map((scope) => (
								<div key={scope} className="text-xs">
									<p className="font-mono">{scope}</p>
									<p className="mt-0.5">{SCOPE_NOTES[scope]}</p>
								</div>
							))}
						</div>
						<Link
							to="/docs"
							className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold hover:text-core"
						>
							Read the API docs
							<ArrowRightIcon size={12} />
						</Link>
					</Card>
				</div>
			</div>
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

function KeyPanel({
	id,
	controls,
	onRevoked,
}: {
	id: string;
	controls: RailControls;
	onRevoked: (id: string) => Promise<unknown>;
}) {
	const { apiKeys } = useAppStore();
	const [confirming, setConfirming] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const key = apiKeys.find((entry) => entry.id === id);

	if (!key) {
		return (
			<RailPanel controls={controls} title="API key">
				<p className="text-sm">This key is no longer available.</p>
			</RailPanel>
		);
	}

	const revoked = key.status === "revoked";
	const keyId = key.id;

	async function revoke() {
		setError(null);
		try {
			await onRevoked(keyId);
			setConfirming(false);
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not revoke the key.",
			);
		}
	}

	return (
		<RailPanel
			controls={controls}
			title={key.name}
			subtitle={key.preview}
			footer={
				<div className="space-y-2">
					{revoked ? (
						<p className="text-xs leading-relaxed">
							This key is revoked. It can no longer authenticate.
						</p>
					) : confirming ? (
						<div className="flex items-center gap-2">
							<Button
								size="sm"
								variant="secondary"
								className="flex-1"
								onClick={() => setConfirming(false)}
							>
								Cancel
							</Button>
							<Button
								size="sm"
								variant="danger"
								className="flex-1"
								onClick={() => void revoke()}
							>
								Confirm revoke
							</Button>
						</div>
					) : (
						<div className="flex items-center justify-between gap-2">
							<CopyButton value={key.preview} label="Copy prefix" />
							<Button
								size="sm"
								variant="secondary"
								onClick={() => setConfirming(true)}
							>
								Revoke key
							</Button>
						</div>
					)}
					{error && (
						<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
							{error}
						</p>
					)}
				</div>
			}
		>
			<div className="space-y-4">
				<RailSection title="Key">
					<RailMeta
						rows={[
							{ label: "Status", value: <KeyBadge status={key.status} /> },
							{ label: "Created", value: key.createdAt },
							{ label: "Last used", value: key.lastUsed },
						]}
					/>
					<code className="mt-3 block rounded-md bg-surface px-3 py-2 font-mono text-xs">
						{key.preview}
					</code>
					<p className="mt-2 text-xs leading-relaxed">
						The full value was shown once at creation. It is hashed at rest and
						can't be recovered — rotate with a new key instead.
					</p>
				</RailSection>

				<RailSection title="Scopes" aside={<Badge>{key.scopes.length}</Badge>}>
					<div className="space-y-2">
						{key.scopes.map((scope) => (
							<div key={scope}>
								<p className="font-mono text-xs">{scope}</p>
								<p className="mt-0.5 text-xs">{SCOPE_NOTES[scope]}</p>
							</div>
						))}
					</div>
				</RailSection>

				<RailSection title="Usage">
					<RailMeta
						rows={[
							{ label: "Header", value: "Authorization: Bearer" },
							{ label: "Base path", value: "/api/v1" },
							{
								label: "Revocation",
								value: revoked ? "enforced" : "immediate",
							},
						]}
					/>
				</RailSection>
			</div>
		</RailPanel>
	);
}

function CreateKeyPanel({ controls }: { controls: RailControls }) {
	const { addApiKey } = useAppStore();
	const [name, setName] = useState("");
	const [scopes, setScopes] = useState<Scope[]>(["inbox:read"]);
	const [error, setError] = useState<string | null>(null);
	const [created, setCreated] = useState<{ key: ApiKey; raw: string } | null>(
		null,
	);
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
			setError("Name the key so you can tell it apart later.");
			return;
		}
		if (scopes.length === 0) {
			setError("Grant at least one scope.");
			return;
		}
		setPending(true);
		try {
			const result = await addApiKey({ name, scopes });
			setCreated(result);
		} catch (failure) {
			setError(
				failure instanceof Error
					? failure.message
					: "Could not create the key.",
			);
		} finally {
			setPending(false);
		}
	}

	if (created) {
		return (
			<RailPanel
				controls={controls}
				title="Key created"
				subtitle="Copy it now — it won't be shown again."
				footer={
					<Button size="sm" className="w-full" onClick={controls.close}>
						Done
					</Button>
				}
			>
				<div className="space-y-4">
					<RailSection title={created.key.name}>
						<code className="block rounded-md bg-surface px-3 py-2 font-mono text-xs break-all">
							{created.raw}
						</code>
						<div className="mt-3 flex items-center justify-between gap-3">
							<CopyButton value={created.raw} label="Copy full key" />
							<Badge tone="secure">active</Badge>
						</div>
						<p className="mt-3 text-xs leading-relaxed">
							Store it in your secret manager. Only the prefix{" "}
							<span className="font-mono">{created.key.preview}</span> is kept
							on our side.
						</p>
					</RailSection>
					<RailSection title="Scopes">
						<div className="flex flex-wrap gap-1.5">
							{created.key.scopes.map((scope) => (
								<Tag key={scope}>{scope}</Tag>
							))}
						</div>
					</RailSection>
				</div>
			</RailPanel>
		);
	}

	return (
		<RailPanel
			controls={controls}
			title="Create key"
			subtitle="Grant the narrowest scopes that still do the job."
		>
			<form onSubmit={submit} className="space-y-4">
				<Field label="Key name">
					<Input
						value={name}
						onChange={(event) => setName(event.target.value)}
						placeholder="Treasury worker"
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
					{pending ? "Creating…" : "Create key"}
				</Button>
			</form>
		</RailPanel>
	);
}
