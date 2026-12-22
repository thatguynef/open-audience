import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PlatformBadge } from "@/client/components/PlatformIcon";
import { engagementRate, percentDelta, pointDelta } from "@/lib/metrics";
import { PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import type { accountsTab, competitionTab, topPosts } from "@/server/tabs";
import json from "./demo/data.json";

// The page shows the demo's own numbers, so its sections and the app window
// under the headline always agree.
const data = json as unknown as {
  shell: { id: string }[];
  accounts: Record<string, Record<30, Awaited<ReturnType<typeof accountsTab>>>>;
  competition: Record<
    string,
    Record<30, Awaited<ReturnType<typeof competitionTab>>>
  >;
  topPosts: Pick<
    Awaited<ReturnType<typeof topPosts>>[number],
    "platform" | "text" | "views"
  >[];
};
const project = data.shell[0]!.id;

export const number = (value: number) => value.toLocaleString("en-US");

export const dollars = (value: number) => `$${value.toFixed(2)}`;

/** What reading one account every day costs in a month, in dollars. */
export const monthlyCost = (platform: Platform) =>
  PLATFORM_SPECS[platform].usdPerRead * 30;

export const label = (platform: Platform) => PLATFORM_SPECS[platform].label;

export const badge = (platform: Platform, size: number) =>
  renderToStaticMarkup(createElement(PlatformBadge, { platform, size }));

/** The project's accounts, the biggest first. */
export const accounts = data.accounts[project]![30].accounts;

export const topPostsOfTheWeek = data.topPosts;

/** Each brand on X, over the last 30 days. */
export const onX = data.competition[project]![30].brands.map((brand) => {
  const account = brand.accounts.find(({ platform }) => platform === "x")!;
  const { current, previous, replies } = account;
  const rate = engagementRate(current);
  return {
    name: brand.name,
    you: brand.isOwn,
    avatar: account.avatarUrl!,
    growth: account.growth!,
    followers: current.followers!,
    gained: current.newFollowers!,
    posts: current.posts!,
    cells: [
      {
        label: "New followers",
        text: `+${number(current.newFollowers!)}`,
        delta: percentDelta(current.newFollowers, previous.newFollowers),
        unit: "%",
      },
      {
        label: "Posts",
        text: number(current.posts!),
        delta: percentDelta(current.posts, previous.posts),
        unit: "%",
      },
      {
        label: "Replies",
        text: number(replies!.current!),
        delta: percentDelta(replies!.current, replies!.previous),
        unit: "%",
      },
      {
        label: "Eng. rate",
        text: `${rate!.toFixed(1)}%`,
        delta: pointDelta(rate, engagementRate(previous)),
        unit: "",
      },
      {
        label: "Views / post",
        text: number(Math.round(current.viewsPerPost!)),
        delta: percentDelta(current.viewsPerPost, previous.viewsPerPost),
        unit: "%",
      },
    ],
  };
});
