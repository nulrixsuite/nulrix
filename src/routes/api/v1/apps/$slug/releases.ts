import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { AppError, listAppReleases } from "../../../../../server/apps";

export const Route = createFileRoute("/api/v1/apps/$slug/releases")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				let callerId: string | undefined;
				if (request.headers.get("authorization")) {
					const caller = await authenticate(request);
					if (caller instanceof Response) return caller;
					callerId = caller.userId;
				}
				try {
					const items = await listAppReleases(params.slug, callerId);
					return json({ items });
				} catch (error) {
					if (error instanceof AppError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "app_releases_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not load app releases.", 500);
				}
			},
		},
	},
});
