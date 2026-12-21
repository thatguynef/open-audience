import { getRouteApi } from "@tanstack/react-router";
import { useState, type CSSProperties, type ReactNode } from "react";
import { Clock, MoreHorizontal } from "lucide-react";
import { cn } from "cn";
import { Button } from "@/client/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/client/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/client/components/ui/dropdown-menu";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui/popover";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/client/components/ui/tooltip";
import { brandTotals, sumDaily, type AccountView } from "@/lib/competition";
import {
  WEEKDAYS,
  followerGrowth,
  heatLevel,
  ifCovered,
  mostActiveWeekday,
  perPost,
  percentDelta,
  pointDelta,
  postsPerDay,
  shares,
  streak,
  weekdaysFrom,
} from "@/lib/metrics";
import { LineChart } from "./charts";
import { ChartWaitingIllustration } from "./Illustrations";
import {
  EmptyState,
  figure,
  focusRing,
  formatCount,
  formatSigned,
  shortDate,
  touchTarget,
} from "./bits";

// The project pages' vocabulary, from the Paper prototype: white cards on the
// panel, sentence-case titles, mono figures, green up and amber down.

export function Card({
  title,
  aside,
  flush = false,
  className,
  headerClassName = "py-4",
  children,
}: {
  title?: ReactNode;
  aside?: ReactNode;
  flush?: boolean;
  className?: string;
  /** A flush card's header padding, top and bottom. */
  headerClassName?: string;
  children: ReactNode;
}) {
  return (
    <section
      className={cn(
        "flex min-w-0 flex-col rounded-xl border border-border bg-card",
        flush ? undefined : "gap-3.5 p-5",
        className,
      )}
    >
      {title ? (
        <header
          className={cn(
            "flex items-center justify-between gap-3",
            flush ? cn("px-5", headerClassName) : undefined,
          )}
        >
          <h2 className="text-[15px] leading-[18px] font-semibold">{title}</h2>
          {aside ? (
            <div className="flex items-center gap-2 text-xs">{aside}</div>
          ) : null}
        </header>
      ) : null}
      {children}
    </section>
  );
}

export function formatDecimal(value: number, digits = 1): string {
  return value.toLocaleString("en", {
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

export function formatRate(value: number | null): string {
  if (value === null) return "–";
  return value > 0 && value < 0.05 ? "<0.1%" : `${formatDecimal(value)}%`;
}

/** A share as a whole percent; a sliver above 0 is "<1%", not "0%". */
const formatShare = (share: number) =>
  share > 0 && share < 0.005 ? "<1%" : `${Math.round(share * 100)}%`;

/** A per-post or per-day figure: whole above 10, one decimal below. */
export function formatAverage(value: number | null): string {
  if (value === null) return "–";
  return Math.abs(value) >= 10
    ? formatCount(Math.round(value))
    : formatDecimal(value);
}

/** The size of a change: "12%", "4.5%", "<0.1%", or bare points. */
function deltaText(value: number, unit: "%" | "pt"): string {
  const size = Math.abs(value);
  const shown =
    size < 0.05
      ? "<0.1"
      : size < 10 || unit === "pt"
        ? formatDecimal(size)
        : String(Math.round(size));
  return unit === "%" ? `${shown}%` : shown;
}

/**
 * ▲ green or ▼ amber with the size of the change, a gray 0 without one;
 * nothing when it can't be known. With `label`, the words stand in for the size: "▲ ahead".
 */
export function DeltaMark({
  value,
  unit = "%",
  label,
}: {
  value: number | null;
  /** "%" for a percent change, "pt" for engagement-rate points (shown bare). */
  unit?: "%" | "pt";
  label?: string;
}) {
  if (value === null || !Number.isFinite(value)) return null;
  if (value === 0 && !label)
    return (
      <span className="font-mono text-xs text-muted-foreground">
        {unit === "%" ? "0%" : "0"}
      </span>
    );
  const up = value > 0;
  return (
    <span
      className={cn(
        "font-mono text-xs whitespace-nowrap",
        label && "leading-4",
        up ? "text-up" : "text-down",
      )}
    >
      <span aria-hidden>{up ? "▲" : "▼"} </span>
      <span className="sr-only">{up ? "up " : "down "}</span>
      {label ?? deltaText(value, unit)}
    </span>
  );
}

/** A table cell: the figure, and its change beside it in a fixed column. */
export function DeltaCell({
  value,
  delta,
  unit = "%",
  className,
}: {
  value: string;
  delta: number | null;
  unit?: "%" | "pt";
  className?: string;
}) {
  return (
    <td className={cn("text-right whitespace-nowrap", className)}>
      <span className="inline-flex items-center justify-end gap-1.5">
        <span
          className={cn(
            tableFigure,
            value === "–" && "text-[13px] text-muted-foreground",
          )}
        >
          {value}
        </span>
        <SmallDelta value={delta} unit={unit} />
      </span>
    </td>
  );
}

/** A table cell's figure: mono at the regular weight. */
export const tableFigure = "font-mono text-sm leading-[18px] tabular-nums";

/** The change beside a table figure: an 8px arrow and the size in a fixed column. */
function SmallDelta({
  value,
  unit,
}: {
  value: number | null;
  unit: "%" | "pt";
}) {
  if (value === null || !Number.isFinite(value) || value === 0) {
    return <span aria-hidden className="w-[calc(22px+14px)]" />;
  }
  const up = value > 0;
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 font-mono",
        up ? "text-up" : "text-down",
      )}
    >
      <span aria-hidden className="text-[8px] leading-[10px]">
        {up ? "▲" : "▼"}
      </span>
      <span className="sr-only">{up ? "up " : "down "}</span>
      <span className="min-w-[22px] text-right text-[11px] leading-[14px] whitespace-pre">
        {deltaText(value, unit)}
      </span>
    </span>
  );
}

