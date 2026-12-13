import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { db } from "./db";
import { authSecret, env } from "./env";
import { schema } from "./schema";

let instance: ReturnType<typeof createAuth> | null = null;

function createAuth() {
	const host = new URL(env.betterAuthUrl);
	if (
		env.isProduction &&
		host.protocol !== "https:" &&
		host.hostname !== "localhost" &&
		host.hostname !== "127.0.0.1"
	) {
		throw new Error("BETTER_AUTH_URL must use https in production.");
	}
	return betterAuth({
		appName: "Nulrix",
		baseURL: env.betterAuthUrl,
		secret: authSecret(),
		database: drizzleAdapter(db, { provider: "sqlite", schema }),
		emailAndPassword: { enabled: true },
		user: {
			additionalFields: {
				npub: { type: "string", required: false, input: true },
			},
		},
		session: {
			expiresIn: 60 * 60 * 24 * 30,
			updateAge: 60 * 60 * 8,
			cookieCache: { enabled: true, maxAge: 60 * 5 },
		},
		rateLimit: {
			enabled: env.isProduction,
			window: 60,
			max: 100,
			customRules: {
				"/sign-in/email": { window: 60, max: 10 },
				"/sign-up/email": { window: 60, max: 5 },
				"/passkey/verify-authentication": { window: 60, max: 20 },
			},
		},
		plugins: [
			passkey({
				rpID: host.hostname,
				rpName: "Nulrix",
				origin: host.origin,
			}),
		],
		trustedOrigins: [
			env.betterAuthUrl,
			"http://localhost:3000",
			"http://localhost:5173",
		],
	});
}

export function getAuth() {
	if (!instance) {
		instance = createAuth();
	}
	return instance;
}
