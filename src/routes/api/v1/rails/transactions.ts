import { createFileRoute } from "@tanstack/react-router";
import { apiError, authenticate, json } from "../../../../server/api-auth";
import { withIdempotency } from "../../../../server/idempotency";
import { paginationParams } from "../../../../server/pagination";
import {
	createRailTransaction,
	isRailStatus,
	listRailTransactions,
	RailError,
	serializeRailTransaction,
} from "../../../../server/rails";

export const Route = createFileRoute("/api/v1/rails/transactions")({
	server: {
		handlers: {
			GET: async ({ request }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const url = new URL(request.url);
				const status = url.searchParams.get("status");
				if (status !== null && !isRailStatus(status)) {
					return apiError(
						"`status` must be one of pending, settled, failed, refunded.",
						400,
					);
				}
				const page = paginationParams(url);
				if (page instanceof Response) return page;
				const rows = await listRailTransactions({
					userId: caller.userId,
					status: status === null ? null : status,
					limit: page.limit,
					offset: page.offset,
				});
				return json({
					items: rows.map((row) =>
						serializeRailTransaction(row, caller.userId),
					),
				});
			},
			POST: async ({ request }) => {
				const caller = await authenticate(request, "wallet:pay");
				if (caller instanceof Response) return caller;
				return withIdempotency(
					request,
					{
						userId: caller.userId,
						endpoint: "POST /api/v1/rails/transactions",
					},
					async () => {
						let body: unknown;
						try {
							body = await request.json();
						} catch {
							return apiError("Body must be JSON.", 400);
						}
						try {
							const row = await createRailTransaction({
								userId: caller.userId,
								plan: caller.plan,
								body,
							});
							return json(serializeRailTransaction(row, caller.userId), 201);
						} catch (error) {
							if (error instanceof RailError) {
								return apiError(error.message, error.status);
							}
							console.error(
								JSON.stringify({
									level: "error",
									msg: "rail_create_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
							return apiError("Could not create the rail transaction.", 500);
						}
					},
				);
			},
		},
	},
});
