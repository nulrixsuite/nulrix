import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { AppError, getApp, updateApp } from "../../../../server/apps";

export const Route = createFileRoute("/api/v1/apps/$slug")({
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
					return json(await getApp(params.slug, callerId));
				} catch (error) {
					if (error instanceof AppError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "app_get_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not load the app.", 500);
				}
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "mesh:write");
				if (caller instanceof Response) return caller;
				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return apiError("Body must be JSON.", 400);
				}
				if (!body || typeof body !== "object" || Array.isArray(body)) {
					return apiError("Body must be a JSON object.", 400);
				}
				try {
					const app = await updateApp({
						userId: caller.userId,
						slug: params.slug,
						body,
					});
					return json(app);
				} catch (error) {
					if (error instanceof AppError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "app_update_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not update the app.", 500);
				}
			},
		},
	},
});
