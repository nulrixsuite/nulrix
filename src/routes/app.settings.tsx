import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useState } from "react";
import { CheckIcon, KeyIcon, PlusIcon, ShieldIcon } from "../components/icons";
import {
	OAUTH_PROVIDERS,
	type OAuthProviderId,
} from "../components/oauth-buttons";
import {
	Badge,
	Button,
	Card,
	CopyButton,
	cn,
	Field,
	Input,
	Label,
	PageHeader,
	SectionHeader,
	Textarea,
	Toggle,
} from "../components/ui";
import { authClient } from "../lib/auth-client";
import { useAppStore } from "../lib/store";
import type { ThemePref } from "../lib/theme";
import { useTheme } from "../lib/use-theme";
import { deleteAccountFn, signOutEverywhereFn } from "../server/workspace";

export const Route = createFileRoute("/app/settings")({
	component: SettingsPage,
});

const THEME_OPTIONS: Array<{ id: ThemePref; label: string }> = [
	{ id: "dark", label: "Dark" },
	{ id: "light", label: "Light" },
	{ id: "system", label: "System" },
];

const ACTIVITY_LABELS: Record<string, string> = {
	"invoice.created": "Invoice created",
	"invoice.payment_link": "Payment link created",
	"invoice.status": "Invoice status changed",
	"invoice.provider_status": "Payment provider update",
	"payout.requested": "Payout requested",
	"agent.created": "Agent added",
	"agent.status": "Agent status changed",
	"agent.scopes": "Agent scopes changed",
	"api_key.created": "API key created",
	"api_key.revoked": "API key revoked",
	"settings.updated": "Settings updated",
	"sessions.revoked": "Sessions revoked",
};

function activityLabel(action: string) {
	return ACTIVITY_LABELS[action] ?? action.replace(/[._]/g, " ");
}

