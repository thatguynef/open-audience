// The Competition tab for one filter (all platforms or one), from the data
// the server sends once. Brands keep their colour across filters: yours is
// ink, competitors take chart slots in the order they were added.

import { combine, median, sumOrNull, type PeriodStats } from "./metrics";
import { PLATFORMS, type Platform } from "./platforms";

type GrowthLine = { date: string; value: number }[];

export interface AccountView {
  id: string;
  platform: Platform;
  handle: string;
  url: string;
  displayName: string | null;
  avatarUrl: string | null;
  lastSnapshotAt: string | null;
  lastError: string | null;
  /** Its older posts are still coming in. */
  readingHistory: boolean;
  /** Its oldest stored post, while older ones are coming in. */
  historyFrom: string | null;
  current: PeriodStats;
  previous: PeriodStats;
  growth: GrowthLine | null;
  /** Posts on each day of the period; null where it can't be known. */
  daily: (number | null)[];
  /** An X account's replies to other people's posts; a period not read back to has none. */
  replies?: { current: number | null; previous: number | null } | null;
}

export interface BrandView {
  /** "own" for the project itself. */
  id: string;
  name: string;
  isOwn: boolean;
  avatarUrl: string | null;
  accounts: AccountView[];
}

export type PlatformFilter = "all" | Platform;

/** Competitors' colours in the order they were added: pink, orange, blue, green, amber. */
const COMPETITOR_SLOTS = [5, 2, 1, 3, 4];
const chartSlot = (index: number) =>
  `var(--chart-${COMPETITOR_SLOTS[index % COMPETITOR_SLOTS.length]})`;

/** Growth lines summed by date; an account joins at 0 on its first reading, so it adds no jump. */
export function sumGrowth(series: (GrowthLine | null)[]): GrowthLine | null {
  const present = series.filter((line): line is GrowthLine => !!line);
  if (!present.length) return null;
  const dates = [
    ...new Set(present.flatMap((line) => line.map((point) => point.date))),
  ].sort();
  const cursors = present.map(() => -1);
  return dates.map((date) => {
    let value = 0;
    present.forEach((line, i) => {
      let at = cursors[i]!;
      while (at + 1 < line.length && line[at + 1]!.date <= date) at += 1;
      cursors[i] = at;
      value += line[at]?.value ?? 0;
    });
    return { date, value };
  });
}

export function sumDaily(list: (number | null)[][]): (number | null)[] {
  const length = Math.max(0, ...list.map((daily) => daily.length));
  return Array.from({ length }, (_, day) =>
    sumOrNull(list.map((daily) => daily[day])),
  );
}

/** Several accounts' periods as one, with engagement for each. */
export function brandTotals(accounts: AccountView[]) {
  const current = combine(accounts.map((account) => account.current));
  const previous = combine(accounts.map((account) => account.previous));
  return {
    current,
    previous,
    er: current.engagementRate,
    erPrevious: previous.engagementRate,
    replies: brandReplies(accounts),
  };
}

/** Replies of the brand's X accounts, known only when each one's are. */
function brandReplies(accounts: AccountView[]) {
  const x = accounts.filter((account) => account.platform === "x");
  if (!x.length) return null;
  const sum = (pick: "current" | "previous") =>
    x.reduce<number | null>((total, account) => {
      const value = account.replies?.[pick] ?? null;
      return total === null || value === null ? null : total + value;
    }, 0);
  return { current: sum("current"), previous: sum("previous") };
}

export function competitionView(brands: BrandView[], filter: PlatformFilter) {
  const platforms = PLATFORMS.filter((platform) =>
    brands.some((brand) =>
      brand.accounts.some((account) => account.platform === platform),
    ),
  );
  let competitorIndex = 0;
  const shown = brands.map((brand) => {
    const color = brand.isOwn
      ? "var(--foreground)"
      : chartSlot(competitorIndex++);
    const accounts = brand.accounts.filter(
      (account) => filter === "all" || account.platform === filter,
    );
    const byPlatform = Object.fromEntries(
      platforms.map((platform) => [
        platform,
        brand.accounts.find((account) => account.platform === platform) ?? null,
      ]),
    ) as Record<Platform, AccountView | null>;
    return {
      ...brand,
      color,
      accounts,
      byPlatform,
      ...brandTotals(accounts),
      growth: sumGrowth(accounts.map((account) => account.growth)),
      daily: sumDaily(accounts.map((account) => account.daily)),
    };
  });
  const you = shown.find((brand) => brand.isOwn)!;
  const rivals = shown.filter((brand) => !brand.isOwn && brand.accounts.length);
  const medianOf = (pick: (brand: (typeof shown)[number]) => number | null) => {
    const values = rivals
      .map(pick)
      .filter((value): value is number => value !== null);
    return { value: median(values), of: values.length };
  };
  return {
    platforms,
    brands: shown,
    you,
    /** Brands with an account on the filtered platform: the rows a table shows. */
    present: shown.filter((brand) => brand.accounts.length),
    medians: {
      newFollowers: medianOf((brand) => brand.current.newFollowers),
      posts: medianOf((brand) => brand.current.posts),
      er: medianOf((brand) => brand.er),
    },
  };
}

export type CompetitionView = ReturnType<typeof competitionView>;
