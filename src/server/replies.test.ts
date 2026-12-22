import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import * as schema from "@/db/schema";
import { testDatabase, type TestDatabase } from "@/test/database";
import { xReplies, type Source } from "./scrape";
import xProfile from "./fixtures/x-profile.json";
import xRepliesBody from "./fixtures/x-replies.json";

const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));

const projects = await import("./projects");
const { readMany, readHistory } = await import("./snapshot");
const tabs = await import("./tabs");

let db: TestDatabase;
let dispose: (() => Promise<void>) | undefined;
beforeAll(async () => {
  ({ db, dispose } = await testDatabase());
  testDb.current = db;
});
afterAll(() => dispose?.());

const HOUR = 3_600_000;
const REPLIES_PATH = "/call/tikhub.x.twitter-web-fetch-user-tweet-replies";

it("keeps the account's own replies to other people's posts, not its own thread", () => {
  expect(xReplies(xRepliesBody, "routeloop")).toEqual({
    replies: [
      {
        replyId: "1900000000000000006",
        conversationId: "1900000000000000005",
        publishedAt: "2026-12-17T12:07:22.000Z",
      },
    ],
    oldest: "2026-12-17T12:07:22.000Z",
  });
});

it("dates a page by the account's replies, not an old post of its own shown above one", () => {
  const tweet = (id: string, at: string, replyTo?: string) => ({
    tweet_id: id,
    created_at: at,
    conversation_id: "1",
    in_reply_to_status_id_str: replyTo,
    author: { screen_name: "routeloop" },
  });
  const body = {
    data: {
      timeline: [
        tweet("1", "Mon Sep 01 10:00:00 +0000 2026"),
        {
          ...tweet("2", "Fri Dec 18 09:00:00 +0000 2026", "1"),
          author: { screen_name: "cyclist" },
        },
        tweet("3", "Fri Dec 18 10:00:00 +0000 2026", "2"),
      ],
    },
  };
  expect(xReplies(body, "routeloop")?.oldest).toBe("2026-12-18T10:00:00.000Z");
});