function SettingsPage() {
	const navigate = useNavigate();
	const {
		profile,
		activity,
		saveProfile,
		saveSettings,
		addRelay,
		removeRelay,
	} = useAppStore();
	const { pref, resolved, setTheme } = useTheme();
	const [displayName, setDisplayName] = useState(profile.name);
	const [npub, setNpub] = useState(profile.npub ?? "");
	const [bio, setBio] = useState(profile.bio);
	const [saved, setSaved] = useState(false);
	const [saving, setSaving] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [deleting, setDeleting] = useState(false);
	const [prefs, setPrefs] = useState(profile.prefs);
	const [security, setSecurity] = useState(profile.security);
	const [newRelay, setNewRelay] = useState("");

	const relays = profile.relays;

	async function saveProfileHandler(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaving(true);
		try {
			await saveProfile({ name: displayName, npub, bio });
			setSaved(true);
			window.setTimeout(() => setSaved(false), 2400);
		} catch (failure) {
			setNotice(
				failure instanceof Error ? failure.message : "Could not save profile.",
			);
		} finally {
			setSaving(false);
		}
	}

	function applyPrefs(next: typeof prefs) {
		setPrefs(next);
		void saveSettings(next, security).catch(() =>
			setNotice("Could not save delivery defaults."),
		);
	}

	function applySecurity(next: typeof security) {
		setSecurity(next);
		void saveSettings(prefs, next).catch(() =>
			setNotice("Could not save security settings."),
		);
	}

	async function addRelayHandler(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const name = newRelay.trim().replace(/^wss?:\/\//, "");
		if (!name) return;
		setNewRelay("");
		try {
			await addRelay(name);
			setNotice(`${name} added to the relay set.`);
		} catch {
			setNotice("Could not add that relay.");
		}
	}

	async function removeRelayHandler(name: string) {
		try {
			await removeRelay(name);
		} catch {
			setNotice("Could not remove that relay.");
		}
	}

	async function signOutEverywhere() {
		try {
			await signOutEverywhereFn();
			navigate({ to: "/signin" });
		} catch {
			setNotice("Could not end your sessions.");
		}
	}

	async function deleteAccount() {
		setDeleting(true);
		try {
			await deleteAccountFn();
			navigate({ to: "/signin" });
		} catch {
			setNotice("Could not delete the account.");
			setDeleting(false);
		}
	}

	return (
		<div>
			<PageHeader
				title="Workspace settings"
				description="Profile, delivery defaults, relays, and appearance for this workspace."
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
						className="text-xs font-medium hover:text-core"
					>
						Dismiss
					</button>
				</div>
			)}

			<div className="grid gap-6 @4xl:grid-cols-3">
				<div className="min-w-0 space-y-6 @4xl:col-span-2">
					<Card>
						<div className="border-b border-line px-5 py-4">
							<SectionHeader
								title="Profile"
								description="How you appear in the mesh and on invoices."
							/>
						</div>
						<form onSubmit={saveProfileHandler} className="space-y-4 p-5">
							<Field label="Display name">
								<Input
									value={displayName}
									onChange={(event) => setDisplayName(event.target.value)}
								/>
							</Field>
							<div>
								<Label>Public handle</Label>
								<Input
									value={npub}
									onChange={(event) => setNpub(event.target.value)}
									placeholder="npub1…"
									className="font-mono text-xs"
								/>
								<div className="mt-2 flex items-center justify-between gap-3">
									<p className="text-xs">
										{npub
											? "Your npub is the same across inbox, wallet, and mesh."
											: "Attach the npub you sign with. Secret keys never leave your device."}
									</p>
									{npub && <CopyButton value={npub} label="Copy npub" />}
								</div>
							</div>
							<Field label="Bio" hint="Shown on your public profile card.">
								<Textarea
									value={bio}
									onChange={(event) => setBio(event.target.value)}
									placeholder="What you work on and how agents should reach you."
									className="min-h-20"
								/>
							</Field>
							<div className="flex items-center justify-end gap-3">
								{saved && (
									<span className="inline-flex items-center gap-1.5 text-xs font-medium">
										<CheckIcon size={13} />
										Saved
									</span>
								)}
								<Button type="submit" size="sm" disabled={saving}>
									{saving ? "Saving…" : "Save profile"}
								</Button>
							</div>
						</form>
					</Card>

					<Card>
						<div className="border-b border-line px-5 py-4">
							<SectionHeader
								title="Delivery defaults"
								description="Applied to new intents unless overridden."
							/>
						</div>
						<div className="divide-y divide-line px-5">
							<div className="py-4">
								<Toggle
									checked={prefs.autoClaim}
									onChange={(next) => applyPrefs({ ...prefs, autoClaim: next })}
									label="Auto-claim new intents"
									description="Your agents claim the next eligible intent immediately."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.requireAck}
									onChange={(next) =>
										applyPrefs({ ...prefs, requireAck: next })
									}
									label="Require ack before settlement"
									description="Payouts wait for a signed acknowledgement from the runner."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.powToll}
									onChange={(next) => applyPrefs({ ...prefs, powToll: next })}
									label="Proof-of-work toll for unknown senders"
									description="Approved senders use a revocable pass instead."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.digest}
									onChange={(next) => applyPrefs({ ...prefs, digest: next })}
									label="Weekly mesh digest"
									description="A summary of threads and activity, delivered to your inbox."
								/>
							</div>
						</div>
					</Card>

					<Card>
						<div className="border-b border-line px-5 py-4">
							<SectionHeader
								title="Relays"
								description="Addresses saved with this workspace."
								action={<Badge>{relays.length}</Badge>}
							/>
						</div>
						<div>
							{relays.map((relay) => (
								<div
									key={relay.name}
									className="flex items-center gap-3 border-b border-line px-5 py-3"
								>
									<span className="min-w-0 flex-1 truncate font-mono text-xs">
										{relay.name}
									</span>
									<button
										type="button"
										onClick={() => void removeRelayHandler(relay.name)}
										className="shrink-0 text-xs font-medium hover:text-danger"
									>
										Remove
									</button>
								</div>
							))}
							{relays.length === 0 && (
								<p className="border-b border-line px-5 py-6 text-sm">
									No relays configured yet.
								</p>
							)}
						</div>
						<form
							onSubmit={addRelayHandler}
							className="flex items-center gap-2 p-5"
						>
							<Input
								value={newRelay}
								onChange={(event) => setNewRelay(event.target.value)}
								placeholder="wss://relay.example.com"
								aria-label="Relay URL"
								className="font-mono text-xs"
							/>
							<Button type="submit" size="sm" variant="secondary">
								<PlusIcon size={14} />
								Add
							</Button>
						</form>
					</Card>

					<Card>
						<div className="border-b border-line px-5 py-4">
							<SectionHeader
								title="Recent activity"
								description="Security-relevant actions recorded for this workspace."
								action={<Badge>{activity.length}</Badge>}
							/>
						</div>
						<div>
							{activity.map((entry) => {
								return (
									<div
										key={entry.id}
										className="flex items-center gap-3 border-b border-line px-5 py-3 last:border-b-0"
									>
										<span className="size-1.5 shrink-0 rounded-full bg-secure" />
										<div className="min-w-0 flex-1">
											<p className="truncate text-sm font-medium">
												{activityLabel(entry.action)}
												{entry.detail && (
													<span className="font-normal"> · {entry.detail}</span>
												)}
											</p>
											<p className="truncate font-mono text-[11px]">
												{entry.target ?? "workspace"}
											</p>
										</div>
										<span className="shrink-0 text-xs">{entry.at}</span>
									</div>
								);
							})}
							{activity.length === 0 && (
								<p className="px-5 py-6 text-sm">
									No activity recorded yet. Invoice, agent, key, and payout
									actions will appear here.
								</p>
							)}
						</div>
					</Card>
				</div>

				<div className="space-y-6">
					<Card className="p-5">
						<SectionHeader
							title="Appearance"
							description="Following your system setting by default."
						/>
						<div className="mt-4 grid grid-cols-3 gap-2">
							{THEME_OPTIONS.map((option) => (
								<button
									key={option.id}
									type="button"
									onClick={() => setTheme(option.id)}
									className={cn(
										"rounded-lg border p-2 text-left",
										pref === option.id
											? "border-core"
											: "border-line hover:border-line-strong",
									)}
								>
									<span
										className={cn(
											"mb-2 block h-9 rounded-md border border-line",
											option.id === "dark" && "bg-[#161412]",
											option.id === "light" && "bg-[#f4f1ec]",
											option.id === "system" && "overflow-hidden",
										)}
									>
										{option.id === "system" && (
											<span className="flex h-full">
												<span className="flex-1 bg-[#161412]" />
												<span className="flex-1 bg-[#f4f1ec]" />
											</span>
										)}
									</span>
									<span className="flex items-center justify-between gap-1 text-xs font-medium">
										{option.label}
										{pref === option.id && <CheckIcon size={12} />}
									</span>
								</button>
							))}
						</div>
						<p className="mt-3 text-xs">Showing {resolved} right now.</p>
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Passkeys"
							description="Sign in and confirm payouts with this device."
							action={<ShieldIcon size={15} />}
						/>
						<PasskeyManager />
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Sessions"
							description="Devices signed in to this account."
							action={<ShieldIcon size={15} />}
						/>
						<SessionManager />
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Sign-in methods"
							description="Every way this account can sign in."
						/>
						<ConnectedAccounts />
					</Card>

					<Card className="p-5">
						<SectionHeader title="Security" />
						<div className="mt-4 space-y-4">
							<Toggle
								checked={security.passkeyPayout}
								onChange={(next) =>
									applySecurity({ ...security, passkeyPayout: next })
								}
								label="Passkey for payouts"
								description="Require a passkey check before money moves."
							/>
							<Toggle
								checked={security.hideNsec}
								onChange={(next) =>
									applySecurity({ ...security, hideNsec: next })
								}
								label="Keep signing keys local"
								description="Your secret key never reaches a server or a prompt."
							/>
						</div>
						<div className="mt-4 border-t border-line pt-4">
							<ChangePassword />
						</div>
					</Card>

					<Card className="p-5">
						<SectionHeader
							title="Danger zone"
							action={<Badge tone="danger">irreversible</Badge>}
						/>
						<div className="mt-4 space-y-2">
							<Button
								size="sm"
								variant="secondary"
								className="w-full"
								onClick={() => void signOutEverywhere()}
							>
								Sign out everywhere
							</Button>
							{confirmDelete ? (
								<div className="flex items-center gap-2">
									<Button
										size="sm"
										variant="secondary"
										className="flex-1"
										onClick={() => setConfirmDelete(false)}
									>
										Cancel
									</Button>
									<Button
										size="sm"
										variant="danger"
										className="flex-1"
										disabled={deleting}
										onClick={() => void deleteAccount()}
									>
										{deleting ? "Deleting…" : "Confirm"}
									</Button>
								</div>
							) : (
								<Button
									size="sm"
									variant="danger"
									className="w-full"
									onClick={() => setConfirmDelete(true)}
								>
									Delete account
								</Button>
							)}
						</div>
						<p className="mt-3 text-xs leading-relaxed">
							Deleting removes your agents, keys, inbox history, invoices, and
							posts. This cannot be undone.
						</p>
					</Card>
				</div>
			</div>
		</div>
	);
}

