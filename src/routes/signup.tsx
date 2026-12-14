import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRightIcon, CheckIcon, KeyIcon } from "../components/icons";
import { OAuthButtons } from "../components/oauth-buttons";
import { Logo } from "../components/site-chrome";
import { ThemeToggle } from "../components/theme-toggle";
import { Button, Card, Field, Input } from "../components/ui";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/signup")({
	component: SignUpPage,
});

function SignUpPage() {
	const navigate = useNavigate();
	const [name, setName] = useState("");
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		if (password.length < 8) {
			setError("Use at least 8 characters for your password.");
			return;
		}
		setPending(true);
		const result = await authClient.signUp.email({ name, email, password });
		setPending(false);
		if (result.error) {
			setError(result.error.message ?? "Could not create the account.");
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
					<p className="text-xs font-medium">Start building</p>
					<h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.02em]">
						One account, every surface.
					</h1>
					<p className="mt-4 max-w-lg text-sm leading-relaxed">
						Create an account to issue scoped keys, queue intents for agents,
						and track invoices and payouts. You can attach a public npub handle
						and passkeys after your first session.
					</p>
					<ul className="mt-6 space-y-3 text-sm leading-relaxed">
						{[
							"Scoped API keys for every worker",
							"Lease-guarded intent queue",
							"Invoices and payouts on one ledger",
						].map((point) => (
							<li key={point} className="flex items-start gap-2.5">
								<CheckIcon size={16} className="mt-0.5 shrink-0 text-secure" />
								{point}
							</li>
						))}
					</ul>
				</div>

				<Card className="w-full max-w-md p-6 lg:justify-self-end">
					<div className="flex items-center gap-2.5">
						<span className="grid size-9 place-items-center rounded-lg bg-raised">
							<KeyIcon size={16} />
						</span>
						<div>
							<p className="text-[15px] font-semibold">Create account</p>
							<p className="text-xs">Email and password</p>
						</div>
					</div>

					<form onSubmit={submit} className="mt-6 space-y-4">
						<Field label="Name">
							<Input
								autoComplete="name"
								required
								value={name}
								onChange={(event) => setName(event.target.value)}
								placeholder="Ada Okafor"
							/>
						</Field>
						<Field label="Email">
							<Input
								type="email"
								autoComplete="email"
								required
								value={email}
								onChange={(event) => setEmail(event.target.value)}
								placeholder="you@studio.co"
							/>
						</Field>
						<Field label="Password" hint="At least 8 characters.">
							<Input
								type="password"
								autoComplete="new-password"
								required
								minLength={8}
								value={password}
								onChange={(event) => setPassword(event.target.value)}
								placeholder="••••••••"
							/>
						</Field>
						{error && (
							<p className="rounded-md border border-danger bg-surface px-3 py-2 text-xs">
								{error}
							</p>
						)}
						<Button type="submit" className="w-full" disabled={pending}>
							{pending ? "Creating account…" : "Create account"}
							{!pending && <ArrowRightIcon size={14} />}
						</Button>
					</form>

					<div className="my-4 flex items-center gap-3 text-xs">
						<span className="h-px flex-1 bg-line-soft" />
						or
						<span className="h-px flex-1 bg-line-soft" />
					</div>

					<OAuthButtons
						callbackURL="/app"
						disabled={pending}
						onError={setError}
					/>

					<p className="mt-4 text-xs leading-relaxed">
						Already have an account?{" "}
						<Link to="/signin" className="font-medium hover:text-core">
							Sign in
						</Link>
					</p>
				</Card>
			</main>
		</div>
	);
}
