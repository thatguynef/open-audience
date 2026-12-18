import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq, sql } from "drizzle-orm";
import type { SQLiteTable } from "drizzle-orm/sqlite-core";
import { testDatabase, type TestDatabase } from "@/test/database";
import * as schema from "./schema";

let db: TestDatabase;
let dispose: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, dispose } = await testDatabase());
});
afterAll(() => dispose?.());

const count = async (table: SQLiteTable) =>
  (await db.select({ n: sql<number>`count(*)` }).from(table))[0]!.n;

describe("schema", () => {
  it("deletes a project's accounts, competitors and history with it, and nothing else", async () => {
    const [kept, gone] = ["kept", "gone"].map((name) => ({
      id: crypto.randomUUID(),
      orgId: "org",
      name,
    }));
    await db.insert(schema.projects).values([kept!, gone!]);
    const competitorId = crypto.randomUUID();
    await db.insert(schema.competitors).values({
      id: competitorId,
      orgId: "org",
      projectId: gone!.id,
      name: "Rival",
    });
    const profile = (
      projectId: string,
      handle: string,
      competitor: string | null = null,
    ) => ({
      id: crypto.randomUUID(),
      orgId: "org",
      projectId,
      competitorId: competitor,
      platform: "x" as const,
      handle,
    });
    const own = profile(gone!.id, "own");
    const rival = profile(gone!.id, "rival", competitorId);
    const other = profile(kept!.id, "other");
    await db.insert(schema.profiles).values([own, rival, other]);
    for (const { id } of [own, rival, other]) {
      await db.insert(schema.profileSnapshots).values({
        profileId: id,
        date: "2026-12-11",
        followers: 1,
        postsRead: true,
      });
      await db.insert(schema.posts).values({
        profileId: id,
        postId: "p",
        url: "https://x.com/a/status/1",
      });
      await db
        .insert(schema.postSnapshots)
        .values({ profileId: id, postId: "p", date: "2026-12-11", likes: 1 });
    }

    await db.delete(schema.projects).where(eq(schema.projects.id, gone!.id));

    expect(
      await db.select({ id: schema.profiles.id }).from(schema.profiles),
    ).toEqual([{ id: other.id }]);
    expect(await count(schema.competitors)).toBe(0);
    for (const table of [
      schema.profileSnapshots,
      schema.posts,
      schema.postSnapshots,
    ]) {
      expect(await count(table)).toBe(1);
    }
  });

  it("refuses an account without a project and a reading that doesn't say whether posts were read", async () => {
    const refusal = (query: Promise<unknown>) =>
      query.then(
        () => null,
        (error: Error) => String(error.cause),
      );
    expect(
      await refusal(
        db.run(
          sql`INSERT INTO profiles (id, org_id, platform, handle) VALUES ('a', 'org', 'x', 'nobody')`,
        ),
      ),
    ).toMatch(/NOT NULL constraint failed: profiles.project_id/);
    expect(
      await refusal(
        db.run(
          sql`INSERT INTO profile_snapshots (profile_id, date, followers) VALUES ('a', '2026-12-11', 1)`,
        ),
      ),
    ).toMatch(/NOT NULL constraint failed: profile_snapshots.posts_read/);
  });
});
