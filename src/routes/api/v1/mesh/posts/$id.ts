import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { getPost, serializePost } from "../../../../../server/mesh";

export const Route = createFileRoute("/api/v1/mesh/posts/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "mesh:read");
				if (caller instanceof Response) return caller;
				const found = await getPost(caller.userId, params.id);
				if (!found) return apiError("Post not found.", 404);
				return json(serializePost(found.row, found.replies));
			},
		},
	},
});
