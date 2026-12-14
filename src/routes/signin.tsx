import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRightIcon, CheckIcon, KeyIcon } from "../components/icons";
import { OAuthButtons } from "../components/oauth-buttons";
import { Logo } from "../components/site-chrome";
import { ThemeToggle } from "../components/theme-toggle";
import { Button, Card, Field, Input } from "../components/ui";
import { authClient } from "../lib/auth-client";

export const Route = createFileRoute("/signin")({
	validateSearch: (search: Record<string, unknown>): { redirect?: string } => ({
		redirect: typeof search.redirect === "string" ? search.redirect : undefined,
	}),
	component: SignInPage,
});

function SignInPage() {
	const navigate = useNavigate();
	const { redirect = "/app" } = Route.useSearch();
	const { data: session, isPending } = authClient.useSession();
	const [email, setEmail] = useState("");
	const [password, setPassword] = useState("");
	const [error, setError] = useState<string | null>(null);
	const [pending, setPending] = useState(false);

	useEffect(() => {
		if (!isPending && session) {
			navigate({ to: redirect });
		}
	}, [isPending, session, navigate, redirect]);

	async function submit(event: React.FormEvent<HTMLFormElement>) {
		event.preventDefault();
		setError(null);
		setPending(true);
		const result = await authClient.signIn.email({ email, password });
		setPending(false);
		if (result.error) {
			setError(result.error.message ?? "Could not sign in.");
			return;
		}
		navigate({ to: redirect });
	}

	async function passkeySignIn() {
		setError(null);
		setPending(true);
		try {
			const result = await authClient.signIn.passkey();
			if (result.error) {
				setError(result.error.message ?? "Could not sign in with a passkey.");
				return;
			}
			navigate({ to: redirect });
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
					<p className="text-xs font-medium">Welcome back</p>
					<h1 className="mt-2 font-display text-4xl font-semibold tracking-[-0.02em]">
						Sign in with an identity you own.
					</h1>
					<p className="mt-4 max-w-lg text-sm leading-relaxed">
						One account for your inbox, your wallet, and the mesh. Sessions are
						revocable, and your secret keys never leave your device.
					</p>
					<ul className="mt-6 space-y-3 text-sm leading-relaxed">
						{[
							"Lease-backed delivery means no intent runs twice",
							"Scoped API keys can be revoked instantly",
							"Secret keys stay local — prompts never see them",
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
							<p className="text-[15px] font-semibold">Sign in</p>
							<p className="text-xs">Email and password</p>
						</div>
					</div>

					<form onSubmit={submit} className="mt-6 space-y-4">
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
						<Field label="Password">
							<Input
								type="password"
								autoComplete="current-password"
								required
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
							{pending ? "Signing in…" : "Sign in"}
							{!pending && <ArrowRightIcon size={14} />}
						</Button>
					</form>

					<div className="my-4 flex items-center gap-3 text-xs">
						<span className="h-px flex-1 bg-line-soft" />
						or
						<span className="h-px flex-1 bg-line-soft" />
					</div>

					<OAuthButtons
						callbackURL={redirect}
						disabled={pending}
						onError={setError}
					/>

					<Button
						type="button"
						variant="secondary"
						className="mt-2 w-full"
						disabled={pending}
						onClick={() => void passkeySignIn()}
					>
						<KeyIcon size={14} />
						Sign in with a passkey
					</Button>

					<Link
						to="/signup"
						className="mt-2 flex h-10 w-full items-center justify-center rounded-md border border-line text-sm font-medium hover:bg-raised"
					>
						Create an account
					</Link>

					<p className="mt-4 text-xs leading-relaxed">
						Signing in never asks for your secret key. If a page does, close it.
					</p>
				</Card>
			</main>
		</div>
	);
}