describe("X replies", () => {
  /**
   * An X account with one post, and a reply every 12 hours back from
   * `clock.latest`, 20 a page, with one more reply in a thread under its post.
   */
  const treg = (clock: { latest: Date }) => {
    const cursors: string[] = [];
    const fetcher: typeof fetch = async (input) => {
      const url = new URL(String(input));
      const respond = (body: unknown) =>
        new Response(JSON.stringify(body), { status: 200 });
      if (url.pathname.endsWith("profile")) return respond(xProfile);
      const latest = clock.latest.getTime();
      if (url.pathname !== REPLIES_PATH)
        return respond({
          tweets: [
            {
              id: "own-post",
              createdAt: new Date(latest - 3 * HOUR).toISOString(),
            },
          ],
          has_more: false,
        });
      cursors.push(url.searchParams.get("cursor") ?? "newest");
      const page = Number(url.searchParams.get("cursor") ?? 0);
      const reply = (i: number) => ({
        tweet_id: `reply-${latest - i * 12 * HOUR}`,
        created_at: new Date(latest - i * 12 * HOUR).toUTCString(),
        in_reply_to_status_id_str: `other-${i}`,
        conversation_id: `other-${i}`,
        author: { screen_name: "routeloop" },
      });
      const timeline = Array.from({ length: 20 }, (_, i) =>
        reply(page * 20 + i),
      );
      if (!page)
        timeline.unshift({
          ...reply(0),
          tweet_id: "in-own-thread",
          in_reply_to_status_id_str: "own-post",
          conversation_id: "own-post",
        });
      return respond({ data: { timeline, next_cursor: String(page + 1) } });
    };
    return { cursors, fetcher };
  };
  const account = async (orgId: string) => {
    const project = await projects.createProject(orgId, { name: "Replies" });
    const [profile] = await projects.addAccounts(orgId, {
      projectId: project.id,
      handles: { x: "routeloop" },
    });
    return profile!.id;
  };
  const counts = async (orgId: string, id: string, days: 7 | 30, now: Date) =>
    (await tabs.accountPage(orgId, { profileId: id, days }, now)).replies;

  it("reads 90 days back first, then only back to the last read, and counts replies by period", async () => {
    const orgId = "org-replies";
    const id = await account(orgId);
    const clock = { latest: new Date("2026-12-15T06:00:00Z") };
    const { cursors, fetcher } = treg(clock);
    const read = (now: Date) =>
      readMany(async () => ({ fetch: fetcher }) as Source, orgId, [id], {
        clock: () => now,
      });

    await read(clock.latest);
    // A reply every 12 hours: page 9 reaches back past 90 days.
    expect(cursors).toEqual([
      "newest",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
    ]);
    const [profile] = await db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.id, id));
    expect(profile).toMatchObject({
      repliesReadAt: "2026-12-15T06:00:00.000Z",
      repliesFrom: "2026-09-16T06:00:00.000Z",
      repliesCursor: null,
    });
    // Dec 9 to 15: replies 0 to 12; the one under its own post isn't counted.
    expect(await counts(orgId, id, 7, clock.latest)).toEqual({
      current: 13,
      previous: 14,
      perDay: 13 / 7,
    });
    // The same counts on the Competition tab, by account.
    const [profile2] = await db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.id, id));
    const competition = await tabs.competitionTab(
      orgId,
      { projectId: profile2!.projectId, days: 7 },
      clock.latest,
    );
    expect(competition.brands[0]!.accounts[0]!.replies).toEqual({
      current: 13,
      previous: 14,
      perDay: 13 / 7,
    });

    cursors.length = 0;
    clock.latest = new Date("2026-12-16T06:00:00Z");
    await read(clock.latest);
    // The newest page reaches back to the last read.
    expect(cursors).toEqual(["newest"]);
    expect(await counts(orgId, id, 7, clock.latest)).toMatchObject({
      current: 13,
    });
    // Unread for ten days: the week isn't known.
    expect(
      await counts(orgId, id, 7, new Date("2026-12-26T06:00:00Z")),
    ).toMatchObject({ current: null });
  });

  it("reads the replies a first read left in its workflow, right after it", async () => {
    const orgId = "org-replies-workflow";
    const id = await account(orgId);
    const now = new Date("2026-12-15T06:00:00Z");
    const { cursors, fetcher } = treg({ latest: now });
    let down = true;
    const flaky: typeof fetch = async (input, init) => {
      const url = new URL(String(input));
      if (down && url.searchParams.get("cursor") === "1")
        return new Response("down", { status: 503 });
      return fetcher(input, init);
    };
    const open = async () => ({ fetch: flaky }) as Source;
    await readMany(open, orgId, [id], { clock: () => now });
    const left = async () =>
      (
        await db
          .select()
          .from(schema.profiles)
          .where(eq(schema.profiles.id, id))
      )[0]!;
    expect((await left()).repliesCursor).toBe("1");
    expect(await counts(orgId, id, 30, now)).toMatchObject({ current: null });

    // Still down: tried again in a later step, at no cost to the day's budget.
    const budget = async () =>
      (
        await db
          .select()
          .from(schema.orgSettings)
          .where(eq(schema.orgSettings.orgId, orgId))
      )[0]!.requests;
    const before = await budget();
    expect(
      await readHistory(open, orgId, id, { clock: () => now }),
    ).toMatchObject({ state: "retry" });
    expect(await budget()).toBe(before);

    down = false;
    cursors.length = 0;
    let step;
    do step = await readHistory(open, orgId, id, { clock: () => now });
    while (step.state === "more");
    expect(step.state).toBe("done");
    expect(cursors).toEqual(["1", "2", "3", "4", "5", "6", "7", "8", "9"]);
    expect(await left()).toMatchObject({
      repliesCursor: null,
      repliesFrom: "2026-09-16T06:00:00.000Z",
      backfillAt: null,
    });
    expect(await counts(orgId, id, 30, now)).toMatchObject({
      current: expect.any(Number),
    });
  });

  it("stops older replies at the handle's cost cap and counts only periods read back to", async () => {
    const orgId = "org-replies-cap";
    const id = await account(orgId);
    await db.insert(schema.handleHistory).values({
      orgId,
      platform: "x",
      handle: "routeloop",
      replyPages: 99,
    });
    const now = new Date("2026-12-15T06:00:00Z");
    const { cursors, fetcher } = treg({ latest: now });
    await readMany(async () => ({ fetch: fetcher }) as Source, orgId, [id], {
      clock: () => now,
    });
    expect(cursors).toEqual(["newest", "1"]);
    const [profile] = await db
      .select()
      .from(schema.profiles)
      .where(eq(schema.profiles.id, id));
    expect(profile!.repliesCursor).toBe("2");
    // Read back to Nov 25: a week is known, a month isn't.
    expect(await counts(orgId, id, 7, now)).toMatchObject({ current: 13 });
    expect(await counts(orgId, id, 30, now)).toEqual({
      current: null,
      previous: null,
      perDay: null,
    });
  });

  it("pages no further for an account that doesn't reply to others", async () => {
    const orgId = "org-replies-quiet";
    const id = await account(orgId);
    const now = new Date("2026-12-15T06:00:00Z");
    const pages: string[] = [];
    // Its own posts only, one a week, with a cursor on every page.
    const fetcher: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("profile"))
        return new Response(JSON.stringify(xProfile), { status: 200 });
      if (url.pathname !== REPLIES_PATH)
        return new Response(JSON.stringify({ tweets: [], has_more: false }));
      const page = Number(url.searchParams.get("cursor") ?? 0);
      pages.push(String(page));
      const timeline = Array.from({ length: 20 }, (_, i) => ({
        tweet_id: `post-${page * 20 + i}`,
        created_at: new Date(
          now.getTime() - (page * 20 + i) * 7 * 24 * HOUR,
        ).toUTCString(),
        in_reply_to_status_id_str: null,
        conversation_id: `post-${page * 20 + i}`,
        author: { screen_name: "routeloop" },
      }));
      return new Response(
        JSON.stringify({ data: { timeline, next_cursor: String(page + 1) } }),
      );
    };
    await readMany(async () => ({ fetch: fetcher }) as Source, orgId, [id], {
      clock: () => now,
    });
    expect(pages).toEqual(["0"]);
    expect(await counts(orgId, id, 30, now)).toEqual({
      current: 0,
      previous: 0,
      perDay: 0,
    });
  });

  it("shows no replies on other platforms", async () => {
    const orgId = "org-replies-ig";
    const project = await projects.createProject(orgId, { name: "IG" });
    const [profile] = await projects.addAccounts(orgId, {
      projectId: project.id,
      handles: { instagram: "routeloop" },
    });
    expect(
      await counts(orgId, profile!.id, 7, new Date("2026-12-15T06:00:00Z")),
    ).toBeNull();
  });
});
