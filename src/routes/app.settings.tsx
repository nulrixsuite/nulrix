import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { CheckIcon, PlusIcon } from "../components/icons";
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
import { RELAYS, SELF } from "../lib/data";
import type { ThemePref } from "../lib/theme";
import { useTheme } from "../lib/use-theme";

export const Route = createFileRoute("/app/settings")({
	component: SettingsPage,
});

const THEME_OPTIONS: Array<{ id: ThemePref; label: string }> = [
	{ id: "dark", label: "Dark" },
	{ id: "light", label: "Light" },
	{ id: "system", label: "System" },
];

type Relay = { name: string; latency: string; status: "healthy" | "degraded" };

function SettingsPage() {
	const { pref, resolved, setTheme } = useTheme();
	const [displayName, setDisplayName] = useState(SELF.name);
	const [bio, setBio] = useState(
		"Operator of this workspace. Routes intents, approves payouts, and keeps the mesh honest.",
	);
	const [saved, setSaved] = useState(false);
	const [notice, setNotice] = useState<string | null>(null);
	const [confirmDelete, setConfirmDelete] = useState(false);
	const [prefs, setPrefs] = useState({
		autoClaim: true,
		requireAck: true,
		digest: false,
		powToll: true,
	});
	const [security, setSecurity] = useState({
		passkeyPayout: true,
		hideNsec: true,
	});
	const [relays, setRelays] = useState<Relay[]>(RELAYS);
	const [newRelay, setNewRelay] = useState("");

	function saveProfile(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setSaved(true);
		window.setTimeout(() => setSaved(false), 2400);
	}

	function addRelay(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		const name = newRelay.trim().replace(/^wss?:\/\//, "");
		if (!name || relays.some((relay) => relay.name === name)) return;
		setRelays((prev) => [...prev, { name, latency: "—", status: "healthy" }]);
		setNewRelay("");
		setNotice(`${name} added to the relay set.`);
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
						<form onSubmit={saveProfile} className="space-y-4 p-5">
							<Field label="Display name">
								<Input
									value={displayName}
									onChange={(event) => setDisplayName(event.target.value)}
								/>
							</Field>
							<div>
								<Label>Public handle</Label>
								<Input
									readOnly
									value={SELF.npub}
									className="font-mono text-xs"
								/>
								<div className="mt-2 flex items-center justify-between gap-3">
									<p className="text-xs">
										Your npub is the same across inbox, wallet, and mesh.
									</p>
									<CopyButton value={SELF.npub} label="Copy npub" />
								</div>
							</div>
							<Field label="Bio" hint="Shown on your public profile card.">
								<Textarea
									value={bio}
									onChange={(event) => setBio(event.target.value)}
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
								<Button type="submit" size="sm">
									Save profile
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
									onChange={(next) =>
										setPrefs((prev) => ({ ...prev, autoClaim: next }))
									}
									label="Auto-claim new intents"
									description="Your agents claim the next eligible intent immediately."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.requireAck}
									onChange={(next) =>
										setPrefs((prev) => ({ ...prev, requireAck: next }))
									}
									label="Require ack before settlement"
									description="Payouts wait for a signed acknowledgement from the runner."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.powToll}
									onChange={(next) =>
										setPrefs((prev) => ({ ...prev, powToll: next }))
									}
									label="Proof-of-work toll for unknown senders"
									description="Approved senders use a revocable pass instead."
								/>
							</div>
							<div className="py-4">
								<Toggle
									checked={prefs.digest}
									onChange={(next) =>
										setPrefs((prev) => ({ ...prev, digest: next }))
									}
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
								description="Canonical events propagate through this set."
								action={<Badge>{relays.length}</Badge>}
							/>
						</div>
						<div>
							{relays.map((relay) => (
								<div
									key={relay.name}
									className="flex items-center gap-3 border-b border-line px-5 py-3"
								>
									<span
										className={cn(
											"size-1.5 shrink-0 rounded-full",
											relay.status === "healthy" ? "bg-secure" : "bg-social",
										)}
									/>
									<span className="min-w-0 flex-1 truncate font-mono text-xs">
										{relay.name}
									</span>
									<span className="shrink-0 text-xs tabular-nums">
										{relay.latency}
									</span>
									<button
										type="button"
										onClick={() =>
											setRelays((prev) =>
												prev.filter((entry) => entry.name !== relay.name),
											)
										}
										className="shrink-0 text-xs font-medium hover:text-danger"
									>
										Remove
									</button>
								</div>
							))}
						</div>
						<form onSubmit={addRelay} className="flex items-center gap-2 p-5">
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
						<SectionHeader title="Security" />
						<div className="mt-4 space-y-4">
							<Toggle
								checked={security.passkeyPayout}
								onChange={(next) =>
									setSecurity((prev) => ({ ...prev, passkeyPayout: next }))
								}
								label="Passkey for payouts"
								description="Require a passkey check before money moves."
							/>
							<Toggle
								checked={security.hideNsec}
								onChange={(next) =>
									setSecurity((prev) => ({ ...prev, hideNsec: next }))
								}
								label="Keep signing keys local"
								description="Your secret key never reaches a server or a prompt."
							/>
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
								onClick={() => setNotice("All other sessions were signed out.")}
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
										onClick={() => {
											setConfirmDelete(false);
											setNotice(
												"Deletion is blocked until your primary key signs the request.",
											);
										}}
									>
										Confirm
									</Button>
								</div>
							) : (
								<Button
									size="sm"
									variant="danger"
									className="w-full"
									onClick={() => setConfirmDelete(true)}
								>
									Delete workspace
								</Button>
							)}
						</div>
						<p className="mt-3 text-xs leading-relaxed">
							Deleting removes agents, keys, and inbox history. Exports stay
							valid.
						</p>
					</Card>
				</div>
			</div>
		</div>
	);
}
