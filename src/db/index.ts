import { drizzle, type DrizzleD1Database } from "drizzle-orm/d1";
import { env } from "cloudflare:workers";
import * as schema from "./schema";

// Typed by hand: Env is inferred from the Worker, whose tools return what these queries return.
export const db: DrizzleD1Database<typeof schema> = drizzle(env.DB, { schema });