/** A figure in a stat strip: its name, the value with its change, and a line under it. */
export function StatCell({
  label,
  value,
  delta,
  note,
}: {
  label: ReactNode;
  value: string;
  delta?: ReactNode;
  note?: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-1.5 px-5 py-4">
      <div className="text-[13px] leading-4 text-muted-foreground">{label}</div>
      <div className="flex items-baseline gap-2.5">
        <span
          className={cn(figure, "text-2xl leading-[30px] tracking-[-0.02em]")}
        >
          {value}
        </span>
        {delta}
      </div>
      {/* The padding keeps a focus ring inside the truncated line. */}
      <div className="-m-1.5 min-h-7 truncate p-1.5 text-xs leading-4 text-faint">
        {note}
      </div>
    </div>
  );
}

/** "12 a day", "7 new a day", "<0.1 a day", or null when it can't be known. */
function aDay(rate: number | null, what?: string): string | null {
  if (rate === null) return null;
  const size = rate > 0 && rate < 0.1 ? "<0.1" : formatAverage(rate);
  return what ? `${size} ${what} a day` : `${size} a day`;
}

/** Replies to other people's posts in the period and the one before; null where they weren't read back that far. */
interface ReplyCounts {
  current: number | null;
  previous: number | null;
  perDay: number | null;
}

/** Followers, posts, engagement rate and views of these accounts over the period, each against the period before; an X account's replies too. */
export function PeriodStrip({
  accounts,
  replies,
}: {
  accounts: AccountView[];
  replies?: ReplyCounts | null;
}) {
  const totals = brandTotals(accounts);
  const { current, previous } = totals;
  const { coveredDays } = current;
  const followersPerDay =
    current.newFollowers === null || coveredDays <= 0
      ? null
      : current.newFollowers === 0
        ? "No change"
        : aDay(current.newFollowers / coveredDays, "new");
  const interactions = perPost(current.interactions, current.postsWithMetrics);
  return (
    <StatStrip>
      <StatCell
        label="Followers"
        value={formatCount(current.followers, true)}
        delta={<DeltaMark value={followerGrowth(current)} />}
        note={followersPerDay}
      />
      <StatCell
        label="Posts"
        value={formatCount(current.posts)}
        delta={
          <DeltaMark
            value={percentDelta(
              current.posts,
              ifCovered(previous, previous.posts),
            )}
          />
        }
        note={aDay(
          postsPerDay(
            current.posts,
            sumDaily(accounts.map((account) => account.daily)),
          ),
        )}
      />
      {replies ? (
        <StatCell
          label="Replies"
          value={formatCount(replies.current)}
          delta={
            <DeltaMark
              value={percentDelta(replies.current, replies.previous)}
            />
          }
          note={aDay(replies.perDay)}
        />
      ) : null}
      <StatCell
        label="Engagement rate"
        value={formatRate(totals.er)}
        delta={
          <DeltaMark
            value={pointDelta(
              totals.er,
              ifCovered(previous, totals.erPrevious),
            )}
            unit="pt"
          />
        }
        note={
          interactions === null
            ? null
            : `${formatAverage(interactions)} interactions per post`
        }
      />
      <StatCell
        label="Views"
        value={formatCount(current.views)}
        delta={
          <DeltaMark
            value={percentDelta(
              current.views,
              ifCovered(previous, previous.views),
            )}
          />
        }
        note={
          current.viewsPerPost === null
            ? null
            : `${formatAverage(current.viewsPerPost)} per post`
        }
      />
    </StatStrip>
  );
}