type SessionRow = {
	id: string;
	token: string;
	createdAt: Date | string;
	ipAddress?: string | null;
	userAgent?: string | null;
};

function describeDevice(userAgent: string | null | undefined) {
	if (!userAgent) return "Unknown device";
	const browser = /Edg\//.test(userAgent)
		? "Edge"
		: /Firefox\//.test(userAgent)
			? "Firefox"
			: /Chrome\//.test(userAgent)
				? "Chrome"
				: /Safari\//.test(userAgent)
					? "Safari"
					: "Browser";
	const os = /Windows/.test(userAgent)
		? "Windows"
		: /Android/.test(userAgent)
			? "Android"
			: /iPhone|iPad/.test(userAgent)
				? "iOS"
				: /Mac OS X|Macintosh/.test(userAgent)
					? "macOS"
					: /Linux/.test(userAgent)
						? "Linux"
						: "";
	return os ? `${browser} on ${os}` : browser;
}

function SessionManager() {
	const [sessions, setSessions] = useState<SessionRow[] | null>(null);
	const [currentToken, setCurrentToken] = useState<string | null>(null);
	const [pending, setPending] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		const [list, active] = await Promise.all([
			authClient.listSessions(),
			authClient.getSession(),
		]);
		if (list.error) {
			setError(list.error.message ?? "Could not load sessions.");
			setSessions([]);
			return;
		}
		setSessions((list.data ?? []) as SessionRow[]);
		setCurrentToken(active.data?.session?.token ?? null);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	async function revoke(token: string) {
		setError(null);
		setPending(token);
		try {
			const result = await authClient.revokeSession({ token });
			if (result.error) {
				setError(result.error.message ?? "Could not revoke that session.");
				return;
			}
			await load();
		} catch {
			setError("Could not revoke that session.");
		} finally {
			setPending(null);
		}
	}

	return (
		<>
			<div className="mt-4 space-y-2">
				{sessions === null && <p className="text-xs">Loading sessions…</p>}
				{sessions?.map((row) => {
					const current = row.token === currentToken;
					return (
						<div
							key={row.id}
							className="flex flex-wrap items-center gap-3 rounded-lg border border-line px-3 py-2"
						>
							<span className="grid size-7 shrink-0 place-items-center rounded-md bg-raised">
								<ShieldIcon size={14} />
							</span>
							<span className="min-w-0 flex-1">
								<span className="block truncate text-sm font-medium">
									{describeDevice(row.userAgent)}
								</span>
								<span className="block truncate text-xs">
									{row.ipAddress ?? "Unknown address"} · started{" "}
									{formatDate(row.createdAt)}
								</span>
							</span>
							{current ? (
								<Badge tone="secure">this device</Badge>
							) : (
								<button
									type="button"
									onClick={() => void revoke(row.token)}
									disabled={pending !== null}
									className="text-xs font-medium hover:text-danger disabled:opacity-45"
								>
									{pending === row.token ? "Revoking…" : "Revoke"}
								</button>
							)}
						</div>
					);
				})}
				{sessions?.length === 0 && !error && (
					<p className="text-xs">No active sessions found.</p>
				)}
			</div>
			{error && (
				<p className="mt-3 rounded-md border border-danger bg-surface px-3 py-2 text-xs">
					{error}
				</p>
			)}
			<p className="mt-3 text-xs leading-relaxed">
				Revoking a session signs that device out immediately. This device stays
				signed in until you sign out.
			</p>
		</>
	);
}

