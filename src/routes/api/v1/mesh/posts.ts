import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { withIdempotency } from "../../../../server/idempotency";
import {
	createPost,
	listPosts,
	MeshError,
	serializePost,
} from "../../../../server/mesh";

export const Route = createFileRoute("/api/v1/mesh/posts")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "mesh:read");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const rawLimit = url.searchParams.get("limit");
				const limit = rawLimit === null ? 50 : Number(rawLimit);
				if (!Number.isInteger(limit) || limit < 1 || limit > 100) {
					return apiError("`limit` must be an integer from 1 to 100.", 400);
				}
				return json({ items: await listPosts(caller.userId, limit) });
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "mesh:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{ userId: caller.userId, endpoint: "POST /api/v1/mesh/posts" },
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
							const row = await createPost({
								userId: caller.userId,
								author: caller.name,
								npub: caller.npub ?? "",
								content: (body as Record<string, unknown>).content,
							});
							return json(serializePost(row, []), 201);
						} catch (error) {
							if (error instanceof MeshError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "mesh_post_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not publish post.", 500);
						}
					},
				);
			},
		},
	},
});
