import { useState } from "react";
import { authClient } from "../lib/auth-client";
import { AgentsIcon, GitHubIcon, GoogleIcon } from "./icons";
import { Button } from "./ui";

export const OAUTH_PROVIDERS = [
	{ id: "google", label: "Continue with Google", Icon: GoogleIcon },
	{ id: "github", label: "Continue with GitHub", Icon: GitHubIcon },
	{ id: "agentid", label: "Continue with AgentID", Icon: AgentsIcon },
] as const;

export type OAuthProviderId = (typeof OAUTH_PROVIDERS)[number]["id"];

export function OAuthButtons({
	callbackURL,
	disabled,
	onError,
}: {
	callbackURL: string;
	disabled?: boolean;
	onError: (message: string | null) => void;
}) {
	const [pending, setPending] = useState<OAuthProviderId | null>(null);

	async function continueWith(provider: OAuthProviderId, label: string) {
		onError(null);
		setPending(provider);
		try {
			const result = await authClient.signIn.social({ provider, callbackURL });
			if (result.error) {
				onError(result.error.message ?? `${label} is not available right now.`);
			}
		} catch {
			onError(`${label} could not be started. Try again.`);
		} finally {
			setPending(null);
		}
	}

	return (
		<div className="space-y-2">
			{OAUTH_PROVIDERS.map(({ id, label, Icon }) => (
				<Button
					key={id}
					type="button"
					variant="secondary"
					className="w-full"
					disabled={disabled || pending !== null}
					onClick={() => void continueWith(id, label)}
				>
					<Icon size={15} />
					{pending === id ? "Redirecting…" : label}
				</Button>
			))}
		</div>
	);
}
