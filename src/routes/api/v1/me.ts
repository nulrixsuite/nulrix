import { createFileRoute } from "@tanstack/react-router";
import { authenticate, json } from "../../../server/api-auth";

export const Route = createFileRoute("/api/v1/me")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request);
				if (caller instanceof Response) return caller;
				return json({
					id: caller.userId,
					name: caller.name,
					email: caller.email,
					npub: caller.npub,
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
