import { createFileRoute } from "@tanstack/react-router";
import {
	apiError,
	authenticate,
	json,
} from "../../../../../../server/api-auth";
import { withIdempotency } from "../../../../../../server/idempotency";
import {
	createReply,
	MeshError,
	serializeReply,
} from "../../../../../../server/mesh";

export const Route = createFileRoute("/api/v1/mesh/posts/$id/replies")({
	server: {
		handlers: {
			POST: async ({ request, params }) => {
				const caller = await authenticate(request, "mesh:write");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{
						userId: caller.userId,
						endpoint: `POST /api/v1/mesh/posts/${params.id}/replies`,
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
							const row = await createReply({
								userId: caller.userId,
								author: caller.name,
								npub: caller.npub ?? "",
								postId: params.id,
								content: (body as Record<string, unknown>).content,
							});
							return json(serializeReply(row), 201);
						} catch (error) {
							if (error instanceof MeshError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "mesh_reply_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not publish reply.", 500);
						}
					},
				);
			},
		},
	},
});
