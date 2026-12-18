import type { CSSProperties, ReactNode } from "react";
import { useState } from "react";
import { cn } from "cn";
import {
  WEEKDAYS,
  daysWithPost,
  mostActiveWeekday,
  weekdaysFrom,
} from "@/lib/metrics";
import { DAY, type Period } from "@/lib/periods";
import { PLATFORM_SPECS, platformColor, type Platform } from "@/lib/platforms";
import {
  EmptyState,
  formatCount,
  formatSigned,
  shortDate,
  tableHead,
  tableRow,
} from "./bits";
import {
  Card,
  axisLabel,
  dayInset,
  dayTitle,
  formatDecimal,
  formatRate,
  leadingDays,
  postingFigures,
  tableFigure,
  useDailyReadTime,
} from "./blocks";
import { BarChart } from "./charts";
import { ChartWaitingIllustration, PostsIllustration } from "./Illustrations";
import { Track } from "./ProjectHeader";
import { Button } from "./ui/button";

type WeekStart = "monday" | "sunday";

const dayOf = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

/** The period's dates as weeks from each week's first day, padded with nulls before the first and after the last day. */
function weeks(
  dates: string[],
  weekStart: WeekStart,
): { start: string; days: (string | null)[] }[] {
  const lead = leadingDays(dates[0]!, weekStart);
  const cells: (string | null)[] = [...Array(lead).fill(null), ...dates];
  while (cells.length % 7) cells.push(null);
  const first = Date.parse(`${dates[0]}T00:00:00Z`) - lead * DAY;
  return Array.from({ length: cells.length / 7 }, (_, i) => ({
    start: new Date(first + i * 7 * DAY).toISOString().slice(0, 10),
    days: cells.slice(i * 7, i * 7 + 7),
  }));
}

/** A day's cell: neutral with no post, a tint of the platform's colour with one, the colour itself with more, outlined when unknown. */
function cell(platform: Platform, count: number | null) {
  if (count === null) return { className: cn("bg-transparent", dayInset) };
  if (count === 0) return { className: cn("bg-heat-0", dayInset) };
  const color = platformColor(platform);
  const style: CSSProperties =
    count === 1
      ? {
          background: `color-mix(in oklab, ${color} var(--cell-tint), var(--card))`,
          color: "var(--foreground)",
        }
      : {
          background: `color-mix(in oklab, ${color} var(--cell-depth), black)`,
          color: `var(--cell-on-${platform}, var(--cell-on))`,
        };
  return { className: "", style };
}

interface CalendarProps {
  platform: Platform;
  dates: string[];
  counts: Map<string, number | null>;
  weekStart: WeekStart;
}

/** A day with its count in it, zero left blank; a `square` holds no count. */
function DayCell({
  platform,
  date,
  counts,
  square = false,
}: {
  platform: Platform;
  date: string;
  counts: Map<string, number | null>;
  square?: boolean;
}) {
  const count = counts.get(date) ?? null;
  const { className, style } = cell(platform, count);
  return (
    <span
      title={dayTitle(date, count)}
      style={style}
      className={cn(
        square
          ? "aspect-square w-full max-w-5 rounded-[4px]"
          : "flex h-7.5 min-w-0 flex-1 basis-0 items-center justify-center rounded-[5px] font-mono text-[11px] leading-3.5 font-medium tabular-nums",
        className,
      )}
    >
      {!square && count ? formatCount(count) : null}
    </span>
  );
}

/** Seven days in one row, each with its weekday under it. */
function WeekCalendar({ platform, dates, counts }: CalendarProps) {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex gap-1.25">
        {dates.map((date) => (
          <DayCell key={date} platform={platform} date={date} counts={counts} />
        ))}
      </div>
      <div aria-hidden className="flex gap-1.25">
        {dates.map((date) => (
          <span
            key={date}
            className={cn(axisLabel, "flex-1 basis-0 text-center")}
          >
            {WEEKDAYS[dayOf(date)]}
          </span>
        ))}
      </div>
    </div>
  );
}

/** A month as week rows, each named by its first day, with the weekdays across. */
function MonthCalendar({ platform, dates, counts, weekStart }: CalendarProps) {
  return (
    <div className="flex flex-col gap-1.25">
      <div aria-hidden className="flex items-center gap-1.25">
        <span className="w-13 shrink-0" />
        {weekdaysFrom(weekStart).map((day) => (
          <span
            key={day}
            className={cn(axisLabel, "flex-1 basis-0 text-center")}
          >
            {day}
          </span>
        ))}
      </div>
      {weeks(dates, weekStart).map(({ start, days }) => (
        <div key={start} className="flex items-center gap-1.25">
          <span aria-hidden className={cn(axisLabel, "w-13 shrink-0")}>
            {shortDate(start)}
          </span>
          {days.map((date, i) =>
            date ? (
              <DayCell
                key={date}
                platform={platform}
                date={date}
                counts={counts}
              />
            ) : (
              <span key={`blank-${i}`} className="flex-1 basis-0" />
            ),
          )}
        </div>
      ))}
    </div>
  );
}

