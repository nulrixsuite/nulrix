import { createFileRoute } from "@tanstack/react-router";
import { sql } from "drizzle-orm";
import { apiError, json } from "../../server/api-auth";
import { db } from "../../server/db";

export const Route = createFileRoute("/api/health")({
	server: {
		handlers: {
			GET: async () => {
				try {
					await db.run(sql`select 1`);
				} catch {
					return apiError("Database unavailable.", 503);
				}
				return json({
					ok: true,
					database: "up",
					time: new Date().toISOString(),
				});
			},
		},
	},
});