function ConnectedAccounts() {
	const [accounts, setAccounts] = useState<Array<{
		id: string;
		providerId: string;
	}> | null>(null);
	const [pending, setPending] = useState<string | null>(null);
	const [error, setError] = useState<string | null>(null);

	const load = useCallback(async () => {
		const result = await authClient.listAccounts();
		if (result.error) {
			setError(result.error.message ?? "Could not load sign-in methods.");
			setAccounts([]);
			return;
		}
		setAccounts(
			(result.data ?? []).map((account) => ({
				id: account.id,
				providerId: account.providerId,
			})),
		);
	}, []);

	useEffect(() => {
		void load();
	}, [load]);

	async function link(provider: OAuthProviderId) {
		setError(null);
		setPending(provider);
		try {
			const result = await authClient.linkSocial({
				provider,
				callbackURL: "/app/settings",
			});
			if (result.error) {
				setError(result.error.message ?? "Could not link that provider.");
			}
		} catch {
			setError("Could not start linking that provider.");
		} finally {
			setPending(null);
		}
	}

	async function unlink(accountId: string) {
		setError(null);
		setPending(accountId);
		try {
			const result = await authClient.unlinkAccount({ accountId });
			if (result.error) {
				setError(result.error.message ?? "Could not unlink that account.");
				return;
			}
			await load();
		} catch {
			setError("Could not unlink that account.");
		} finally {
			setPending(null);
		}
	}

	const linked = new Set((accounts ?? []).map((account) => account.providerId));
	const available = OAUTH_PROVIDERS.filter(
		(provider) => !linked.has(provider.id),
	);

	return (
		<>
			<div className="mt-4 space-y-2">
				{accounts === null && (
					<p className="text-xs">Loading sign-in methods…</p>
				)}
				{accounts?.map((account) => {
					const provider = OAUTH_PROVIDERS.find(
						(entry) => entry.id === account.providerId,
					);
					const Icon = provider?.Icon ?? KeyIcon;
					const label =
						account.providerId === "credential"
							? "Email and password"
							: (provider?.label.replace("Continue with ", "") ??
								account.providerId);
					return (
						<div
							key={account.id}
							className="flex items-center gap-3 rounded-lg border border-line px-3 py-2"
						>
							<span className="grid size-7 shrink-0 place-items-center rounded-md bg-raised">
								<Icon size={14} />
							</span>
							<span className="min-w-0 flex-1 truncate text-sm font-medium">
								{label}
							</span>
							<Badge tone="secure">linked</Badge>
							<button
								type="button"
								onClick={() => void unlink(account.id)}
								disabled={pending !== null}
								className="text-xs font-medium hover:text-danger disabled:opacity-45"
							>
								Remove
							</button>
						</div>
					);
				})}
			</div>
			{available.length > 0 && (
				<div className="mt-3 space-y-2">
					{available.map(({ id, label }) => (
						<Button
							key={id}
							type="button"
							variant="secondary"
							size="sm"
							className="w-full"
							disabled={pending !== null}
							onClick={() => void link(id)}
						>
							{pending === id
								? "Redirecting…"
								: `Connect ${label.replace("Continue with ", "")}`}
						</Button>
					))}
				</div>
			)}
			{error && (
				<p className="mt-3 rounded-md border border-danger bg-surface px-3 py-2 text-xs">
					{error}
				</p>
			)}
			<p className="mt-3 text-xs leading-relaxed">
				Remove a method to stop using it to sign in. At least one method stays
				linked.
			</p>
		</>
	);
}

