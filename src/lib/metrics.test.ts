import { describe, expect, it } from "vitest";
import {
  accountPeriod,
  combine,
  dailyEngagement,
  dailyPosts,
  engagementRate,
  followerGrowth,
  growthSeries,
  heatLevel,
  median,
  mostActiveWeekday,
  percentDelta,
  pointDelta,
  postsPerDay,
  shares,
  streak,
  localize,
  type AccountRows,
} from "./metrics";
import { periodDates } from "./periods";

const dates = periodDates("2026-12-10", 7);
const post = (
  publishedAt: string,
  likes: number | null,
  views: number | null = null,
) => ({
  publishedAt,
  views,
  likes,
  comments: likes === null ? null : 1,
  shares: null,
});

describe("periods", () => {
  it("has the starting day plus each day of the period", () => {
    expect(dates).toEqual([
      "2026-12-03",
      "2026-12-04",
      "2026-12-05",
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
      "2026-12-09",
      "2026-12-10",
    ]);
  });
});

describe("one day of readings", () => {
  const account: AccountRows = {
    platform: "instagram",
    readings: [
      { date: "2026-12-10", followers: 500, postsCount: 10, postsRead: true },
    ],
    posts: [],
  };

  it("has followers but no growth, and never NaN", () => {
    const stats = accountPeriod(localize(account, "UTC"), dates);
    expect(stats).toMatchObject({
      followers: 500,
      newFollowers: null,
      coveredDays: 0,
      posts: 0,
      covered: false,
    });
    expect(growthSeries(account.readings, dates)).toBeNull();
    expect(engagementRate(stats)).toBeNull();
  });
});

describe("growth", () => {
  it("counts from the first real reading, so an account added mid-period adds no jump", () => {
    const readings = [
      {
        date: "2026-12-07",
        followers: 1000,
        postsCount: null,
        postsRead: true,
      },
      {
        date: "2026-12-09",
        followers: 1030,
        postsCount: null,
        postsRead: true,
      },
      {
        date: "2026-12-10",
        followers: 1040,
        postsCount: null,
        postsRead: true,
      },
    ];
    expect(growthSeries(readings, dates)).toEqual([
      { date: "2026-12-07", value: 0 },
      { date: "2026-12-08", value: 0 },
      { date: "2026-12-09", value: 30 },
      { date: "2026-12-10", value: 40 },
    ]);
    const stats = accountPeriod(
      localize({ platform: "x", readings, posts: [] }, "UTC"),
      dates,
    );
    expect(stats).toMatchObject({
      newFollowers: 40,
      coveredDays: 3,
      covered: false,
    });
  });

  it("ends at the last reading instead of carrying it to the period's end", () => {
    const readings = ["2026-12-05", "2026-12-06"].map((date, i) => ({
      date,
      followers: 1000 + i * 10,
      postsCount: null,
      postsRead: true,
    }));
    expect(growthSeries(readings, dates)).toEqual([
      { date: "2026-12-05", value: 0 },
      { date: "2026-12-06", value: 10 },
    ]);
  });

  it("sums only the accounts that have a change", () => {
    const base = accountPeriod(
      localize({ platform: "tiktok", readings: [], posts: [] }, "UTC"),
      dates,
    );
    const total = combine([
      { ...base, followers: 100, newFollowers: 10 },
      { ...base, followers: 900, newFollowers: null },
    ]);
    expect(total).toMatchObject({ followers: 1000, newFollowers: 10 });
    expect(combine([])).toMatchObject({
      followers: null,
      newFollowers: null,
      posts: null,
    });
  });
});

