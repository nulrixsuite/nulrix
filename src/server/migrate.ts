import { migrate } from "drizzle-orm/libsql/migrator";
import { client, db } from "./db";

await migrate(db, { migrationsFolder: "drizzle" });
client.close();
console.log("Database migrations applied.");
