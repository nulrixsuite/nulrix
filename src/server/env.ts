try {
	process.loadEnvFile(".env");
} catch {
	// .env is optional; production supplies real environment variables.
}

export const env = {
	betterAuthSecret: process.env.BETTER_AUTH_SECRET ?? "",
	betterAuthUrl: process.env.BETTER_AUTH_URL ?? "http://localhost:3006",
	databaseUrl:
		process.env.TURSO_DATABSE_URI ??
		process.env.DATABASE_URL ??
		"file:.data/nulrix.db",
	databaseAuthToken:
		process.env.TURSO_DATABASE_TOKEN ?? process.env.DATABASE_AUTH_TOKEN,
	nowPaymentsApi: process.env.NOWPAYMENTS_API ?? "",
	nowPaymentsIpn: process.env.NOWPAYMENTS_IPN ?? "",
	googleClientId: process.env.GOOGLE_CLIENT_ID ?? "",
	googleClientSecret: process.env.GOOGLE_CLIENT_SECRET ?? "",
	googleRedirectUri: process.env.GOOGLE_REDIRECT_URI ?? "",
	githubClientId: process.env.GITHUB_CLIENT_ID ?? "",
	githubClientSecret: process.env.GITHUB_CLIENT_SECRET ?? "",
	githubRedirectUri: process.env.GITHUB_REDIRECT_URI ?? "",
	agentIdClientId:
		process.env.AGENTID_CLIENT ?? process.env.AGENTID_CLIENT_ID ?? "",
	agentIdClientSecret:
		process.env.AGENTID_SECRET ?? process.env.AGENTID_CLIENT_SECRET ?? "",
	nulrixMek: process.env.NULRIX_MEK ?? "",
	isProduction: process.env.NODE_ENV === "production",
};

export function authSecret(): string {
	if (!env.betterAuthSecret) {
		throw new Error(
			"Missing BETTER_AUTH_SECRET. Copy .env.example to .env and fill it in.",
		);
	}
	if (env.betterAuthSecret.length < 32) {
		throw new Error("BETTER_AUTH_SECRET must be at least 32 characters.");
	}
	return env.betterAuthSecret;
}