export function StatStrip({ children }: { children: ReactNode }) {
  return (
    <div className="grid grid-cols-2 rounded-xl border border-border bg-card max-lg:[&>*:nth-child(n+3)]:border-t max-lg:[&>*:last-child:nth-child(odd)]:col-span-2 lg:flex lg:divide-x [&>*]:border-border lg:[&>*]:border-t-0 lg:divide-border">
      {children}
    </div>
  );
}

/** A number beside a tab or a label: "Accounts 5". */
export function CountPill({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex h-[18px] items-center rounded-[9px] bg-card px-1.5 font-mono text-[11px] leading-[14px] text-muted-foreground dark:bg-foreground/[0.08]">
      {children}
    </span>
  );
}

/** The ⋯ on a row: Edit and Remove. */
export function RowMenu({
  label,
  onEdit,
  onRemove,
}: {
  label: string;
  onEdit?: () => void;
  onRemove: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={label}
        className={cn(
          "flex size-7 shrink-0 items-center justify-center rounded-[7px] text-faint group-hover/row:text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground focus-visible:text-foreground data-[popup-open]:bg-foreground/[0.06] data-[popup-open]:text-foreground",
          focusRing,
          touchTarget,
        )}
      >
        <MoreHorizontal aria-hidden className="size-4" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-35">
        {onEdit ? (
          <DropdownMenuItem onClick={onEdit}>Edit</DropdownMenuItem>
        ) : null}
        <DropdownMenuItem variant="destructive" onClick={onRemove}>
          Remove
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** What a failed call said: a validation error's first issue, not its JSON. */
export function errorText(cause: unknown): string {
  if (!(cause instanceof Error)) return "That didn't work. Try again.";
  try {
    const issues: unknown = JSON.parse(cause.message);
    if (Array.isArray(issues) && typeof issues[0]?.message === "string")
      return issues[0].message;
  } catch {
    // Not a validation error.
  }
  return cause.message;
}

/** Asks before something that can't be undone; the button says what happens. */
export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  body,
  action,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  body: ReactNode;
  action: string;
  onConfirm: () => Promise<unknown>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        onOpenChange(next);
        if (!next) setError(null);
      }}
    >
      <DialogContent
        className="gap-1.5 pt-6 sm:max-w-100"
        showCloseButton={false}
      >
        <DialogHeader className="mb-0">
          <DialogTitle>{title}</DialogTitle>
        </DialogHeader>
        <div className="text-sm leading-5 text-muted-foreground">{body}</div>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <DialogFooter className="mt-5">
          <DialogClose render={<Button variant="outline" />}>
            Cancel
          </DialogClose>
          <Button
            variant="destructive"
            disabled={busy}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm();
                onOpenChange(false);
              } catch (cause) {
                setError(errorText(cause));
              } finally {
                setBusy(false);
              }
            }}
          >
            {action}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

const POSTS_FAILED = "Read the profile, not its posts: ";

/** What went wrong in a read: a few words, and the details behind them. */
export interface ReadWarning {
  label: string;
  details: string[];
}

/** "Posts not read", with what treg or the platform said. */
export const readWarning = (error: string): ReadWarning =>
  error.startsWith(POSTS_FAILED)
    ? { label: "Posts not read", details: [error.slice(POSTS_FAILED.length)] }
    : { label: "Not read", details: [error] };

