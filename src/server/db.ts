import { drizzle } from "drizzle-orm/libsql";
import { env } from "./env";
import { schema } from "./schema";

const localPath = env.databaseUrl.startsWith("file:")
	? env.databaseUrl.slice("file:".length).split("?")[0]
	: null;

if (localPath?.includes("/")) {
	const { mkdirSync } = await import("node:fs");
	const dir = localPath.slice(0, localPath.lastIndexOf("/"));
	mkdirSync(dir, { recursive: true });
}

const { createClient } = env.databaseUrl.startsWith("file:")
	? await import("@libsql/client")
	: await import("@libsql/client/web");

export const client = createClient({
	url: env.databaseUrl,
	authToken: env.databaseAuthToken,
});

export const db = drizzle(client, { schema });
