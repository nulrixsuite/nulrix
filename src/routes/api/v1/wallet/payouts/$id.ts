import { createFileRoute } from "@tanstack/react-router";
import { and, eq } from "drizzle-orm";
import { apiError, authenticate, json } from "../../../../../server/api-auth";
import { db } from "../../../../../server/db";
import { serializePayout } from "../../../../../server/payouts";
import { payout } from "../../../../../server/schema";

export const Route = createFileRoute("/api/v1/wallet/payouts/$id")({
	server: {
		handlers: {
			GET: async ({ request, params }) => {
				const caller = await authenticate(request, "wallet:manage");
				if (caller instanceof Response) return caller;
				const [row] = await db
					.select()
					.from(payout)
					.where(
						and(eq(payout.id, params.id), eq(payout.userId, caller.userId)),
					)
					.limit(1);
				if (!row) return apiError("Payout not found.", 404);
				return json(serializePayout(row));
			},
		},
	},
});