/** "Updated today at 06:00" in the organization's time zone. */
export function UpdatedFooter({
  lastReadAt,
  timezone,
  status,
  reading,
  warning,
  children,
}: {
  lastReadAt: string | null;
  timezone: string;
  /** What went wrong in the last read; the clock turns amber. */
  warning?: ReadWarning;
  /** Beside the time, such as the accounts still being read. */
  status?: ReactNode;
  /** Accounts are being read now: "Not read yet" would be wrong. */
  reading?: boolean;
  children?: ReactNode;
}) {
  const readTime = useDailyReadTime();
  return (
    <div className="flex min-h-4 flex-wrap items-center justify-between gap-3 text-xs leading-4 text-muted-foreground">
      <span className="flex flex-wrap items-center gap-x-3 gap-y-1">
        {/* While a first read runs, its status says so instead. */}
        {lastReadAt || warning || !reading ? (
          <span className="flex items-start gap-1.5">
            <Clock
              aria-hidden
              className={cn(
                "mt-0.5 size-3 shrink-0",
                warning && "text-warning",
              )}
              strokeWidth={2.2}
            />
            <span>
              {lastReadAt
                ? `Updated ${readDay(lastReadAt, timezone)}`
                : !warning &&
                  `Not read yet. The first read runs at ${readTime}.`}
              {lastReadAt && warning ? " · " : null}
              {warning ? (
                <Popover>
                  <PopoverTrigger
                    openOnHover
                    delay={100}
                    className={cn(
                      "underline decoration-dotted decoration-1 underline-offset-4 hover:decoration-foreground",
                      focusRing,
                    )}
                  >
                    {warning.label}
                  </PopoverTrigger>
                  <PopoverContent
                    align="start"
                    className="w-72 gap-1.5 rounded-[10px] px-3.5 py-3 text-xs leading-4 shadow-[0_8px_24px_rgb(0_0_0/0.1)]"
                  >
                    {warning.details.map((detail) => (
                      <p key={detail}>{detail}</p>
                    ))}
                  </PopoverContent>
                </Popover>
              ) : null}
            </span>
          </span>
        ) : null}
        {status}
      </span>
      {children}
    </div>
  );
}

const shell = getRouteApi("/_app");

/** The hour of the daily read, in UTC. */
export const DAILY_READ_UTC_HOUR = 6;

/** The daily read's time in the organization's time zone, such as "07:00". */
export function useDailyReadTime(): string {
  const { timezone } = shell.useLoaderData();
  const at = new Date();
  at.setUTCHours(DAILY_READ_UTC_HOUR, 0, 0, 0);
  return clockTime(at, timezone);
}

/** "06:00" in the time zone. */
export const clockTime = (date: Date, timeZone: string) =>
  date.toLocaleTimeString("en-GB", {
    timeZone,
    hour: "2-digit",
    minute: "2-digit",
  });

/** "today at 06:00", "yesterday at 06:00" or "Dec 12 at 06:00" in the time zone. */
export function readDay(iso: string, timeZone: string): string {
  const date = new Date(iso);
  const day = (value: Date) => value.toLocaleDateString("en-CA", { timeZone });
  const time = clockTime(date, timeZone);
  const now = new Date();
  if (day(date) === day(now)) return `today at ${time}`;
  if (day(date) === day(new Date(now.getTime() - 86_400_000)))
    return `yesterday at ${time}`;
  return `${date.toLocaleDateString("en", { timeZone, month: "short", day: "numeric" })} at ${time}`;
}

const HEAT = ["bg-heat-0", "bg-heat-1", "bg-heat-2", "bg-heat-3"] as const;

function HeatLegend() {
  return (
    <span className="flex items-center gap-1.5 text-xs leading-4 text-faint">
      Less
      {HEAT.map((tone) => (
        <span
          key={tone}
          aria-hidden
          className={cn(
            "size-2.5 rounded-[3px] shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)]",
            tone,
          )}
        />
      ))}
      More
    </span>
  );
}

/**
 * Each day gets an equal share of the track with its square centred in it, so
 * 7, 30 or 90 days spread over the whole width. A square is 16px, or the
 * day's width less 2px when days are narrower than that. On a phone longer
 * periods wrap into week rows, seven days across.
 */
