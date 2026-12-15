import { agentid } from "@agentmail/agentid-better-auth";
import { passkey } from "@better-auth/passkey";
import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { genericOAuth } from "better-auth/plugins";
import { db } from "./db";
import { authSecret, env } from "./env";
import { ensureNostrIdentity } from "./nostr/identity";
import { ensureMasterWallet } from "./nostr/wallet";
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
		emailAndPassword: { enabled: false },
		socialProviders: {
			...(env.googleClientId && env.googleClientSecret
				? {
						google: {
							clientId: env.googleClientId,
							clientSecret: env.googleClientSecret,
							redirectURI: env.googleRedirectUri || undefined,
						},
					}
				: {}),
			...(env.githubClientId && env.githubClientSecret
				? {
						github: {
							clientId: env.githubClientId,
							clientSecret: env.githubClientSecret,
							redirectURI: env.githubRedirectUri || undefined,
						},
					}
				: {}),
		},
		user: {
			additionalFields: {
				npub: { type: "string", required: false, input: true },
			},
		},
		databaseHooks: {
			user: {
				create: {
					after: async (createdUser) => {
						try {
							await ensureNostrIdentity(createdUser.id);
							await ensureMasterWallet(createdUser.id);
						} catch (error) {
							console.error(
								JSON.stringify({
									level: "error",
									msg: "identity_provision_failed",
									error: error instanceof Error ? error.message : String(error),
								}),
							);
						}
					},
				},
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
				"/passkey/verify-authentication": { window: 60, max: 20 },
			},
		},
		plugins: [
			passkey({
				rpID: host.hostname,
				rpName: "Nulrix",
				origin: host.origin,
			}),
			genericOAuth({
				config:
					env.agentIdClientId && env.agentIdClientSecret
						? [
								agentid({
									clientId: env.agentIdClientId,
									clientSecret: env.agentIdClientSecret,
								}),
							]
						: [],
			}),
		],
		trustedOrigins: env.isProduction
			? [env.betterAuthUrl]
			: [
					env.betterAuthUrl,
					"http://localhost:3006",
					"http://localhost:3100",
					"http://localhost:5173",
					"http://127.0.0.1:3006",
					"http://127.0.0.1:3100",
					"http://127.0.0.1:5173",
				],
	});
}

export function getAuth() {
	if (!instance) {
		instance = createAuth();
	}
	return instance;
}
