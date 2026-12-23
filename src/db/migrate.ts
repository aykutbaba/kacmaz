import { migrate } from "drizzle-orm/node-postgres/migrator";
import { db } from ".";

/** Creates the tables on first start, so a fresh database needs no manual step. */
export const ensureSchema = () => migrate(db, { migrationsFolder: "drizzle" });
