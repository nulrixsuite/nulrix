import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import {
	getRailTransaction,
	RailError,
	serializeRailTransaction,
	updateRailTransaction,
} from "../../../../../server/rails";

export const Route = createFileRoute("/api/v1/rails/transactions/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const row = await getRailTransaction(caller.userId, params.id);
				if (!row) return apiError("Rail transaction not found.", 404);
				return json(serializeRailTransaction(row, caller.userId));
			},
			PATCH: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				let body: unknown;
				try {
					body = await request.json();
				} catch {
					return apiError("Body must be JSON.", 400);
				}
				try {
					const row = await updateRailTransaction({
						userId: caller.userId,
						id: params.id,
						body,
					});
					return json(serializeRailTransaction(row, caller.userId));
				} catch (error) {
					if (error instanceof RailError) {
						return apiError(error.message, error.status);
					}
					console.error(
						JSON.stringify({
							level: "error",
							msg: "rail_update_failed",
							error: error instanceof Error ? error.message : String(error),
						}),
					);
					return apiError("Could not update the rail transaction.", 500);
				}
			},
		},
	},
});
