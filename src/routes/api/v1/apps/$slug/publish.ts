import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { AppError, publishApp } from "../../../../../server/apps";
import { withIdempotency } from "../../../../../server/idempotency";

export const Route = createFileRoute("/api/v1/apps/$slug/publish")({
	server: {
		handlers: {
			POST: async ({ request, params }) => {
				const caller = await authenticate(request, "mesh:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{
						userId: caller.userId,
						endpoint: `POST /api/v1/apps/${params.slug}/publish`,
					},
					async () => {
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
							const result = await publishApp({
								userId: caller.userId,
								slug: params.slug,
								body,
							});
							return json(
								{
									...result.app,
									release: result.release,
								},
								201,
							);
						} catch (error) {
							if (error instanceof AppError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "app_publish_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not publish the app.", 500);
						}
					},
				);
			},
		},
	},
});