const dayColumns = (days: number) =>
  ({ "--days": `repeat(${days}, minmax(0, 1fr))` }) as CSSProperties;
const dayGrid = "grid grid-cols-7 sm:grid-cols-(--days)";
const squareBox = "w-full max-w-4";
const square = `${squareBox} aspect-square rounded-[3px]`;

/** Blank days before the first date, so each phone week row starts on the week's first day. */
export const leadingDays = (first: string, weekStart: "monday" | "sunday") => {
  const day = new Date(`${first}T00:00:00Z`).getUTCDay();
  return weekStart === "monday" ? (day + 6) % 7 : day;
};

const HEAT_TEXT = [
  "",
  "text-heat-1-foreground",
  "text-heat-2-foreground",
  "text-heat-3-foreground",
] as const;

export const dayTitle = (date: string, count: number | null) =>
  `${shortDate(date)}: ${count === null ? "unknown" : `${count} post${count === 1 ? "" : "s"}`}`;

export const dayInset =
  "shadow-[inset_0_0_0_1px_rgb(0_0_0/0.06)] dark:shadow-[inset_0_0_0_1px_rgb(255_255_255/0.08)]";

/** Weekdays and dates under day cells. */
export const axisLabel =
  "font-mono text-[10px] leading-3 tracking-[0.06em] text-faint uppercase";

/**
 * A week as seven wide cells that fill the track, each with its post count;
 * zero days stay blank and unknown days outlined.
 */
function WeekRow({
  daily,
  dates,
  label,
}: {
  daily: (number | null)[];
  dates: string[];
  label: string;
}) {
  return (
    <div role="img" aria-label={label} className="flex min-w-0 flex-1 gap-1.5">
      {daily.map((count, i) => (
        <span
          key={dates[i]}
          title={dayTitle(dates[i]!, count)}
          className={cn(
            "flex h-7 min-w-7 flex-1 items-center justify-center rounded-[6px] font-mono text-[11px] leading-none font-medium tabular-nums",
            dayInset,
            count === null
              ? "bg-transparent"
              : [HEAT[heatLevel(count)], HEAT_TEXT[heatLevel(count)]],
          )}
        >
          {count ? formatCount(count) : null}
        </span>
      ))}
    </div>
  );
}

/** Every day of the week under its cell: "Mon 10", stacked on a phone. */
function WeekTicks({ dates }: { dates: string[] }) {
  return (
    <div aria-hidden className={cn("flex min-w-0 flex-1 gap-1.5", axisLabel)}>
      {dates.map((date) => {
        const day = new Date(`${date}T00:00:00Z`);
        return (
          <span
            key={date}
            className="flex min-w-7 flex-1 items-center justify-center gap-x-1 whitespace-nowrap max-sm:flex-col"
          >
            <span>{WEEKDAYS[day.getUTCDay()]}</span>
            <span>{day.getUTCDate()}</span>
          </span>
        );
      })}
    </div>
  );
}

/** One square per day; unknown days are outlined blanks. */
function HeatRow({
  daily,
  dates,
  label,
  weekStart,
}: {
  daily: (number | null)[];
  dates: string[];
  label: string;
  weekStart: "monday" | "sunday";
}) {
  return (
    <div
      role="img"
      aria-label={label}
      className={cn(
        dayGrid,
        "min-w-0 flex-1 items-center gap-y-0.5 sm:gap-y-0",
      )}
      style={dayColumns(daily.length)}
    >
      {Array.from({ length: leadingDays(dates[0]!, weekStart) }, (_, i) => (
        <span key={`lead-${i}`} className="sm:hidden" />
      ))}
      {daily.map((count, i) => (
        <span key={dates[i]} className="flex justify-center px-px">
          <span
            title={dayTitle(dates[i]!, count)}
            className={cn(
              square,
              dayInset,
              count === null ? "bg-transparent" : HEAT[heatLevel(count)],
            )}
          />
        </span>
      ))}
    </div>
  );
}

/**
 * Dates under the squares, about one a week, each starting at its square's
 * left edge; on a phone, the weekdays under the week rows' columns.
 */