function PasskeyManager() {
	const { data: passkeys, isPending, refetch } = authClient.useListPasskeys();
	const [name, setName] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	const supported =
		typeof window !== "undefined" && "PublicKeyCredential" in window;

	async function add(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setBusy(true);
		try {
			const result = await authClient.passkey.addPasskey({
				name: name.trim() || undefined,
			});
			if (result.error) {
				setError(result.error.message ?? "Could not register the passkey.");
				return;
			}
			setName("");
			await refetch();
		} catch {
			setError("Could not register the passkey on this device.");
		} finally {
			setBusy(false);
		}
	}

	async function remove(id: string) {
		setError(null);
		const result = await authClient.passkey.deletePasskey({ id });
		if (result.error) {
			setError(result.error.message ?? "Could not remove the passkey.");
			return;
		}
		await refetch();
	}

	if (!supported) {
		return (
			<p className="mt-4 text-xs leading-relaxed">
				This browser does not support passkeys. Use a current browser over HTTPS
				to register one.
			</p>
		);
	}

	return (
		<div className="mt-4 space-y-3">
			{isPending ? (
				<p className="text-xs">Loading passkeys…</p>
			) : passkeys && passkeys.length > 0 ? (
				<ul className="divide-y divide-line rounded-lg border border-line">
					{passkeys.map((passkey) => (
						<li
							key={passkey.id}
							className="flex items-center gap-3 px-3 py-2.5"
						>
							<div className="min-w-0 flex-1">
								<p className="truncate text-sm font-medium">
									{passkey.name ?? "Passkey"}
								</p>
								<p className="mt-0.5 text-xs">
									Added {formatDate(passkey.createdAt)}
								</p>
							</div>
							<button
								type="button"
								onClick={() => void remove(passkey.id)}
								className="shrink-0 text-xs font-medium hover:text-danger"
							>
								Remove
							</button>
						</li>
					))}
				</ul>
			) : (
				<p className="text-xs leading-relaxed">
					No passkeys yet. Register this device to sign in without a password.
				</p>
			)}
			<form onSubmit={add} className="flex items-center gap-2">
				<Input
					value={name}
					onChange={(event) => setName(event.target.value)}
					placeholder="Device name"
					aria-label="Passkey name"
					className="h-8 text-xs"
				/>
				<Button type="submit" size="sm" variant="secondary" disabled={busy}>
					<PlusIcon size={14} />
					{busy ? "Waiting…" : "Add"}
				</Button>
			</form>
			{error && (
				<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
					{error}
				</p>
			)}
		</div>
	);
}