/** A season as squares: a column a week, a row a weekday, months along the top. */
function SeasonCalendar({ platform, dates, counts, weekStart }: CalendarProps) {
  const columns = weeks(dates, weekStart).map((week) => week.days);
  const grid = {
    gridTemplateColumns: `30px repeat(${columns.length}, minmax(0, 1fr))`,
  };
  const monthOf = (week: (string | null)[]) =>
    week.find((date) => date !== null)!.slice(0, 7);
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className="grid gap-x-1" style={grid}>
        <span />
        {columns.map((week, i) => (
          <span
            key={i}
            className={cn(axisLabel, "overflow-visible whitespace-nowrap")}
          >
            {i === 0 || monthOf(week) !== monthOf(columns[i - 1]!)
              ? new Date(`${monthOf(week)}-01T00:00:00Z`).toLocaleDateString(
                  "en",
                  { month: "short", timeZone: "UTC" },
                )
              : ""}
          </span>
        ))}
      </div>
      <div className="grid grid-flow-col grid-rows-7 gap-1" style={grid}>
        {weekdaysFrom(weekStart).map((day) => (
          <span
            key={day}
            aria-hidden
            className={cn(
              axisLabel,
              "flex items-center normal-case",
              ["Mon", "Wed", "Fri"].includes(day) ? "" : "invisible",
            )}
          >
            {day}
          </span>
        ))}
        {columns.flatMap((week, i) =>
          week.map((date, j) =>
            date ? (
              <DayCell
                key={date}
                platform={platform}
                date={date}
                counts={counts}
                square
              />
            ) : (
              <span key={`blank-${i}-${j}`} />
            ),
          ),
        )}
      </div>
    </div>
  );
}

