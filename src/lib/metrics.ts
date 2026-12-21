// The numbers on the project tabs, from rows the server functions fetch.
// Pure, so every edge (one reading, no posts, a metric a platform lacks)
// is tested here. A number that can't be known is null, shown as "–";
// nothing here returns NaN or a made-up 0.

import { DAY } from "@/lib/periods";
import { PLATFORM_SPECS, type Platform } from "@/lib/platforms";

export interface Reading {
  date: string;
  followers: number | null;
  postsCount: number | null;
  /** The day's read got the post list too. */
  postsRead: boolean;
}

export interface PostRow {
  publishedAt: string | null;
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
}

export interface AccountRows {
  platform: Platform;
  readings: Reading[];
  posts: PostRow[];
  /** How far back its posts are known, when reading older ones reached the oldest period. */
  postsFrom?: string | null;
}

/** An account whose posts carry their calendar date in the organization's time zone. */
interface LocalAccount extends AccountRows {
  timeZone: string;
  posts: (PostRow & { day: string | null })[];
}

const dayFormats = new Map<string, Intl.DateTimeFormat>();

/** The calendar date of an instant in a time zone. */
export function localDate(iso: string, timeZone: string): string {
  let format = dayFormats.get(timeZone);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    });
    dayFormats.set(timeZone, format);
  }
  return format.format(new Date(iso));
}

/** Each post with its calendar date in the time zone. */
export const withDays = <T extends { publishedAt: string | null }>(
  posts: T[],
  timeZone: string,
) =>
  posts.map((post) => ({
    ...post,
    day: post.publishedAt ? localDate(post.publishedAt, timeZone) : null,
  }));

/** Dates each post once, for every period computed from the account. */
export function localize(account: AccountRows, timeZone: string): LocalAccount {
  return { ...account, timeZone, posts: withDays(account.posts, timeZone) };
}

function known<T>(values: (T | null | undefined)[]): T[] {
  return values.filter(
    (value): value is T => value !== null && value !== undefined,
  );
}

export function sumOrNull(
  values: (number | null | undefined)[],
): number | null {
  const present = known(values);
  return present.length ? present.reduce((a, b) => a + b, 0) : null;
}

