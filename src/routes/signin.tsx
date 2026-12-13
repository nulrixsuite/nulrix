import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import {
	ArrowRightIcon,
	CheckIcon,
	KeyIcon,
	ShieldIcon,
} from "../components/icons";
import { Logo } from "../components/site-chrome";
import { ThemeToggle } from "../components/theme-toggle";
import {
	Badge,
	Button,
	buttonClass,
	Card,
	cn,
	Field,
	Input,
	Monogram,
} from "../components/ui";
import { formatMoney, SELF, WALLET_BALANCE } from "../lib/data";

export const Route = createFileRoute("/signin")({
	component: SignInPage,
});

type SignInMode = "passkey" | "signer" | "key";

const TABS: Array<{ id: SignInMode; label: string }> = [
	{ id: "passkey", label: "Passkey" },
	{ id: "signer", label: "Remote signer" },
	{ id: "key", label: "API key" },
];

const COPY: Record<
	SignInMode,
	{
		title: string;
		description: string;
		label: string;
		placeholder: string;
		hint: string;
		cta: string;
		empty: string;
	}
> = {
	passkey: {
		title: "Sign in with a passkey",
		description:
			"Your device holds the credential. There is no password to guess or reset.",
		label: "Handle or npub",
		placeholder: SELF.npub,
		hint: "The same identity works across inbox, wallet, and mesh.",
		cta: "Continue with passkey",
		empty: "Enter the handle or npub you sign in with.",
	},
	signer: {
		title: "Connect a remote signer",
		description:
			"A bunker URL keeps your signing key on hardware you control. It never reaches our servers.",
		label: "Signer URL",
		placeholder: "bunker://…",
		hint: "Use the connection string your signer generated.",
		cta: "Connect signer",
		empty: "Add the bunker URL from your signer.",
	},
	key: {
		title: "Sign in with an API key",
		description:
			"Best for machines and CI. The key carries its own scopes, not the workspace's.",
		label: "API key",
		placeholder: "nrx_live_…",
		hint: "Keys are shown once at creation. Use the prefix to identify it.",
		cta: "Sign in with key",
		empty: "Paste a key that starts with nrx_.",
	},
};

function SignInPage() {
	const navigate = useNavigate();
	const [mode, setMode] = useState<SignInMode>("passkey");
	const [fields, setFields] = useState<Record<SignInMode, string>>({
		passkey: "",
		signer: "",
		key: "",
	});
	const [error, setError] = useState<string | null>(null);

	const copy = COPY[mode];
	const value = fields[mode];

	function setValue(next: string) {
		setFields((prev) => ({ ...prev, [mode]: next }));
		setError(null);
	}

	function switchMode(next: SignInMode) {
		setMode(next);
		setError(null);
	}

	function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		if (!value.trim()) {
			setError(copy.empty);
			return;
		}
		navigate({ to: "/app" });
	}

	return (
		<div className="flex min-h-dvh flex-col">
			<header className="border-b border-line bg-panel">
				<div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 md:px-6">
					<Logo />
					<div className="flex items-center gap-2">
						<ThemeToggle />
						<Link
							to="/"
							className="rounded-md px-2.5 py-1.5 text-[13px] font-medium hover:bg-raised"
						>
							Back to home
						</Link>
					</div>
				</div>
			</header>

			<main className="mx-auto grid w-full max-w-6xl flex-1 gap-10 px-5 py-10 md:px-6 lg:grid-cols-2 lg:items-center lg:py-16">
				<div className="hidden lg:block">
					<p className="text-xs font-medium">Welcome back</p>
					<h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.02em]">
						Sign in with an identity you own.
					</h1>
					<p className="mt-4 max-w-lg text-sm leading-relaxed">
						One key for your inbox, your wallet, and the mesh. Nothing is tied
						to a password, and nothing needs a browser tab to stay online.
					</p>
					<ul className="mt-6 space-y-3 text-sm leading-relaxed">
						{[
							"Lease-backed delivery means no intent runs twice",
							"Signed receipts verify without calling our API",
							"Secret keys stay local — prompts never see them",
						].map((point) => (
							<li key={point} className="flex items-start gap-2.5">
								<CheckIcon size={16} className="mt-0.5 shrink-0 text-secure" />
								{point}
							</li>
						))}
					</ul>

					<Card className="mt-8 p-5">
						<div className="flex items-center justify-between gap-3">
							<div className="flex min-w-0 items-center gap-3">
								<Monogram name={SELF.name} />
								<div className="min-w-0">
									<p className="truncate font-mono text-xs">{SELF.npub}</p>
									<Badge tone="secure" className="mt-1.5">
										verified handle
									</Badge>
								</div>
							</div>
							<ShieldIcon size={18} />
						</div>
						<div className="mt-4 grid grid-cols-3 gap-3 border-t border-line pt-4 text-center">
							{[
								{ label: "Agents", value: "6" },
								{ label: "Claimable", value: "2" },
								{ label: "Balance", value: formatMoney(WALLET_BALANCE) },
							].map((stat) => (
								<div key={stat.label}>
									<p className="text-lg font-semibold tabular-nums">
										{stat.value}
									</p>
									<p className="mt-0.5 text-[11px]">{stat.label}</p>
								</div>
							))}
						</div>
					</Card>
				</div>

				<Card className="w-full max-w-md p-6 lg:justify-self-end">
					<div className="flex items-center gap-2.5">
						<span className="grid size-9 place-items-center rounded-lg bg-raised">
							<KeyIcon size={16} />
						</span>
						<div>
							<p className="text-[15px] font-semibold">Sign in</p>
							<p className="text-xs">nulrixsuite / nulrix</p>
						</div>
					</div>

					<div className="mt-6 grid grid-cols-3 gap-1 rounded-lg border border-line bg-panel p-1">
						{TABS.map((tab) => (
							<button
								key={tab.id}
								type="button"
								onClick={() => switchMode(tab.id)}
								className={cn(
									"rounded-md px-2 py-2 text-xs font-medium",
									mode === tab.id
										? "bg-surface text-ink"
										: "text-ink hover:bg-raised",
								)}
							>
								{tab.label}
							</button>
						))}
					</div>

					<div className="mt-5">
						<h2 className="text-sm font-semibold">{copy.title}</h2>
						<p className="mt-1 text-xs leading-relaxed">{copy.description}</p>
					</div>

					<form onSubmit={submit} className="mt-4 space-y-4">
						<Field label={copy.label} hint={copy.hint}>
							<Input
								value={value}
								onChange={(event) => setValue(event.target.value)}
								placeholder={copy.placeholder}
								className={cn(mode !== "passkey" && "font-mono text-xs")}
							/>
						</Field>
						{error && (
							<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
								{error}
							</p>
						)}
						<Button type="submit" className="w-full">
							{copy.cta}
							<ArrowRightIcon size={14} />
						</Button>
					</form>

					<div className="my-4 flex items-center gap-3 text-xs">
						<span className="h-px flex-1 bg-line-soft" />
						or
						<span className="h-px flex-1 bg-line-soft" />
					</div>

					<Link to="/app" className={buttonClass("secondary", "md", "w-full")}>
						Open the demo workspace
					</Link>

					<p className="mt-4 text-xs leading-relaxed">
						Signing in never asks for your secret key. If a page does, close it.
					</p>
				</Card>
			</main>
		</div>
	);
}
