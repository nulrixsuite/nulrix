import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "app",
		compatibilityDate: "2026-12-13",
		compatibilityFlags: ["nodejs_compat"],
		observability: { enabled: true },
		entrypoint: "@tanstack/react-start/server-entry",
		env: {
			API_RATE_LIMITER_FREE: bindings.rateLimit({
				namespace: "1201",
				simple: { limit: 120, period: 60 },
			}),
			API_RATE_LIMITER_DEVELOPER: bindings.rateLimit({
				namespace: "1202",
				simple: { limit: 600, period: 60 },
			}),
			API_RATE_LIMITER_TEAM: bindings.rateLimit({
				namespace: "1203",
				simple: { limit: 3000, period: 60 },
			}),
			BETTER_AUTH_URL: bindings.text("https://app.nulrix.workers.dev"),
			BETTER_AUTH_SECRET: bindings.secret(),
			TURSO_DATABSE_URI: bindings.secret(),
			TURSO_DATABASE_TOKEN: bindings.secret(),
			NOWPAYMENTS_API: bindings.secret(),
			NOWPAYMENTS_IPN: bindings.secret(),
			NULRIX_MEK: bindings.secret(),
			GOOGLE_REDIRECT_URI: bindings.secret(),
			GOOGLE_CLIENT_ID: bindings.secret(),
			GOOGLE_CLIENT_SECRET: bindings.secret(),
			GITHUB_REDIRECT_URI: bindings.secret(),
			GITHUB_CLIENT_ID: bindings.secret(),
			GITHUB_CLIENT_SECRET: bindings.secret(),
			AGENTID_CLIENT: bindings.secret(),
			AGENTID_SECRET: bindings.secret(),
		},
	},
});
