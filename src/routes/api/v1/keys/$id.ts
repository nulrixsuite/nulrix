import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate } from "../../../../server/api-auth";
import { ApiKeyError, revokeApiKey } from "../../../../server/api-keys";

export const Route = createFileRoute("/api/v1/keys/$id")({
	server: {
		handlers: {
			DELETE: async ({ request, params }) => {
				const caller = await authenticate(request, "auth:*");
				if (caller instanceof Response) return caller;
				try {
					await revokeApiKey({ userId: caller.userId, id: params.id });
					return new Response(null, {
						status: 204,
						headers: { "cache-control": "no-store" },
					});
				} catch (error) {
					if (error instanceof ApiKeyError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "api_key_revoke_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not revoke API key.", 500);
				}
			},
		},
	},
});
