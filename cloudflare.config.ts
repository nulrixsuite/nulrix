import { bindings, defineConfig } from "cf/config";

export default defineConfig({
	worker: {
		name: "app",
		compatibilityDate: "2026-12-13",
		compatibilityFlags: ["nodejs_compat"],
		observability: { enabled: true },
		entrypoint: "@tanstack/react-start/server-entry",
		env: {
			API_RATE_LIMITER: bindings.rateLimit({
				namespace: "1201",
				simple: { limit: 120, period: 60 },
			}),
			BETTER_AUTH_URL: bindings.text("https://app.nulrix.workers.dev"),
			BETTER_AUTH_SECRET: bindings.secret(),
			TURSO_DATABSE_URI: bindings.secret(),
			TURSO_DATABASE_TOKEN: bindings.secret(),
			NOWPAYMENTS_API: bindings.secret(),
			NOWPAYMENTS_IPN: bindings.secret(),
			NULRIX_MEK: bindings.secret(),
		},
	},
});