function HeatTicks({
  dates,
  weekStart,
}: {
  dates: string[];
  weekStart: "monday" | "sunday";
}) {
  // A label needs about seven squares of room.
  const step = dates.length > 31 ? 14 : 7;
  const tick = "flex justify-center px-px";
  return (
    <div aria-hidden className={cn("min-w-0 flex-1", axisLabel)}>
      <div className="grid grid-cols-7 sm:hidden">
        {weekdaysFrom(weekStart).map((day) => (
          <span key={day} className={tick}>
            {day}
          </span>
        ))}
      </div>
      <div
        className="grid max-sm:hidden"
        style={{
          gridTemplateColumns: `repeat(${dates.length}, minmax(0, 1fr))`,
        }}
      >
        {dates.map((date, i) => (
          <span key={date} className={tick}>
            <span
              className={cn(squareBox, "overflow-visible whitespace-nowrap")}
            >
              {i % step === 0 ? shortDate(date) : ""}
            </span>
          </span>
        ))}
      </div>
    </div>
  );
}

/** The posts column's width; on a phone it holds only the number. */
const postsWidth = "w-7 sm:w-24";

/** Posts a day and a week, over the days that were observed once there are 3 of them, and the current streak. */
export function postingFigures(posts: number | null, daily: (number | null)[]) {
  const perDay = postsPerDay(posts, daily);
  const run = streak(daily);
  return {
    perDay: perDay === null ? "–" : formatDecimal(perDay),
    perWeek: perDay === null ? "–" : formatDecimal(perDay * 7),
    streak: `${run} day${run === 1 ? "" : "s"}`,
  };
}

/** "21 posts" that opens the streak, busiest day and rates. */
function PostsPopover({
  posts,
  mostActiveDay,
  daily,
  note,
}: {
  posts: number | null;
  mostActiveDay: string | null;
  daily: (number | null)[];
  note?: string;
}) {
  if (posts === null)
    return (
      <span
        className={cn(
          postsWidth,
          "shrink-0 text-right font-mono text-xs text-faint",
        )}
      >
        –
      </span>
    );
  const figures = postingFigures(posts, daily);
  const rows: [string, string][] = [
    ["Current streak", figures.streak],
    ["Most active day", mostActiveDay ?? "–"],
    ["Per day", figures.perDay],
    ["Per week", figures.perWeek],
  ];
  return (
    <Popover>
      <PopoverTrigger
        openOnHover
        delay={100}
        className={cn(
          postsWidth,
          "shrink-0 text-right font-mono text-xs leading-4 underline decoration-dotted decoration-1 underline-offset-4 hover:decoration-foreground",
          focusRing,
          touchTarget,
          posts === 0 ? "text-destructive" : "text-foreground",
        )}
      >
        {formatCount(posts)}
        <span className="max-sm:hidden"> post{posts === 1 ? "" : "s"}</span>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        className="w-52 gap-0 rounded-[10px] px-3.5 py-3 text-xs leading-4 shadow-[0_8px_24px_rgb(0_0_0/0.1)]"
      >
        <dl className="grid gap-2">
          {rows.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="font-mono">{value}</dd>
            </div>
          ))}
        </dl>
        {note ? <p className="mt-2 text-muted-foreground">{note}</p> : null}
      </PopoverContent>
    </Popover>
  );
}

