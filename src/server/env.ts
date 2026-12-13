try {
	process.loadEnvFile(".env");
} catch {
	// .env is optional; production supplies real environment variables.
}

export const env = {
	betterAuthSecret: process.env.BETTER_AUTH_SECRET ?? "",
	betterAuthUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3000",
	databaseUrl: process.env.DATABASE_URL ?? "file:.data/nulrix.db",
	databaseAuthToken: process.env.DATABASE_AUTH_TOKEN,
	isProduction: process.env.NODE_ENV === "production",
};

export function authSecret(): string {
	if (env.betterAuthSecret) return env.betterAuthSecret;
	throw new Error(
		"Missing BETTER_AUTH_SECRET. Copy .env.example to .env and fill it in.",
	);
}
