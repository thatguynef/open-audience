import {
  callTool,
  listTools,
  type ToolCallResponse,
} from "@every-app/sdk/testing";
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import { testDatabase, type TestDatabase } from "@/test/database";
import xProfile from "./server/fixtures/x-profile.json";
import xTweets from "./server/fixtures/x-tweets.json";

// The tools called the way the Gateway calls them for an AI client, over
// Miniflare's D1 with the app's migration. Reads go to fixtures, counted.
const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));
const source = vi.hoisted(() => ({ calls: [] as string[], status: 200 }));
vi.mock("@/server/gateway", () => ({
  openSource: async () => ({
    fetch: async (input: RequestInfo | URL) => {
      const { pathname } = new URL(String(input));
      source.calls.push(pathname);
      if (source.status !== 200)
        return new Response("{}", { status: source.status });
      const body = pathname.endsWith("profile")
        ? xProfile
        : pathname.endsWith("tweet-replies")
          ? { data: { timeline: [], next_cursor: null } }
          : xTweets;
      return new Response(JSON.stringify(body), { status: 200 });
    },
  }),
}));

const { tools } = await import("./tools");
const projects = await import("./server/projects");

let dispose: (() => Promise<void>) | undefined;
beforeAll(async () => {
  let db: TestDatabase;
  ({ db, dispose } = await testDatabase());
  testDb.current = db;
});
afterAll(() => dispose?.());
beforeEach(() => {
  source.calls = [];
  source.status = 200;
});

const asUser = (orgId: string) => ({ user: { id: `${orgId}-user`, orgId } });

type ToolText = { result?: { isError?: boolean; content: { text: string }[] } };

/** A successful call's answer, parsed. */
function answer(response: ToolCallResponse) {
  const { result } = response as ToolText;
  expect(result && !result.isError, JSON.stringify(response)).toBe(true);
  return JSON.parse(result!.content[0]!.text) as Record<string, unknown> &
    unknown[];
}

/** A refused call's message, the way the model reads it. */
const failure = (response: ToolCallResponse) => {
  const { result } = response as ToolText;
  return result?.isError ? result.content[0]!.text : null;
};

