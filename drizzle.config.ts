import { defineConfig } from "drizzle-kit";

try {
	process.loadEnvFile(".env");
} catch {
	// Optional outside local development.
}

export default defineConfig({
	dialect: "turso",
	schema: "./src/server/schema.ts",
	out: "./drizzle",
	dbCredentials: {
		url:
			process.env.TURSO_DATABSE_URI ??
			process.env.DATABASE_URL ??
			"file:.data/nulrix.db",
		authToken:
			process.env.TURSO_DATABASE_TOKEN ?? process.env.DATABASE_AUTH_TOKEN,
	},
});