function Figures({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-5">
      {rows.map(([name, value]) => (
        <div key={name} className="flex flex-col gap-1">
          <dt className="text-xs leading-4 text-muted-foreground">{name}</dt>
          <dd className="font-mono text-base leading-5.5">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const DAY_NAMES: Record<string, string> = {
  Sun: "Sundays",
  Mon: "Mondays",
  Tue: "Tuesdays",
  Wed: "Wednesdays",
  Thu: "Thursdays",
  Fri: "Fridays",
  Sat: "Saturdays",
};

/** Posts per day as cells in the platform's colour, shaped by the period, with the posting rhythm under them. */
export function PostingCard({
  platform,
  posts,
  daily,
  period,
}: {
  platform: Platform;
  posts: number | null;
  daily: (number | null)[];
  period: { days: Period; dates: string[]; weekStart: WeekStart };
}) {
  const { dates, days, weekStart } = period;
  const props: CalendarProps = {
    platform,
    dates,
    counts: new Map(dates.map((date, i) => [date, daily[i] ?? null])),
    weekStart,
  };
  const figures = postingFigures(posts, daily);
  const observed = daily.filter((count) => count !== null).length;
  const readTime = useDailyReadTime();
  const busiest = mostActiveWeekday(daily, dates, weekStart);
  return (
    <Card title="Posting activity" className="gap-5 self-stretch">
      {!observed ? (
        <EmptyState
          inset
          illustration={<ChartWaitingIllustration />}
          title="Posting days show after the first read"
          why={`The daily read runs at ${readTime}.`}
        />
      ) : (
        <div className="flex flex-col gap-6 pt-2">
          {days === 7 ? (
            <WeekCalendar {...props} />
          ) : days === 30 ? (
            <MonthCalendar {...props} />
          ) : (
            <SeasonCalendar {...props} />
          )}
          <Figures
            rows={[
              days === 7
                ? ["Posts", formatCount(posts)]
                : ["Posts per week", figures.perWeek],
              ["Days with a post", `${daysWithPost(daily)} of ${observed}`],
              ["Current streak", figures.streak],
              ["Most active", busiest ? DAY_NAMES[busiest]! : "–"],
            ]}
          />
        </div>
      )}
    </Card>
  );
}

/** Each day's engagement rate as a bar in the platform's colour; days without posts stay on the baseline. */
export function EngagementCard({
  platform,
  engagement,
}: {
  platform: Platform;
  engagement: { date: string; rate: number | null; posts: number }[];
}) {
  const rated = engagement.some((day) => day.rate !== null);
  return (
    <Card title="Engagement rate">
      {rated ? (
        <BarChart
          label="Engagement rate per day"
          color={platformColor(platform)}
          format={(value) =>
            `${Number.isInteger(value) ? value : formatDecimal(value)}%`
          }
          bars={engagement.map((day) => ({ date: day.date, value: day.rate }))}
          describe={(i) => {
            const day = engagement[i]!;
            return (
              <span className="flex items-center gap-2">
                <span className="text-faint">{shortDate(day.date)}</span>
                <span className="font-mono">
                  {day.rate !== null
                    ? formatRate(day.rate)
                    : day.posts
                      ? "No rated posts"
                      : "No posts"}
                </span>
                {day.posts ? (
                  <span className="font-mono text-faint">
                    {day.posts} post{day.posts === 1 ? "" : "s"}
                  </span>
                ) : null}
              </span>
            );
          }}
        />
      ) : (
        <EmptyState
          inset
          illustration={<PostsIllustration />}
          title={
            PLATFORM_SPECS[platform].metrics.length
              ? "Bars show on days with a post"
              : `${PLATFORM_SPECS[platform].label} doesn't share likes or comments`
          }
          why={
            PLATFORM_SPECS[platform].metrics.length
              ? "No post in this period has any yet."
              : "Followers and posts still show above."
          }
        />
      )}
    </Card>
  );
}

interface PostRow {
  postId: string;
  url: string;
  text: string | null;
  day: string | null;
  /** False: the numbers are what the post gained in the period. */
  publishedInPeriod: boolean;
  views: number | null;
  likes: number | null;
  comments: number | null;
  engagementRate: number | null;
}

/** "today", "yesterday" or "12 days ago". */
function daysAgo(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / DAY);
  return days <= 0 ? "today" : days === 1 ? "yesterday" : `${days} days ago`;
}

/** The period's best posts or its newest, with what each got. */
export function PostsCard({
  platform,
  top,
  recent,
  days,
  lastPostAt,
  onShowLonger,
}: {
  platform: Platform;
  top: PostRow[];
  recent: PostRow[];
  days: Period;
  lastPostAt: string | null;
  onShowLonger: () => void;
}) {
  const [shown, setShown] = useState<"top" | "recent">(
    recent.length || !top.length ? "recent" : "top",
  );
  const none = !top.length && !recent.length;
  const posts = shown === "top" ? top : recent;
  let body: ReactNode;
  if (none || (shown === "recent" && !recent.length)) {
    body = (
      <EmptyState
        inset
        illustration={<PostsIllustration />}
        title={`No posts in the last ${days} days`}
        why={
          lastPostAt
            ? `Last post: ${daysAgo(lastPostAt)}`
            : "No posts read yet."
        }
        action={
          days === 90 ? undefined : (
            <Button variant="outline" onClick={onShowLonger}>
              Show 90 days
            </Button>
          )
        }
      />
    );
  } else if (!posts.length) {
    body = (
      <EmptyState
        inset
        illustration={<PostsIllustration />}
        title="Top ranks posts by likes, comments, shares or views"
        why="None from this period has any yet."
      />
    );
  } else {
    body = <PostsTable posts={posts} />;
  }
  return (
    <Card
      title="Posts"
      flush
      headerClassName="pt-5 pb-3"
      aside={
        <Track
          label="Posts"
          options={[
            { value: "recent", label: "Recent" },
            { value: "top", label: "Top" },
          ]}
          value={shown}
          onChange={setShown}
          disabled={none}
        />
      }
    >
      {body}
    </Card>
  );
}

function PostsTable({ posts }: { posts: PostRow[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[720px] table-fixed text-sm">
        <thead>
          <tr className={tableHead}>
            <th className="pl-5 text-left font-normal">Post</th>
            <th className="w-35 text-right font-normal">Views</th>
            <th className="w-30 text-right font-normal">Likes</th>
            <th className="w-30 text-right font-normal">Comments</th>
            <th className="w-30 pr-5 text-right font-normal">Eng. rate</th>
          </tr>
        </thead>
        <tbody>
          {posts.map((post) => {
            const figure = (value: number | null) =>
              post.publishedInPeriod
                ? formatCount(value, true)
                : formatSigned(value);
            return (
              <tr key={post.postId} className={cn(tableRow, "h-15.5")}>
                <td className="pl-5">
                  <span className="flex min-w-0 flex-col gap-0.75">
                    <a
                      href={post.url}
                      target="_blank"
                      rel="noreferrer"
                      className="truncate text-[13px] leading-4.5 font-medium hover:underline"
                    >
                      {post.text ?? "Post"}
                    </a>
                    <span className="text-xs leading-4 text-muted-foreground">
                      {shortDate(post.day)}
                    </span>
                  </span>
                </td>
                <td className={cn(tableFigure, "text-right")}>
                  {figure(post.views)}
                </td>
                <td className={cn(tableFigure, "text-right")}>
                  {figure(post.likes)}
                </td>
                <td className={cn(tableFigure, "text-right")}>
                  {figure(post.comments)}
                </td>
                <td className={cn(tableFigure, "pr-5 text-right")}>
                  {formatRate(post.engagementRate)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
