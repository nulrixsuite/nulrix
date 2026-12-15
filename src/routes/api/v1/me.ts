import { createFileRoute } from "@tanstack/react-router";
import { authenticate, json } from "../../../server/api-auth";
import { ensureNostrIdentity } from "../../../server/nostr/identity";
import {
	ensureMasterWallet,
	serializeWallet,
} from "../../../server/nostr/wallet";

export const Route = createFileRoute("/api/v1/me")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request);
				if (caller instanceof Response) return caller;
				const identity = await ensureNostrIdentity(caller.userId);
				const wallet = await ensureMasterWallet(caller.userId);
				return json({
					id: caller.userId,
					name: caller.name,
					email: caller.email,
					npub: identity.npub,
					pubkey: identity.pubkey,
					wallet: serializeWallet(wallet),
					key: {
						id: caller.keyId,
						name: caller.keyName,
						scopes: caller.scopes,
					},
				});
			},
		},
	},
});