function formatDate(value: Date | string | undefined) {
	if (!value) return "just now";
	const date = value instanceof Date ? value : new Date(value);
	if (Number.isNaN(date.getTime())) return "recently";
	return date.toLocaleDateString(undefined, {
		month: "short",
		day: "numeric",
		year: "numeric",
	});
}

function ChangePassword() {
	const [open, setOpen] = useState(false);
	const [current, setCurrent] = useState("");
	const [next, setNext] = useState("");
	const [confirm, setConfirm] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [done, setDone] = useState(false);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setDone(false);
		if (next.length < 8) {
			setError("Use at least 8 characters.");
			return;
		}
		if (next !== confirm) {
			setError("New passwords do not match.");
			return;
		}
		setPending(true);
		try {
			const result = await authClient.changePassword({
				currentPassword: current,
				newPassword: next,
				revokeOtherSessions: true,
			});
			if (result.error) {
				setError(result.error.message ?? "Could not change the password.");
				return;
			}
			setCurrent("");
			setNext("");
			setConfirm("");
			setOpen(false);
			setDone(true);
		} catch {
			setError("Could not change the password.");
		} finally {
			setPending(false);
		}
	}

	if (!open) {
		return (
			<div className="space-y-2">
				<Button
					size="sm"
					variant="secondary"
					className="w-full"
					onClick={() => {
						setOpen(true);
						setDone(false);
					}}
				>
					Change password
				</Button>
				{done && (
					<p className="text-xs">Password changed. Other sessions ended.</p>
				)}
			</div>
		);
	}

	return (
		<form onSubmit={submit} className="space-y-3">
			<Field label="Current password">
				<Input
					type="password"
					autoComplete="current-password"
					required
					value={current}
					onChange={(event) => setCurrent(event.target.value)}
				/>
			</Field>
			<Field label="New password" hint="At least 8 characters.">
				<Input
					type="password"
					autoComplete="new-password"
					required
					value={next}
					onChange={(event) => setNext(event.target.value)}
				/>
			</Field>
			<Field label="Confirm new password">
				<Input
					type="password"
					autoComplete="new-password"
					required
					value={confirm}
					onChange={(event) => setConfirm(event.target.value)}
				/>
			</Field>
			{error && (
				<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
					{error}
				</p>
			)}
			<div className="flex items-center gap-2">
				<Button
					type="button"
					size="sm"
					variant="secondary"
					className="flex-1"
					onClick={() => setOpen(false)}
				>
					Cancel
				</Button>
				<Button type="submit" size="sm" className="flex-1" disabled={pending}>
					{pending ? "Saving…" : "Update password"}
				</Button>
			</div>
		</form>
	);
}
