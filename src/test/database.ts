import { fileURLToPath } from "node:url";
import { drizzle } from "drizzle-orm/d1";
import { migrate } from "drizzle-orm/d1/migrator";
import { Miniflare, convertV4MiniflareOptions } from "miniflare";
import * as schema from "@/db/schema";

/**
 * A fresh local D1 with the app's migrations: the engine the Worker runs on,
 * so a query SQLite accepts but D1 refuses fails here too. Dispose it in afterAll.
 */
export async function testDatabase() {
  const miniflare = new Miniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: "export default {}",
      d1Databases: { DB: "test" },
    }),
  );
  const db = drizzle(await miniflare.getD1Database("DB"), { schema });
  await migrate(db, {
    migrationsFolder: fileURLToPath(new URL("../../drizzle", import.meta.url)),
  });
  return { db, dispose: () => miniflare.dispose() };
}

export type TestDatabase = Awaited<ReturnType<typeof testDatabase>>["db"];