export function median(values: (number | null)[]): number | null {
  const sorted = known(values).sort((a, b) => a - b);
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2
    ? sorted[mid]!
    : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/** Percent change; null without a positive base. */
export function percentDelta(
  current: number | null,
  previous: number | null,
): number | null {
  if (current === null || previous === null || previous <= 0) return null;
  return ((current - previous) / previous) * 100;
}

export function pointDelta(
  current: number | null,
  previous: number | null,
): number | null {
  return current === null || previous === null ? null : current - previous;
}

/** Real follower readings in [from, to], one per date. */
function followerReadings(readings: Reading[], from: string, to: string) {
  return readings.filter(
    (reading) =>
      reading.followers !== null && reading.date >= from && reading.date <= to,
  ) as (Reading & { followers: number })[];
}

/**
 * Daily posts: published posts by local date, and null where that is unknown.
 *
 * A post list covers the days from its oldest post to the read, so a day is
 * known from the oldest stored post or the first read of posts, whichever is
 * earlier, or from how far back older posts were read once they all were,
 * through the last read of posts or the newest stored post,
 * whichever is later. Days outside that are unknown, not 0.
 */
export function dailyPosts(
  account: LocalAccount,
  dates: string[],
): (number | null)[] {
  const read = account.readings
    .filter((reading) => reading.postsRead)
    .map((reading) => reading.date)
    .sort();
  if (!read.length) return dates.map(() => null);
  const perDate = new Map<string, number>();
  for (const { day } of account.posts) {
    if (day) perDate.set(day, (perDate.get(day) ?? 0) + 1);
  }
  const postDays = [...perDate.keys()].sort();
  const known = account.postsFrom
    ? [localDate(account.postsFrom, account.timeZone)]
    : [];
  const from = [postDays[0] ?? read[0]!, read[0]!, ...known].sort()[0]!;
  // A post stored by a read is on a day that read saw, even when its local date is past the read's UTC one.
  const to = [postDays.at(-1) ?? read.at(-1)!, read.at(-1)!].sort()[1]!;
  return dates.map((date) =>
    date < from || date > to ? null : (perDate.get(date) ?? 0),
  );
}

export interface PeriodStats {
  /** The newest reading on or before the period's end. */
  followers: number | null;
  /** Gained over the period's real readings; null with fewer than two. */
  newFollowers: number | null;
  /** Days between the first and last real reading. */
  coveredDays: number;
  /** Readings reach back to the period's start, so it can be compared with another. */
  covered: boolean;
  /** Where the period's follower change started; null without a change. Combined, only the accounts with a change. */
  startFollowers: number | null;
  posts: number | null;
  postsWithMetrics: number;
  interactions: number;
  /** Null where no post in the period carries the metric. */
  views: number | null;
  likes: number | null;
  comments: number | null;
  viewsPerPost: number | null;
  likesPerPost: number | null;
  commentsPerPost: number | null;
  /** How many posts each total covers, so accounts can be combined. */
  postsWithViews: number;
  postsWithLikes: number;
  postsWithComments: number;
}

/**
 * One account over one period: `dates` from periodDates, the first being the
 * starting level. Readings are dated in UTC; `postDates` is the same period
 * ending on the local date, for posts.
 */
export function accountPeriod(
  account: LocalAccount,
  dates: string[],
  postDates = dates,
): PeriodStats {
  const from = dates[0]!;
  const to = dates.at(-1)!;
  const real = followerReadings(account.readings, from, to);
  const latest = account.readings
    .filter((reading) => reading.followers !== null && reading.date <= to)
    .at(-1);
  const first = real[0];
  const last = real.at(-1);
  const days = postDates.slice(1);
  const daily = dailyPosts(account, days);
  const inDays = new Set(days);
  const inPeriod = account.posts.filter(
    (post) => post.day && inDays.has(post.day),
  );
  const spec = PLATFORM_SPECS[account.platform];
  const withMetrics = inPeriod.filter(
    (post) =>
      post.likes !== null || post.comments !== null || post.shares !== null,
  );
  const metric = (key: "views" | "likes" | "comments") => {
    const values = spec.metrics.includes(key)
      ? inPeriod.map((post) => post[key])
      : [];
    return { total: sumOrNull(values), count: known(values).length };
  };
  const views = metric("views");
  const likes = metric("likes");
  const comments = metric("comments");
  const followers = latest?.followers ?? null;
  const newFollowers =
    first && last && first.date !== last.date
      ? last.followers - first.followers
      : null;
  return {
    followers,
    newFollowers,
    startFollowers: startOf(followers, newFollowers),
    // Real readings at both ends; a missed read on the first or last day still counts.
    covered:
      !!first &&
      !!last &&
      first.date <= (dates[1] ?? from) &&
      last.date >= (dates.at(-2) ?? to),
    coveredDays:
      first && last
        ? Math.round((Date.parse(last.date) - Date.parse(first.date)) / DAY)
        : 0,
    posts: sumOrNull(daily),
    postsWithMetrics: withMetrics.length,
    interactions: withMetrics.reduce(
      (total, post) =>
        total + (post.likes ?? 0) + (post.comments ?? 0) + (post.shares ?? 0),
      0,
    ),
    views: views.total,
    likes: likes.total,
    comments: comments.total,
    viewsPerPost: perPost(views.total, views.count),
    likesPerPost: perPost(likes.total, likes.count),
    commentsPerPost: perPost(comments.total, comments.count),
    postsWithViews: views.count,
    postsWithLikes: likes.count,
    postsWithComments: comments.count,
  };
}

const startOf = (followers: number | null, change: number | null) =>
  followers === null || change === null ? null : followers - change;

/** Followers gained as a percent of where the accounts that gained them started. */
export const followerGrowth = (stats: {
  newFollowers: number | null;
  startFollowers: number | null;
}) =>
  stats.newFollowers === null
    ? null
    : percentDelta(
        (stats.startFollowers ?? 0) + stats.newFollowers,
        stats.startFollowers,
      );

/** The previous period's value, only when its readings cover it. */
export const ifCovered = <T>(
  stats: { covered: boolean },
  value: T | null,
): T | null => (stats.covered ? value : null);

export const perPost = (total: number | null, count: number): number | null =>
  total !== null && count > 0 ? total / count : null;

/** Interactions per post as a percent of followers; null when either is missing or 0. */
export function engagementRate(stats: {
  interactions: number;
  postsWithMetrics: number;
  followers: number | null;
}): number | null {
  if (!stats.postsWithMetrics || !stats.followers) return null;
  return (stats.interactions / stats.postsWithMetrics / stats.followers) * 100;
}

/** A post's likes, comments and shares as a percent of the followers; views don't count. Null without either. */
export function postEngagementRate(
  post: Pick<PostRow, "likes" | "comments" | "shares">,
  followers: number | null,
): number | null {
  const interactions = sumOrNull([post.likes, post.comments, post.shares]);
  return interactions === null || !followers
    ? null
    : (interactions / followers) * 100;
}

/** Each day's engagement rate: the mean over the posts published that day, as `engagementRate` counts them, and how many were published. */
export function dailyEngagement(
  posts: (Pick<PostRow, "likes" | "comments" | "shares"> & {
    day: string | null;
  })[],
  dates: string[],
  followers: number | null,
): { date: string; rate: number | null; posts: number }[] {
  return dates.map((date) => {
    const published = posts.filter((post) => post.day === date);
    const rates = known(
      published.map((post) => postEngagementRate(post, followers)),
    );
    return {
      date,
      rate: rates.length
        ? rates.reduce((sum, rate) => sum + rate, 0) / rates.length
        : null,
      posts: published.length,
    };
  });
}

export const daysWithPost = (daily: (number | null)[]) =>
  daily.filter((count) => (count ?? 0) > 0).length;

/**
 * Several accounts as one: sums, and engagement as the mean of each account's
 * rate weighted by its posts, so two accounts at 5% are 5% together.
 */
export function combine(
  list: PeriodStats[],
): PeriodStats & { engagementRate: number | null } {
  const engaged = list.filter(
    (stats) => stats.postsWithMetrics > 0 && stats.followers,
  );
  const engagedPosts = engaged.reduce(
    (sum, stats) => sum + stats.postsWithMetrics,
    0,
  );
  const total = (
    key: "postsWithViews" | "postsWithLikes" | "postsWithComments",
  ) => list.reduce((sum, stats) => sum + stats[key], 0);
  const followers = sumOrNull(list.map((stats) => stats.followers));
  const measured = list.filter((stats) => stats.newFollowers !== null);
  const newFollowers = sumOrNull(measured.map((stats) => stats.newFollowers));
  const views = sumOrNull(list.map((stats) => stats.views));
  const likes = sumOrNull(list.map((stats) => stats.likes));
  const comments = sumOrNull(list.map((stats) => stats.comments));
  return {
    followers,
    newFollowers,
    startFollowers: sumOrNull(measured.map((stats) => stats.startFollowers)),
    coveredDays: Math.max(0, ...list.map((stats) => stats.coveredDays)),
    covered: list.length > 0 && list.every((stats) => stats.covered),
    posts: sumOrNull(list.map((stats) => stats.posts)),
    postsWithMetrics: engagedPosts,
    interactions: engaged.reduce((sum, stats) => sum + stats.interactions, 0),
    engagementRate: engagedPosts
      ? engaged.reduce(
          (sum, stats) => sum + stats.postsWithMetrics * engagementRate(stats)!,
          0,
        ) / engagedPosts
      : null,
    views,
    likes,
    comments,
    viewsPerPost: perPost(views, total("postsWithViews")),
    likesPerPost: perPost(likes, total("postsWithLikes")),
    commentsPerPost: perPost(comments, total("postsWithComments")),
    postsWithViews: total("postsWithViews"),
    postsWithLikes: total("postsWithLikes"),
    postsWithComments: total("postsWithComments"),
  };
}

/**
 * Followers gained since the first real reading in the period, for each
 * date from that reading through the last. Null with fewer than two real
 * readings.
 */
export function growthSeries(
  readings: Reading[],
  dates: string[],
): { date: string; value: number }[] | null {
  const real = followerReadings(readings, dates[0]!, dates.at(-1)!);
  if (real.length < 2) return null;
  const base = real[0]!.followers;
  let cursor = 0;
  return dates
    .filter((date) => date >= real[0]!.date && date <= real.at(-1)!.date)
    .map((date) => {
      while (cursor + 1 < real.length && real[cursor + 1]!.date <= date)
        cursor += 1;
      return { date, value: real[cursor]!.followers - base };
    });
}

/** Posts a day over the days that were observed; null with fewer than 3 of them. */
export function postsPerDay(
  posts: number | null,
  daily: (number | null)[],
): number | null {
  const observed = daily.filter((count) => count !== null).length;
  return posts === null || observed < 3 ? null : posts / observed;
}

/** Days in a row with a post, ending today, or yesterday when today has none yet. */
export function streak(daily: (number | null)[]): number {
  let end = daily.length - 1;
  if (end >= 0 && !daily[end]) end -= 1;
  let count = 0;
  for (let i = end; i >= 0 && (daily[i] ?? 0) > 0; i -= 1) count += 1;
  return count;
}

export const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

/** The week's days in order, from the organization's first day of the week. */
export const weekdaysFrom = (weekStart: "monday" | "sunday") =>
  weekStart === "monday" ? [...WEEKDAYS.slice(1), WEEKDAYS[0]!] : WEEKDAYS;

/** The weekday with the most posts; a tie goes to the one earlier in the week. */
export function mostActiveWeekday(
  daily: (number | null)[],
  dates: string[],
  weekStart: "monday" | "sunday",
): string | null {
  const totals = new Array<number>(7).fill(0);
  daily.forEach((count, i) => {
    if (count) totals[new Date(`${dates[i]}T00:00:00Z`).getUTCDay()]! += count;
  });
  const order =
    weekStart === "monday" ? [1, 2, 3, 4, 5, 6, 0] : [0, 1, 2, 3, 4, 5, 6];
  let best: number | null = null;
  for (const day of order) {
    if (totals[day]! > 0 && (best === null || totals[day]! > totals[best]!))
      best = day;
  }
  return best === null ? null : WEEKDAYS[best]!;
}

/** The squares' four steps: none, one, two, three or more. */
export const heatLevel = (count: number | null): 0 | 1 | 2 | 3 =>
  !count ? 0 : count >= 3 ? 3 : (count as 1 | 2);

/** Each value's part of the total; null when the total isn't positive. */
export function shares(values: (number | null)[]): (number | null)[] {
  const total = sumOrNull(values) ?? 0;
  return values.map((value) =>
    total > 0 && value !== null ? value / total : null,
  );
}