describe("posts", () => {
  it("buckets published posts by the local day", () => {
    const account: AccountRows = {
      platform: "tiktok",
      readings: [
        {
          date: "2026-12-10",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [post("2026-12-09T23:30:00Z", 5)],
    };
    expect(
      dailyPosts(localize(account, "UTC"), ["2026-12-09", "2026-12-10"]),
    ).toEqual([1, 0]);
    // In Warsaw the post is on the 10th, so nothing was observed on the 9th.
    expect(
      dailyPosts(localize(account, "Europe/Warsaw"), [
        "2026-12-09",
        "2026-12-10",
      ]),
    ).toEqual([null, 1]);
    expect(
      dailyPosts(localize({ ...account, readings: [] }, "UTC"), [
        "2026-12-09",
        "2026-12-10",
      ]),
    ).toEqual([null, null]);
  });

  it("knows the days back to where older posts were all read", () => {
    const account: AccountRows = {
      platform: "x",
      readings: [
        {
          date: "2026-12-10",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [post("2026-12-10T12:00:00Z", 5)],
    };
    const dates = ["2026-12-08", "2026-12-09", "2026-12-10"];
    expect(dailyPosts(localize(account, "UTC"), dates)).toEqual([
      null,
      null,
      1,
    ]);
    expect(
      dailyPosts(
        localize({ ...account, postsFrom: "2026-09-11T06:00:00.000Z" }, "UTC"),
        dates,
      ),
    ).toEqual([0, 0, 1]);
  });

  it("computes engagement over posts with metrics and leaves views out where a platform has none", () => {
    const account: AccountRows = {
      platform: "instagram",
      readings: [
        {
          date: "2026-12-10",
          followers: 1000,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [
        post("2026-12-08T10:00:00Z", 19, 300),
        post("2026-12-09T10:00:00Z", 9),
        post("2026-12-09T11:00:00Z", null),
      ],
    };
    const stats = accountPeriod(localize(account, "UTC"), dates);
    expect(stats).toMatchObject({
      posts: 3,
      postsWithMetrics: 2,
      interactions: 30,
      postsWithViews: 1,
    });
    expect(engagementRate(stats)).toBeCloseTo(1.5);
    expect(pointDelta(1.5, 1.1)).toBeCloseTo(0.4);
    expect(pointDelta(1.5, null)).toBeNull();
    const youtube = accountPeriod(
      localize({ ...account, platform: "youtube" }, "UTC"),
      dates,
    );
    expect(youtube.postsWithLikes).toBe(2);
    expect(
      engagementRate({ interactions: 5, postsWithMetrics: 1, followers: 0 }),
    ).toBeNull();
  });
});

describe("observed days", () => {
  it("knows a day from the oldest stored post or the first reading, whichever is earlier, through the last reading", () => {
    const account: AccountRows = {
      platform: "instagram",
      readings: [
        {
          date: "2026-12-06",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
        {
          date: "2026-12-08",
          followers: 11,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [post("2026-12-05T10:00:00Z", 3)],
    };
    // The 4th predates both; the 9th and 10th come after the last successful read.
    expect(dailyPosts(localize(account, "UTC"), dates.slice(1))).toEqual([
      null,
      1,
      0,
      0,
      0,
      null,
      null,
    ]);
    expect(
      dailyPosts(localize({ ...account, posts: [] }, "UTC"), dates.slice(1)),
    ).toEqual([null, null, 0, 0, 0, null, null]);
  });

  it("compares a period only with readings at both ends", () => {
    const readings = [
      { date: "2026-12-03", followers: 100, postsCount: null, postsRead: true },
      { date: "2026-12-05", followers: 110, postsCount: null, postsRead: true },
    ];
    const stale = accountPeriod(
      localize({ platform: "tiktok", readings, posts: [] }, "UTC"),
      dates,
    );
    expect(stale.covered).toBe(false);
    const fresh = accountPeriod(
      localize(
        {
          platform: "tiktok",
          readings: [
            ...readings,
            {
              date: "2026-12-09",
              followers: 120,
              postsCount: null,
              postsRead: true,
            },
          ],
          posts: [],
        },
        "UTC",
      ),
      dates,
    );
    expect(fresh.covered).toBe(true);
  });

  it("gives a rate over the observed days, from 3 of them", () => {
    expect(postsPerDay(2, [1, 1, null, null, null, null, null])).toBeNull();
    expect(postsPerDay(3, [1, 1, 1, null, null, null, null])).toBe(1);
    expect(postsPerDay(14, [2, 2, 2, 2, 2, 2, 2, null])).toBe(2);
    expect(postsPerDay(null, [0, 0, 0, 0, 0, 0, 0])).toBeNull();
  });

  it("buckets posts on the local axis, ahead of and behind UTC", () => {
    const account: AccountRows = {
      platform: "tiktok",
      readings: [
        {
          date: "2026-12-09",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
        {
          date: "2026-12-10",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [post("2026-12-10T12:00:00Z", 1)],
    };
    // Auckland (UTC+13): the post is on the 11th, past the last read's UTC day, and still counted.
    const auckland = accountPeriod(
      localize(account, "Pacific/Auckland"),
      dates,
      periodDates("2026-12-11", 7),
    );
    expect(auckland.posts).toBe(1);
    // Los Angeles (UTC-8): the post is on the 10th, local today.
    const angeles = accountPeriod(
      localize(account, "America/Los_Angeles"),
      dates,
      periodDates("2026-12-10", 7),
    );
    expect(angeles.posts).toBe(1);
  });
});

describe("engagement", () => {
  it("counts a post whose only metric is shares", () => {
    const account: AccountRows = {
      platform: "tiktok",
      readings: [
        {
          date: "2026-12-10",
          followers: 100,
          postsCount: null,
          postsRead: true,
        },
      ],
      posts: [
        {
          publishedAt: "2026-12-09T10:00:00Z",
          views: null,
          likes: null,
          comments: null,
          shares: 7,
        },
      ],
    };
    const stats = accountPeriod(localize(account, "UTC"), dates);
    expect(stats).toMatchObject({ postsWithMetrics: 1, interactions: 7 });
    expect(engagementRate(stats)).toBeCloseTo(7);
  });

  it("combines two accounts at 5% as 5%", () => {
    const base = accountPeriod(
      localize({ platform: "tiktok", readings: [], posts: [] }, "UTC"),
      dates,
    );
    const small = {
      ...base,
      followers: 100,
      postsWithMetrics: 2,
      interactions: 10,
    };
    const big = {
      ...base,
      followers: 10_000,
      postsWithMetrics: 3,
      interactions: 1_500,
    };
    expect(engagementRate(small)).toBeCloseTo(5);
    expect(engagementRate(big)).toBeCloseTo(5);
    expect(combine([small, big]).engagementRate).toBeCloseTo(5);
    expect(combine([base]).engagementRate).toBeNull();
  });

  it("counts a day's posts that carry no likes, comments or shares", () => {
    expect(
      dailyEngagement(
        [{ day: "2026-12-09", likes: null, comments: null, shares: null }],
        ["2026-12-09"],
        100,
      ),
    ).toEqual([{ date: "2026-12-09", rate: null, posts: 1 }]);
  });

  it("averages a day's posts as the period's rate does, leaving days without posts empty", () => {
    const posts = [
      { day: "2026-12-09", likes: 10, comments: 2, shares: null },
      { day: "2026-12-09", likes: 4, comments: null, shares: null },
      { day: "2026-12-09", likes: null, comments: null, shares: null },
    ];
    const followers = 100;
    const [quiet, busy] = dailyEngagement(
      posts,
      ["2026-12-08", "2026-12-09"],
      followers,
    );
    expect(quiet).toEqual({ date: "2026-12-08", rate: null, posts: 0 });
    expect(busy).toEqual({ date: "2026-12-09", rate: 8, posts: 3 });
    expect(
      engagementRate({ interactions: 16, postsWithMetrics: 2, followers }),
    ).toBe(busy!.rate);
  });
});

describe("helpers", () => {
  it("takes the median of 0, 1, 2 and 3 values", () => {
    expect(median([])).toBeNull();
    expect(median([null, 4])).toBe(4);
    expect(median([2, 4])).toBe(3);
    expect(median([9, 1, 5])).toBe(5);
  });

  it("refuses a percent change without a base", () => {
    expect(percentDelta(10, 0)).toBeNull();
    expect(percentDelta(10, null)).toBeNull();
    expect(percentDelta(110, 100)).toBeCloseTo(10);
  });

  it("counts a streak that may not have reached today yet", () => {
    expect(streak([1, 0, 2, 1, 0])).toBe(2);
    expect(streak([1, 1, 1])).toBe(3);
    expect(streak([0, 0])).toBe(0);
    expect(streak([])).toBe(0);
  });

  it("finds the busiest weekday under the week-start setting", () => {
    // 2026-12-06 is a Sunday, 2026-12-07 a Monday.
    const days = ["2026-12-06", "2026-12-07"];
    expect(mostActiveWeekday([1, 1], days, "monday")).toBe("Mon");
    expect(mostActiveWeekday([1, 1], days, "sunday")).toBe("Sun");
    expect(mostActiveWeekday([0, null], days, "monday")).toBeNull();
  });

  it("splits shares only over a positive total", () => {
    expect(shares([30, 10, null])).toEqual([0.75, 0.25, null]);
    expect(shares([0, null])).toEqual([null, null]);
    expect([0, 1, 2, 3, 9, null].map(heatLevel)).toEqual([0, 1, 2, 3, 3, 0]);
  });
});

describe("coverage and combined growth", () => {
  it("leaves a day whose posts weren't read unknown, not 0", () => {
    const account: AccountRows = {
      platform: "instagram",
      readings: [
        {
          date: "2026-12-08",
          followers: 10,
          postsCount: null,
          postsRead: true,
        },
        {
          date: "2026-12-09",
          followers: 11,
          postsCount: null,
          postsRead: true,
        },
        {
          date: "2026-12-10",
          followers: 12,
          postsCount: null,
          postsRead: false,
        },
      ],
      posts: [post("2026-12-08T10:00:00Z", 3)],
    };
    expect(
      dailyPosts(localize(account, "UTC"), [
        "2026-12-08",
        "2026-12-09",
        "2026-12-10",
      ]),
    ).toEqual([1, 0, null]);
  });

  it("measures combined growth against the accounts that have a change", () => {
    const growing = accountPeriod(
      localize(
        {
          platform: "tiktok",
          readings: [
            {
              date: "2026-12-04",
              followers: 90,
              postsCount: null,
              postsRead: true,
            },
            {
              date: "2026-12-10",
              followers: 100,
              postsCount: null,
              postsRead: true,
            },
          ],
          posts: [],
        },
        "UTC",
      ),
      dates,
    );
    const once = accountPeriod(
      localize(
        {
          platform: "x",
          readings: [
            {
              date: "2026-12-10",
              followers: 900,
              postsCount: null,
              postsRead: true,
            },
          ],
          posts: [],
        },
        "UTC",
      ),
      dates,
    );
    const both = combine([growing, once]);
    expect(both).toMatchObject({
      followers: 1000,
      newFollowers: 10,
      startFollowers: 90,
    });
    expect(followerGrowth(both)).toBeCloseTo(11.11, 2);
  });
});
