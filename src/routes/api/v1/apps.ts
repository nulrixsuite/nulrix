import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../server/api-auth";
import { AppError, createApp, listApps } from "../../../server/apps";
import { withIdempotency } from "../../../server/idempotency";
import { paginationParams } from "../../../server/pagination";

async function parseBody(request: Request): Promise<unknown | Response> {
	let body: unknown;
	try {
		body = await request.json();
	} catch {
		return apiError("Body must be JSON.", 400);
	}
	if (!body || typeof body !== "object" || Array.isArray(body)) {
		return apiError("Body must be a JSON object.", 400);
	}
	return body;
}

export const Route = createFileRoute("/api/v1/apps")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const url = new URL(request.url);
				const mine = url.searchParams.get("mine") === "true";
				let callerId: string | undefined;
				if (request.headers.get("authorization")) {
					const caller = await authenticate(
						request,
						mine ? "mesh:read" : undefined,
					);
					if (caller instanceof Response) return caller;
					callerId = caller.userId;
				} else if (mine) {
					return apiError("Missing bearer API key.", 401);
				}
				const page = paginationParams(url);
				if (page instanceof Response) return page;
				try {
					const items = await listApps({
						callerId,
						mine,
						q: url.searchParams.get("q") ?? undefined,
						category: url.searchParams.get("category") ?? undefined,
						limit: page.limit,
						offset: page.offset,
					});
					return json({ items });
				} catch (error) {
					if (error instanceof AppError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "apps_list_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not list apps.", 500);
				}
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "mesh:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/apps" },
					async () => {
						const body = await parseBody(request);
						if (body instanceof Response) return body;
						try {
							const app = await createApp({
								userId: caller.userId,
								ownerName: caller.name,
								plan: caller.plan,
								body,
							});
							return json(app, 201);
						} catch (error) {
							if (error instanceof AppError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "app_create_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not create the app.", 500);
						}
					},
				);
			},
		},
	},
});
