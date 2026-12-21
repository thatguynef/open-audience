import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Spinner } from "@/client/components/ui/spinner";
import { cn } from "cn";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/client/components/ui/popover";
import { EmptyState, focusRing } from "./bits";
import { PlatformGlyph } from "./PlatformIcon";
import { PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import { useDailyReadTime, type ReadWarning } from "./blocks";
import { ChartWaitingIllustration } from "./Illustrations";

const POLL_MS = 3000;
/** Older posts come a step, about a minute, at a time. */
const HISTORY_POLL_MS = 10_000;
/**
 * A first read starts in its workflow within seconds and takes seconds more;
 * one treg answered 5xx goes again after 2, 4 and 8 minutes. Past this, it's
 * left to the daily read.
 */
const GIVE_UP_MS = 15 * 60_000;

interface Readable {
  platform: Platform;
  handle: string;
  lastSnapshotAt: string | null;
  lastError: string | null;
  readingHistory: boolean;
  historyFrom: string | null;
}

/**
 * Accounts saved but not read yet: a save reads them after it answers. The
 * page reloads its data until they are read, for a quarter of an hour.
 */
export function useReading(accounts: Readable[]) {
  const router = useRouter();
  const waiting = accounts.filter(
    (account) => !account.lastSnapshotAt && !account.lastError,
  ).length;
  const [gaveUp, setGaveUp] = useState(false);
  useEffect(() => {
    if (!waiting) {
      setGaveUp(false);
      return;
    }
    const poll = setInterval(() => void router.invalidate(), POLL_MS);
    const stop = setTimeout(() => {
      clearInterval(poll);
      setGaveUp(true);
    }, GIVE_UP_MS);
    return () => {
      clearInterval(poll);
      clearTimeout(stop);
    };
  }, [waiting > 0, router]);
  const history = waiting
    ? []
    : accounts.filter((account) => account.readingHistory);
  useEffect(() => {
    if (!history.length) return;
    const poll = setInterval(() => void router.invalidate(), HISTORY_POLL_MS);
    return () => clearInterval(poll);
  }, [history.length > 0, router]);
  return {
    waiting,
    all: waiting > 0 && waiting === accounts.length,
    gaveUp,
    history,
  };
}

const HISTORY_DAYS = 90;

/** How many days back the stored posts reach, up to HISTORY_DAYS. */
const daysBack = (from: string | null) =>
  from
    ? Math.min(
        HISTORY_DAYS,
        Math.max(0, Math.floor((Date.now() - Date.parse(from)) / 86_400_000)),
      )
    : 0;

const accountsText = (count: number) =>
  count === 1 ? "1 account" : `${count} accounts`;

/** "3 accounts not fully read" when the last read of some failed, with what each said. */
export function failedReads(
  accounts: Pick<Readable, "lastError" | "platform" | "handle">[],
): ReadWarning | undefined {
  const failed = accounts.filter((account) => account.lastError);
  if (!failed.length) return undefined;
  return {
    label: `${accountsText(failed.length)} not fully read`,
    details: failed.map(
      (account) =>
        `${PLATFORM_SPECS[account.platform].label} @${account.handle}: ${account.lastError}`,
    ),
  };
}

/** Beside "Updated …" while some of the page's accounts, or their older posts, are still being read. */
export function ReadingStatus({
  waiting,
  gaveUp,
  history,
}: {
  waiting: number;
  gaveUp: boolean;
  /** Accounts whose older posts are still coming in. */
  history: Pick<Readable, "platform" | "handle" | "historyFrom">[];
}) {
  const readTime = useDailyReadTime();
  if (!waiting && history.length)
    return (
      <span role="status" className="flex items-center gap-1.5">
        <Spinner className="size-3" />
        <Popover>
          <PopoverTrigger
            openOnHover
            delay={100}
            className={cn(
              "underline decoration-dotted decoration-1 underline-offset-4 hover:decoration-foreground",
              focusRing,
            )}
          >
            Loading older posts…
          </PopoverTrigger>
          <PopoverContent align="start" className="w-80 gap-3 p-3">
            <div className="flex items-center justify-between gap-3 text-[13px] font-medium">
              <span>Older posts</span>
              <span className="text-xs font-normal text-muted-foreground">
                {HISTORY_DAYS} days back
              </span>
            </div>
            <ul className="grid gap-2.5">
              {history.map((account) => {
                const days = daysBack(account.historyFrom);
                return (
                  <li
                    key={`${account.platform}:${account.handle}`}
                    className="grid gap-1.5 text-xs"
                  >
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <PlatformGlyph platform={account.platform} size={12} />
                      <span className="min-w-0 flex-1 truncate">
                        @{account.handle}
                      </span>
                      <span className="font-mono">
                        {days} of {HISTORY_DAYS} days
                      </span>
                    </div>
                    <div className="h-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${(days / HISTORY_DAYS) * 100}%` }}
                      />
                    </div>
                  </li>
                );
              })}
            </ul>
          </PopoverContent>
        </Popover>
      </span>
    );
  if (!waiting) return null;
  return (
    <span role="status" className="flex items-center gap-1.5">
      {gaveUp ? null : <Spinner className="size-3" />}
      {gaveUp
        ? `${accountsText(waiting)} not read yet: the ${readTime} read picks ${waiting === 1 ? "it" : "them"} up`
        : `Getting stats for ${accountsText(waiting)}…`}
    </span>
  );
}

/** The page while none of its accounts has been read yet. */
export function ReadingState({ gaveUp }: { gaveUp: boolean }) {
  const readTime = useDailyReadTime();
  return (
    <EmptyState
      illustration={<ChartWaitingIllustration />}
      title={gaveUp ? "Not read yet" : "Getting your stats"}
      why={
        gaveUp
          ? `The daily read at ${readTime} picks them up.`
          : "Followers and posts show up here in a minute."
      }
    />
  );
}
