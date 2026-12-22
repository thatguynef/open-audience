// The demo's numbers: made-up accounts in a local database, read through the
// app's own src/server/tabs.ts, so every page agrees with itself and with the
// app. Run `pnpm demo:data` in site/ after changing this file or tabs.ts.
import { writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { expect, it, vi } from "vitest";
import * as schema from "@/db/schema";
import { PERIODS } from "@/lib/periods";
import type { Platform } from "@/lib/platforms";
import { testDatabase, type TestDatabase } from "@/test/database";

const testDb = vi.hoisted(() => ({ current: null as unknown }));
vi.mock("@/db", () => ({
  get db() {
    return testDb.current;
  },
}));

const NOW = new Date("2026-12-10T09:41:00Z");
const READ_AT = "2026-12-10T06:01:12.000Z";
const ORG = "demo";
const HISTORY_DAYS = 185;
const DAY = 86_400_000;

/** The same numbers on every run. */
function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

interface Post {
  text: string;
  daysAgo: number;
  views: number;
}

interface Account {
  platform: Platform;
  handle: string;
  followers: number;
  /** Followers gained in the last 30 days and the 30 before. */
  gained: [number, number];
  posts: [number, number];
  /** Views of all posts in each of the two periods; null where the platform gives none. */
  views: [number, number] | null;
  engagement: [number, number];
  replies?: [number, number];
  /** Posts this account is known for, on a set day with set views. */
  known?: Post[];
}

interface Brand {
  name: string;
  avatar: string;
  accounts: Account[];
  competitors?: Omit<Brand, "competitors">[];
}

const TEXTS = [
  "Your weekly distance, now on the lock screen",
  "Three loops under 5 km we keep going back to",
  "Offline maps are out for everyone",
  "How Maja went from 0 to 10 km in eight weeks",
  "New: pause a run at traffic lights by itself",
  "Sunday long run, who is in?",
  "Hills or flat? Tell us your last run",
  "What we learned from 1,000 shared routes",
  "The best running shoes are the ones you wear",
  "Night runs: lights, layers and a safe loop",
  "Export any route as GPX",
  "Rest days count too",
  "A slower first kilometre fixes most bad runs",
  "Route of the week: along the river",
  "Behind the scenes: drawing the new map",
  "Five warm-up moves in one minute",
  "Your longest run this year, on one card",
  "We fixed the elevation chart",
  "Run with a friend: live location is here",
  "Trail or road this weekend?",
];

const brands: Brand[] = [
  {
    name: "Routeloop",
    avatar: "routeloop",
    accounts: [
      {
        platform: "x",
        handle: "routeloop",
        followers: 3412,
        gained: [134, 123],
        posts: [61, 54],
        views: [37820, 36800],
        engagement: [0.6, 0.8],
        replies: [148, 121],
        known: [{ text: "You can now share a route", daysAgo: 2, views: 4120 }],
      },
      {
        platform: "instagram",
        handle: "routeloop.app",
        followers: 5870,
        gained: [160, 150],
        posts: [21, 24],
        views: [51450, 46200],
        engagement: [4.1, 2.9],
        known: [
          { text: "Week 6 of marathon training", daysAgo: 4, views: 6310 },
        ],
      },
      {
        platform: "tiktok",
        handle: "routeloop",
        followers: 2140,
        gained: [222, 91],
        posts: [14, 18],
        views: [95200, 71300],
        engagement: [5.2, 3.4],
        known: [
          { text: "Running in the rain, take one", daysAgo: 3, views: 18200 },
        ],
      },
      {
        platform: "youtube",
        handle: "routeloop",
        followers: 4236,
        gained: [58, 66],
        posts: [16, 15],
        views: [41600, 40100],
        engagement: [2.4, 2.0],
      },
      {
        platform: "facebook",
        handle: "routeloop",
        followers: 2737,
        gained: [41, 38],
        posts: [19, 24],
        views: [19000, 20600],
        engagement: [1.9, 1.4],
      },
      {
        platform: "linkedin",
        handle: "routeloop",
        followers: 1958,
        gained: [64, 52],
        posts: [12, 14],
        views: null,
        engagement: [2.6, 1.9],
      },
    ],
    competitors: [
      {
        name: "Stridemap",
        avatar: "stridemap",
        accounts: [
          {
            platform: "x",
            handle: "stridemap",
            followers: 8940,
            gained: [212, 200],
            posts: [44, 48],
            views: [65120, 68300],
            engagement: [0.9, 0.8],
            replies: [310, 230],
          },
          {
            platform: "instagram",
            handle: "stridemap",
            followers: 12480,
            gained: [245, 260],
            posts: [18, 16],
            views: [70200, 59000],
            engagement: [2.8, 2.9],
          },
          {
            platform: "tiktok",
            handle: "stridemap",
            followers: 3105,
            gained: [96, 120],
            posts: [9, 11],
            views: [38700, 47000],
            engagement: [3.1, 3.4],
          },
          {
            platform: "youtube",
            handle: "stridemap",
            followers: 6720,
            gained: [74, 70],
            posts: [6, 5],
            views: [21000, 17500],
            engagement: [1.8, 1.9],
          },
        ],
      },
      {
        name: "Paceforge",
        avatar: "paceforge",
        accounts: [
          {
            platform: "x",
            handle: "paceforge",
            followers: 2660,
            gained: [38, 48],
            posts: [19, 18],
            views: [5890, 6270],
            engagement: [0.5, 0.6],
            replies: [12, 20],
          },
          {
            platform: "instagram",
            handle: "paceforge",
            followers: 3390,
            gained: [52, 61],
            posts: [11, 13],
            views: [14300, 17500],
            engagement: [3.0, 3.3],
          },
          {
            platform: "linkedin",
            handle: "paceforge",
            followers: 1240,
            gained: [21, 18],
            posts: [7, 6],
            views: null,
            engagement: [1.7, 1.6],
          },
        ],
      },
    ],
  },
  {
    name: "Trailnote",
    avatar: "trailnote",
    accounts: [
      {
        platform: "x",
        handle: "trailnote",
        followers: 1284,
        gained: [47, 39],
        posts: [26, 22],
        views: [11700, 9400],
        engagement: [1.1, 1.0],
        replies: [73, 52],
      },
      {
        platform: "instagram",
        handle: "trailnote",
        followers: 2075,
        gained: [83, 70],
        posts: [13, 12],
        views: [18900, 16100],
        engagement: [4.6, 4.2],
      },
    ],
  },
  {
    name: "Dayframe",
    avatar: "dayframe",
    accounts: [
      {
        platform: "x",
        handle: "dayframe",
        followers: 640,
        gained: [29, 14],
        posts: [31, 19],
        views: [9300, 4900],
        engagement: [1.9, 1.7],
        replies: [96, 41],
      },
      {
        platform: "youtube",
        handle: "dayframe",
        followers: 412,
        gained: [18, 12],
        posts: [4, 4],
        views: [5200, 4400],
        engagement: [3.9, 3.6],
      },
    ],
  },
];

const dateOf = (daysAgo: number) =>
  new Date(NOW.getTime() - daysAgo * DAY).toISOString().slice(0, 10);

/** `total` split over `count` whole parts, uneven as real days are. */
function split(total: number, count: number, next: () => number, spread = 1.8) {
  const weights = Array.from(
    { length: count },
    () => next() ** spread + 0.08 + (next() > 0.93 ? 1.4 : 0),
  );
  const sum = weights.reduce((a, b) => a + b, 0);
  let given = 0;
  let share = 0;
  return weights.map((weight) => {
    share += (weight / sum) * total;
    const part = Math.round(share) - given;
    given += part;
    return part;
  });
}

/** Followers on each day, oldest first, ending on `account.followers`. */
function followerLine(account: Account, next: () => number) {
  const [last, before] = account.gained;
  const older = Math.round(before * 0.8);
  const gains = [
    ...split(older * 2, HISTORY_DAYS - 120, next),
    ...split(older, 30, next),
    ...split(older, 30, next),
    ...split(before, 30, next),
    ...split(last, 30, next),
  ];
  const line = [account.followers];
  for (const gain of gains.reverse()) line.unshift(line[0]! - gain);
  return line;
}

const uuid = (n: number) =>
  `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

async function seed(db: TestDatabase) {
  let ids = 0;
  const profileIds: string[] = [];
  const projectIds: string[] = [];
  const insert = async (rows: unknown[], table: unknown, size: number) => {
    for (let at = 0; at < rows.length; at += size)
      await db
        .insert(table as typeof schema.posts)
        .values(rows.slice(at, at + size) as never);
  };

  async function addAccount(
    account: Account,
    brand: { projectId: string; competitorId: string | null; avatar: string },
  ) {
    const id = uuid(++ids);
    const next = random(ids * 7919);
    const isX = account.platform === "x";
    await db.insert(schema.profiles).values({
      id,
      orgId: ORG,
      platform: account.platform,
      handle: account.handle,
      projectId: brand.projectId,
      competitorId: brand.competitorId,
      avatarUrl: `/demo/${brand.avatar}.svg`,
      lastSnapshotAt: READ_AT,
      lastAttemptAt: READ_AT,
      postsFrom: `${dateOf(HISTORY_DAYS)}T00:00:00.000Z`,
      repliesReadAt: isX ? READ_AT : null,
      repliesFrom: isX ? `${dateOf(HISTORY_DAYS)}T00:00:00.000Z` : null,
    });
    await db.insert(schema.readAttempts).values({
      orgId: ORG,
      platform: account.platform,
      handle: account.handle,
      date: dateOf(0),
      claimedAt: READ_AT,
    });
    if (!brand.competitorId) profileIds.push(id);

    const line = followerLine(account, next);
    await insert(
      line.map((followers, i) => ({
        profileId: id,
        date: dateOf(line.length - 1 - i),
        followers,
        postsCount: null,
        postsRead: true,
      })),
      schema.profileSnapshots,
      15,
    );

    /** A day in a 30-day block, fewer at weekends, before the read when it's today. */
    const dayIn = (block: number) => {
      for (;;) {
        const daysAgo = block * 30 + Math.floor(next() * 30);
        const weekday = new Date(NOW.getTime() - daysAgo * DAY).getUTCDay();
        if ((weekday === 0 || weekday === 6) && next() < 0.6) continue;
        return daysAgo;
      }
    };
    const timeOn = (daysAgo: number) => {
      const hour = daysAgo ? 7 + Math.floor(next() * 13) : 5;
      const minute = String(Math.floor(next() * 60)).padStart(2, "0");
      return `${dateOf(daysAgo)}T${String(hour).padStart(2, "0")}:${minute}:00.000Z`;
    };

    const rows: (typeof schema.posts.$inferInsert)[] = [];
    for (let block = 0; block * 30 < HISTORY_DAYS - 30; block++) {
      const at = Math.min(block, 1);
      const count = account.posts[at]!;
      const known = block === 0 ? (account.known ?? []) : [];
      const days = Array.from({ length: count - known.length }, () =>
        dayIn(block),
      );
      const total =
        (account.views?.[at] ?? 0) -
        known.reduce((sum, post) => sum + post.views, 0);
      const views = split(total, days.length, next, 1.4);
      // The known posts are the week's best: a recent one that beats them trades with an older one.
      if (known.length)
        days.forEach((day, i) => {
          if (day > 7 || views[i]! < 3900) return;
          const other = days.findIndex((d, j) => d > 8 && views[j]! < 3900);
          if (other >= 0) [views[i], views[other]] = [views[other]!, views[i]!];
        });
      const interactions = split(
        Math.round((account.engagement[at]! / 100) * account.followers * count),
        count,
        next,
        1.2,
      );
      const list = [
        ...known.map((post) => ({ ...post })),
        ...days.map((daysAgo, i) => ({
          daysAgo,
          views: views[i]!,
          text: TEXTS[(block * 7 + i * 3 + ids) % TEXTS.length]!,
        })),
      ];
      // More views, more likes.
      const ranked = [...list].sort((a, b) => b.views - a.views);
      const byRank = [...interactions].sort((a, b) => b - a);
      list.forEach((post, i) => {
        const got = byRank[ranked.indexOf(post)]!;
        const comments = Math.round(got * (0.06 + next() * 0.08));
        const hasShares =
          account.platform === "x" || account.platform === "tiktok";
        const shares = hasShares ? Math.round(got * 0.08) : 0;
        rows.push({
          profileId: id,
          postId: `${ids}-${block}-${i}`,
          url: `https://example.com/${account.platform}/${ids}-${block}-${i}`,
          text: post.text,
          publishedAt: timeOn(post.daysAgo),
          views: account.views ? post.views : null,
          likes: got - comments - shares,
          comments,
          shares: hasShares ? shares : null,
        });
      });
    }
    await insert(rows, schema.posts, 9);

    if (account.replies)
      await insert(
        Array.from({ length: 5 }, (_, block) =>
          Array.from({ length: account.replies![Math.min(block, 1)]! }, () =>
            timeOn(dayIn(block)),
          ),
        )
          .flat()
          .map((publishedAt, i) => ({
            profileId: id,
            replyId: `${ids}-r${i}`,
            conversationId: `other-${ids}-${i}`,
            publishedAt,
          })),
        schema.replies,
        20,
      );
  }

  for (const [i, brand] of brands.entries()) {
    const projectId = uuid(1000 + i);
    projectIds.push(projectId);
    const createdAt = `2026-05-0${i + 1} 08:00:00`;
    await db.insert(schema.projects).values({
      id: projectId,
      orgId: ORG,
      name: brand.name,
      iconUrl: `/demo/${brand.avatar}.svg`,
      createdAt,
    });
    for (const account of brand.accounts)
      await addAccount(account, {
        projectId,
        competitorId: null,
        avatar: brand.avatar,
      });
    for (const [j, competitor] of (brand.competitors ?? []).entries()) {
      const competitorId = uuid(2000 + i * 10 + j);
      await db.insert(schema.competitors).values({
        id: competitorId,
        orgId: ORG,
        projectId,
        name: competitor.name,
        createdAt: `2026-05-1${j} 08:00:00`,
      });
      for (const account of competitor.accounts)
        await addAccount(account, {
          projectId,
          competitorId,
          avatar: competitor.avatar,
        });
    }
  }
  return { projectIds, profileIds };
}