describe("tools", () => {
  it("lists each tool with its risk", async () => {
    const { tools: listed } = await listTools(tools);
    expect(listed.map(({ name, risk }) => [name, risk])).toEqual([
      ["account_history", "read"],
      ["add_profile", "write"],
      ["compare_competitors", "read"],
      ["list_projects", "read"],
      ["project_accounts", "read"],
      ["refresh_profile", "write"],
      ["remove_profile", "write"],
      ["top_posts", "read"],
    ]);
  });

  it("adds, reads, shows and removes accounts in a project", async () => {
    const org = asUser("org-t");
    const project = await projects.createProject("org-t", {
      name: "Routeloop",
    });
    expect(answer(await callTool(tools, "list_projects", {}, org))).toEqual([
      { id: project.id, name: "Routeloop", website: null },
    ]);

    const added = answer(
      await callTool(
        tools,
        "add_profile",
        { projectId: project.id, platform: "x", handle: "@routeloop" },
        org,
      ),
    );
    expect(added).toMatchObject({
      added: true,
      readError: null,
      profile: { handle: "routeloop" },
    });
    expect(source.calls).toEqual([
      "/call/getxapi.x.user.profile",
      "/call/getxapi.x.user.posts",
      "/call/tikhub.x.twitter-web-fetch-user-tweet-replies",
    ]);
    const profileId = (added.profile as { id: string }).id;

    // Asking again reads nothing: the account is there, and today's read is spent.
    const again = answer(
      await callTool(
        tools,
        "add_profile",
        { projectId: project.id, platform: "x", handle: "routeloop" },
        org,
      ),
    );
    expect(again).toMatchObject({
      added: false,
      read: null,
      profile: { id: profileId },
    });
    expect(
      answer(await callTool(tools, "refresh_profile", { profileId }, org)),
    ).toMatchObject({
      ok: true,
      skipped: expect.stringMatching(/Already read or tried today/),
    });
    expect(source.calls).toHaveLength(3);

    const rival = answer(
      await callTool(
        tools,
        "add_profile",
        {
          projectId: project.id,
          platform: "x",
          handle: "stridemap",
          competitor: "Stridemap",
        },
        org,
      ),
    );
    expect(rival).toMatchObject({ added: true });

    const accounts = answer(
      await callTool(
        tools,
        "project_accounts",
        { projectId: project.id, days: 7 },
        org,
      ),
    );
    expect(accounts.accounts).toEqual([
      expect.objectContaining({
        id: profileId,
        handle: "routeloop",
        followers: 377608,
        url: "https://x.com/routeloop",
      }),
    ]);
    const compared = answer(
      await callTool(
        tools,
        "compare_competitors",
        { projectId: project.id },
        org,
      ),
    );
    expect(
      (compared.brands as { name: string; isOwn: boolean }[]).map(
        ({ name, isOwn }) => [name, isOwn],
      ),
    ).toEqual([
      ["Routeloop", true],
      ["Stridemap", false],
    ]);
    expect(
      answer(
        await callTool(tools, "top_posts", { projectId: project.id }, org),
      ),
    ).toEqual([]);
    expect(
      answer(await callTool(tools, "account_history", { profileId }, org)),
    ).toMatchObject({
      account: { id: profileId, followers: 377608 },
      followers: [{ value: 377608 }],
    });

    expect(
      answer(await callTool(tools, "remove_profile", { profileId }, org)),
    ).toEqual({ removed: profileId });
    expect(
      failure(await callTool(tools, "account_history", { profileId }, org)),
    ).toMatch(/^No account with that id/);
  });

  it("reads an account on refresh_profile, once a day", async () => {
    const org = asUser("org-refresh");
    const project = await projects.createProject("org-refresh", { name: "P" });
    const [profile] = await projects.addAccounts("org-refresh", {
      projectId: project.id,
      handles: { x: "fresh" },
    });
    const first = answer(
      await callTool(tools, "refresh_profile", { profileId: profile!.id }, org),
    );
    expect(first).toMatchObject({ ok: true, posts: 1 });
    expect(source.calls).toHaveLength(3);
    expect(
      answer(
        await callTool(
          tools,
          "refresh_profile",
          { profileId: profile!.id },
          org,
        ),
      ),
    ).toMatchObject({
      ok: true,
      skipped: expect.stringMatching(/Already read/),
    });
    expect(source.calls).toHaveLength(3);
  });

  it("keeps an account the platform says doesn't exist, paused, and says so", async () => {
    const org = asUser("org-missing");
    const project = await projects.createProject("org-missing", { name: "P" });
    source.status = 404;
    const added = answer(
      await callTool(
        tools,
        "add_profile",
        { projectId: project.id, platform: "tiktok", handle: "nobody" },
        org,
      ),
    );
    expect(added.readError).toMatch(/doesn't exist|not found/i);
    expect(source.calls).toEqual(["/call/scrapecreators/v1/tiktok/profile"]);
    const [account] = answer(
      await callTool(tools, "project_accounts", { projectId: project.id }, org),
    ).accounts as { lastError: string | null }[];
    expect(account!.lastError).toMatch(/doesn't exist|not found/i);
  });

  it("keeps each organization's projects and accounts to itself", async () => {
    const project = await projects.createProject("org-a", { name: "Mine" });
    const [profile] = await projects.addAccounts("org-a", {
      projectId: project.id,
      handles: { x: "brand" },
    });
    const other = asUser("org-b");
    expect(answer(await callTool(tools, "list_projects", {}, other))).toEqual(
      [],
    );
    for (const name of [
      "project_accounts",
      "compare_competitors",
      "top_posts",
    ]) {
      expect(
        failure(await callTool(tools, name, { projectId: project.id }, other)),
        name,
      ).toMatch(/^No project with that id/);
    }
    expect(
      failure(
        await callTool(
          tools,
          "add_profile",
          { projectId: project.id, platform: "tiktok", handle: "x" },
          other,
        ),
      ),
    ).toMatch(/^No project with that id/);
    for (const name of [
      "account_history",
      "refresh_profile",
      "remove_profile",
    ]) {
      expect(
        failure(await callTool(tools, name, { profileId: profile!.id }, other)),
        name,
      ).toMatch(/^No account with that id/);
    }
    expect(source.calls).toEqual([]);
  });

  it("refuses a write with an argument it doesn't know, and writes nothing", async () => {
    const org = asUser("org-x");
    const project = await projects.createProject("org-x", {
      name: "Routeloop",
    });
    const response = await callTool(
      tools,
      "add_profile",
      {
        projectId: project.id,
        platform: "x",
        handle: "routeloop",
        competitorName: "Stridemap",
      },
      org,
    );
    expect(failure(response) ?? JSON.stringify(response)).toMatch(
      /competitorName/,
    );
    expect(source.calls).toEqual([]);
    expect(
      answer(
        await callTool(
          tools,
          "project_accounts",
          { projectId: project.id },
          org,
        ),
      ).accounts,
    ).toEqual([]);
  });

  it("refuses a write from a read-only connection", async () => {
    const response = await callTool(
      tools,
      "remove_profile",
      { profileId: crypto.randomUUID() },
      { scopes: ["mcp:read"] },
    );
    expect(response).toMatchObject({ error: { code: "forbidden" } });
  });
});