/** A thin bar split into the parts' shares, each with its name in a tooltip. */
function ShareBar({
  parts,
}: {
  parts: { id: string; label: string; color: string; share: number | null }[];
}) {
  const shown = parts.filter((part) => part.share !== null && part.share > 0);
  return (
    <div className="flex h-2.5 shrink-0 gap-0.5">
      {shown.map((part) => (
        <Tooltip key={part.id}>
          <TooltipTrigger
            render={<span />}
            aria-label={`${part.label} ${formatShare(part.share!)}`}
            className="h-full min-w-1.5 rounded-[5px]"
            style={{
              flexGrow: part.share!,
              flexBasis: 0,
              background: part.color,
            }}
          />
          <TooltipContent>
            {part.label}{" "}
            <span className="font-mono">{formatShare(part.share!)}</span>
          </TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

/** A figure in a soft pill, as the share list shows followers. */
const figurePill =
  "inline-flex h-6 shrink-0 items-center rounded-xl bg-foreground/[0.045] px-2 font-mono text-xs leading-4";

/** One account or brand in the growth, share and activity cards. */
export interface AudienceRow {
  id: string;
  /** Plain name, for the chart and the bars' labels. */
  name: string;
  color: string;
  /** Beside the name in the growth legend: a badge or a swatch. */
  mark: ReactNode;
  /** The name as the share list shows it, taking the row's free width. */
  listLabel: ReactNode;
  /** The name as the activity rows show it. */
  activityLabel: ReactNode;
  growth: { date: string; value: number }[] | null;
  current: {
    followers: number | null;
    newFollowers: number | null;
    posts: number | null;
  };
  daily: (number | null)[];
  /** How the posts were counted, when it isn't plain. */
  postsNote?: string;
}

export function GrowthCard({
  rows,
  chartLabel,
  showTotal = false,
  spread = false,
  legend = true,
  className,
}: {
  rows: (Pick<AudienceRow, "id" | "name" | "color" | "growth"> &
    Partial<Pick<AudienceRow, "mark">> & {
      current: Pick<AudienceRow["current"], "newFollowers">;
    })[];
  chartLabel: string;
  showTotal?: boolean;
  /** Spread the legend across the card's width, as the accounts' legend is. */
  spread?: boolean;
  /** Off for one account, whose name the page already shows. */
  legend?: boolean;
  className?: string;
}) {
  const lines = rows.filter((row) => row.growth);
  const total = lines.reduce(
    (sum, row) => sum + (row.growth!.at(-1)?.value ?? 0),
    0,
  );
  return (
    <Card title="Follower growth" className={className}>
      {lines.length ? (
        <>
          {showTotal ? (
            <p className="-mt-2.5 font-mono text-[22px] leading-7 font-medium tracking-[-0.02em]">
              {formatSigned(total)}
            </p>
          ) : null}
          <LineChart
            label={chartLabel}
            height={218}
            baseline={0}
            whole
            format={formatSigned}
            series={lines.map((row) => ({
              id: row.id,
              label: row.name,
              color: row.color,
              points: row.growth!,
            }))}
          />
        </>
      ) : (
        <SecondReadWait title="Growth shows from tomorrow" />
      )}
      {legend ? (
        <ul
          className={cn(
            "flex flex-wrap gap-y-2 border-t border-border/70 pt-3",
            // The last line of a spread legend stays packed to the left.
            spread
              ? "justify-between gap-x-5 after:flex-auto after:content-['']"
              : "gap-x-8",
          )}
        >
          {rows.map((row) => (
            <li
              key={row.id}
              className="flex items-center gap-2 text-[13px] leading-4"
            >
              {row.mark}
              {row.name}
              <span className="font-mono text-xs leading-4 text-muted-foreground">
                {formatSigned(row.current.newFollowers)}
              </span>
            </li>
          ))}
        </ul>
      ) : null}
    </Card>
  );
}

/** What needs a second daily read before it can show. */
function SecondReadWait({ title }: { title: string }) {
  const readTime = useDailyReadTime();
  return (
    <EmptyState
      inset
      illustration={<ChartWaitingIllustration />}
      title={title}
      why={`Accounts are read once a day at ${readTime}.`}
    />
  );
}

export function ShareCard({
  title,
  rows,
  rowHeight = "h-11.5",
}: {
  title: string;
  rows: AudienceRow[];
  rowHeight?: string;
}) {
  const parts = shares(rows.map((row) => row.current.followers));
  return (
    <Card title={title}>
      <ShareBar
        parts={rows.map((row, i) => ({
          id: row.id,
          label: row.name,
          color: row.color,
          share: parts[i]!,
        }))}
      />
      <ul className="grid">
        {rows.map((row, i) => (
          <li
            key={row.id}
            className={cn(
              rowHeight,
              "flex items-center gap-2.5 border-b border-border/70 last:border-0",
            )}
          >
            {row.listLabel}
            {parts[i] ? (
              <Tooltip>
                <TooltipTrigger render={<span className={figurePill} />}>
                  {formatCount(row.current.followers, true)}
                </TooltipTrigger>
                <TooltipContent>
                  {row.name}{" "}
                  <span className="font-mono">{formatShare(parts[i])}</span>
                </TooltipContent>
              </Tooltip>
            ) : (
              <span className={figurePill}>
                {formatCount(row.current.followers, true)}
              </span>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * The squares open on the newest days. Fonts, hydration and a period switch
 * change the width after mount, so the row stays pinned to the end until the
 * reader scrolls it themselves.
 */
const scrollToNewest = (element: HTMLDivElement | null) => {
  if (!element) return;
  let pinned = true;
  const pin = () => {
    if (pinned) element.scrollLeft = element.scrollWidth;
  };
  const release = () => {
    pinned =
      element.scrollLeft + element.clientWidth >= element.scrollWidth - 1;
  };
  const observer = new ResizeObserver(pin);
  observer.observe(element);
  for (const child of element.children) observer.observe(child);
  element.addEventListener("scroll", release, { passive: true });
  pin();
  return () => {
    observer.disconnect();
    element.removeEventListener("scroll", release);
  };
};

/** What a screen reader hears for a row: the label, the period's posts and the busiest weekday. */
function activityText(
  label: string,
  posts: number | null,
  days: number,
  busiest: string | null,
): string {
  const count =
    posts === null
      ? "posts unknown"
      : `${formatCount(posts)} post${posts === 1 ? "" : "s"}`;
  return `${label}: ${count} in ${days} days${busiest ? `, busiest ${busiest}` : ""}`;
}

/** Posts per day as squares, with the period's count, streak and busiest weekday. */
export function ActivityCard({
  rows,
  period,
  heatLabel,
}: {
  rows: AudienceRow[];
  period: { dates: string[]; weekStart: "monday" | "sunday" };
  heatLabel: (row: AudienceRow) => string;
}) {
  const { dates, weekStart } = period;
  // A week fills the track. Longer periods keep 16px squares: from sm up they
  // scroll in one line, on a phone they wrap into week rows.
  const week = dates.length <= 7;
  const rowWidth = week
    ? undefined
    : ({
        "--row-width": `${Math.max(520, 268 + dates.length * 18)}px`,
      } as CSSProperties);
  const rowClass = week
    ? "h-7 items-center"
    : "items-start sm:h-7 sm:min-w-(--row-width) sm:items-center";
  const rowGap = "gap-2 sm:gap-4";
  const labelWidth = "w-5 overflow-hidden sm:w-35";
  return (
    <Card title="Posting activity" aside={<HeatLegend />} className="gap-4">
      <div
        ref={scrollToNewest}
        className="grid gap-1.5 overflow-x-auto max-sm:gap-3"
      >
        {rows.map((row) => {
          const mostActiveDay = mostActiveWeekday(row.daily, dates, weekStart);
          const label = activityText(
            heatLabel(row),
            row.current.posts,
            dates.length,
            mostActiveDay,
          );
          return (
            <div
              key={row.id}
              className={cn("flex", rowClass, rowGap)}
              style={rowWidth}
            >
              <span
                className={cn(
                  "sticky left-0 z-10 flex shrink-0 items-center gap-2 bg-card text-[13px] leading-4 font-medium",
                  labelWidth,
                )}
              >
                {row.activityLabel}
              </span>
              {week ? (
                <WeekRow daily={row.daily} dates={dates} label={label} />
              ) : (
                <HeatRow
                  daily={row.daily}
                  dates={dates}
                  label={label}
                  weekStart={weekStart}
                />
              )}
              <PostsPopover
                posts={row.current.posts}
                mostActiveDay={mostActiveDay}
                daily={row.daily}
                note={row.postsNote}
              />
            </div>
          );
        })}
        <div
          className={cn(
            "flex pt-1.5 max-sm:pt-0",
            rowGap,
            !week && "sm:min-w-(--row-width)",
          )}
          style={rowWidth}
        >
          <span
            className={cn("sticky left-0 z-10 shrink-0 bg-card", labelWidth)}
          />
          {week ? (
            <WeekTicks dates={dates} />
          ) : (
            <HeatTicks dates={dates} weekStart={weekStart} />
          )}
          <span className={cn("shrink-0", postsWidth)} />
        </div>
      </div>
    </Card>
  );
}