it("writes the demo's data", async () => {
  vi.useFakeTimers({ toFake: ["Date"], now: NOW });
  const { db, dispose } = await testDatabase();
  testDb.current = db;
  const tabs = await import("@/server/tabs");
  const { getSettings, readState } = await import("@/server/settings");
  const { projectIds, profileIds } = await seed(db);

  const perPeriod = async <T>(
    ids: string[],
    read: (id: string, days: 7 | 30 | 90) => Promise<T>,
  ) =>
    Object.fromEntries(
      await Promise.all(
        ids.map(async (id) => [
          id,
          Object.fromEntries(
            await Promise.all(
              PERIODS.map(async (days) => [days, await read(id, days)]),
            ),
          ),
        ]),
      ),
    ) as Record<string, Record<7 | 30 | 90, T>>;

  const data = {
    now: NOW.toISOString(),
    shell: await tabs.shellProjects(ORG),
    accounts: await perPeriod(projectIds, (projectId, days) =>
      tabs.accountsTab(ORG, { projectId, days }, NOW),
    ),
    competition: await perPeriod(projectIds, (projectId, days) =>
      tabs.competitionTab(ORG, { projectId, days }, NOW),
    ),
    account: await perPeriod(profileIds, (profileId, days) =>
      tabs.accountPage(ORG, { profileId, days }, NOW),
    ),
    settings: {
      settings: await getSettings(ORG),
      state: await readState(ORG, NOW),
    },
    topPosts: (
      await tabs.topPosts(
        ORG,
        {
          projectId: projectIds[0]!,
          days: 7,
          whose: "own",
          sort: "views",
          limit: 3,
        },
        NOW,
      )
    ).map(({ platform, text, views }) => ({ platform, text, views })),
  };
  await dispose();

  expect(data.topPosts.map((post) => post.views)).toEqual([18200, 6310, 4120]);
  writeFileSync(
    fileURLToPath(new URL("../src/demo/data.json", import.meta.url)),
    JSON.stringify(data),
  );
  const own = data.accounts[projectIds[0]!]![30].accounts;
  console.log(
    own.map((a) => [
      a.platform,
      a.current.followers,
      a.current.newFollowers,
      a.current.posts,
      a.current.views,
      a.previous.posts,
    ]),
    data.topPosts,
  );
});
