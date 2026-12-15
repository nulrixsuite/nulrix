import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { CheckIcon, KeyIcon } from "../components/icons";
import { OAuthButtons } from "../components/oauth-buttons";
import { Logo } from "../components/site-chrome";
import { ThemeToggle } from "../components/theme-toggle";
import { Button, Card } from "../components/ui";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/signup")({
	component: SignUpPage,
});

function SignUpPage() {
	const navigate = useNavigate();
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	async function passkeySignIn() {
		setError(null);
		setPending(true);
		try {
			const result = await authClient.signIn.passkey();
			if (result.error) {
				setError(result.error.message ?? "Could not sign in with a passkey.");
				return;
			}
			navigate({ to: "/app" });
		} catch {
			setError("Passkey sign-in was cancelled or is not available here.");
		} finally {
			setPending(false);
		}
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
						One identity, every surface.
					</h1>
					<p className="mt-4 max-w-lg text-sm leading-relaxed">
						Create an account with Google, GitHub, or AgentID and Nulrix derives
						your Nostr identity and single master wallet automatically. Add a
						passkey from Settings for passwordless returns.
					</p>
					<ul className="mt-6 space-y-3 text-sm leading-relaxed">
						{[
							"Nostr identity derived from your account",
							"Scoped API keys for every worker",
							"Invoices and payouts on one master wallet",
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
							<p className="text-xs">Passwordless</p>
						</div>
					</div>

					<div className="mt-6">
						<OAuthButtons
							callbackURL="/app"
							disabled={pending}
							onError={setError}
						/>
					</div>

					<div className="my-4 flex items-center gap-3 text-xs">
						<span className="h-px flex-1 bg-line-soft" />
						or
						<span className="h-px flex-1 bg-line-soft" />
					</div>

					<Button
						type="button"
						variant="secondary"
						className="w-full"
						disabled={pending}
						onClick={() => void passkeySignIn()}
					>
						<KeyIcon size={14} />
						{pending ? "Waiting for passkey…" : "Continue with a passkey"}
					</Button>

					{error && (
						<p className="mt-4 rounded-md border border-danger bg-surface px-3 py-2 text-xs">
							{error}
						</p>
					)}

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
