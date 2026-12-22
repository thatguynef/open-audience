import { describe, expect, it } from "vitest";
import { competitionView, sumGrowth } from "./competition";
import { accountPeriod, localize, type AccountRows } from "./metrics";
import { periodDates } from "./periods";

const dates = periodDates("2026-12-10", 7);
const account = (
  platform: AccountRows["platform"],
  from: number,
  to: number,
) => {
  const rows: AccountRows = {
    platform,
    readings: [
      {
        date: "2026-12-03",
        followers: from,
        postsCount: null,
        postsRead: true,
      },
      { date: "2026-12-10", followers: to, postsCount: null, postsRead: true },
    ],
    posts: [],
  };
  const stats = accountPeriod(localize(rows, "UTC"), dates);
  return {
    id: `${platform}-${from}`,
    platform,
    handle: platform,
    url: "",
    displayName: null,
    avatarUrl: null,
    lastSnapshotAt: null,
    lastError: null,
    readingHistory: false,
    historyFrom: null,
    current: stats,
    previous: stats,
    growth: null,
    daily: [],
  };
};
const brand = (
  id: string,
  isOwn: boolean,
  accounts: ReturnType<typeof account>[],
) => ({
  id,
  name: id,
  isOwn,
  avatarUrl: null,
  accounts,
});

describe("competitionView", () => {
  it("has no comparison without competitors", () => {
    const view = competitionView(
      [brand("own", true, [account("x", 10, 20)])],
      "all",
    );
    expect(view.medians.newFollowers).toEqual({ value: null, of: 0 });
    expect(view.you.current.newFollowers).toBe(10);
  });

  it("takes one competitor's value as the median and filters by platform", () => {
    const brands = [
      brand("own", true, [account("x", 10, 20), account("tiktok", 100, 150)]),
      brand("rival", false, [account("tiktok", 5, 25)]),
      brand("quiet", false, []),
    ];
    const view = competitionView(brands, "x");
    expect(view.platforms).toEqual(["x", "tiktok"]);
    expect(view.you.current.newFollowers).toBe(10);
    expect(view.present.map((b) => b.id)).toEqual(["own"]);
    expect(view.medians.newFollowers).toEqual({ value: null, of: 0 });
    const all = competitionView(brands, "all");
    expect(all.medians.newFollowers).toEqual({ value: 20, of: 1 });
    // Colour follows the brand, not the filter: you in the text colour, each competitor its own slot.
    const colors = all.brands.map((b) => b.color);
    expect(colors[0]).toBe("var(--foreground)");
    expect(new Set(colors).size).toBe(colors.length);
    expect(view.brands.map((b) => b.color)).toEqual(colors);
  });

  it("shows a brand's replies only from X, and only when each X account's are known", () => {
    const x = (replies: {
      current: number | null;
      previous: number | null;
    }) => ({
      ...account("x", 10, 20),
      replies,
    });
    const view = competitionView(
      [
        brand("own", true, [
          x({ current: 5, previous: 2 }),
          account("tiktok", 1, 2),
        ]),
        brand("unread", false, [x({ current: null, previous: null })]),
        brand("tiktok", false, [account("tiktok", 5, 25)]),
      ],
      "all",
    );
    expect(view.brands.map((b) => b.replies)).toEqual([
      { current: 5, previous: 2 },
      { current: null, previous: null },
      null,
    ]);
  });

  it("sums growth lines that start on different days", () => {
    expect(
      sumGrowth([
        [
          { date: "a", value: 0 },
          { date: "b", value: 5 },
        ],
        [{ date: "b", value: 0 }],
        null,
      ]),
    ).toEqual([
      { date: "a", value: 0 },
      { date: "b", value: 5 },
    ]);
    expect(sumGrowth([null])).toBeNull();
  });
});
