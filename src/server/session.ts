import { createServerFn } from "@tanstack/react-start";
import { getRequestHeaders } from "@tanstack/react-start/server";
import { getAuth } from "./auth";
import { ensureNostrIdentity } from "./nostr/identity";

export type SessionUser = {
	id: string;
	name: string;
	email: string;
	image: string | null;
	npub: string | null;
};

export type SessionSnapshot = {
	user: SessionUser;
	expiresAt: string;
};

export const getSessionFn = createServerFn({ method: "GET" }).handler(
	async (): Promise<SessionSnapshot | null> => {
		const session = await getAuth().api.getSession({
			headers: getRequestHeaders(),
		});
		if (!session) return null;
		const identity = await ensureNostrIdentity(session.user.id);
		return {
			user: {
				id: session.user.id,
				name: session.user.name,
				email: session.user.email,
				image: session.user.image ?? null,
				npub: identity.npub,
			},
			expiresAt: session.session.expiresAt.toISOString(),
		};
	},
);
