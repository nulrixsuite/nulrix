import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { createClient } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { env } from "./env";
import { schema } from "./schema";

function localDatabasePath(url: string): string | null {
	if (!url.startsWith("file:")) return null;
	return url.slice("file:".length).split("?")[0];
}

const localPath = localDatabasePath(env.databaseUrl);
if (localPath?.includes("/")) {
	mkdirSync(dirname(localPath), { recursive: true });
}

const client = createClient({
	url: env.databaseUrl,
	authToken: env.databaseAuthToken,
});

export const db = drizzle(client, { schema });
export { client };
