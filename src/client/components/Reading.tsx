import { useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Spinner } from "@/client/components/ui/spinner";
import { EmptyState } from "./bits";
import { PLATFORM_SPECS, type Platform } from "@/lib/platforms";
import { useDailyReadTime, type ReadWarning } from "./blocks";
import { ChartWaitingIllustration } from "./Illustrations";

const POLL_MS = 3000;
/** Older posts come a step, about a minute, at a time. */
const HISTORY_POLL_MS = 10_000;
/** A first read takes seconds; past this, it didn't run and the daily read picks the account up. */
const GIVE_UP_MS = 90_000;

interface Readable {
  lastSnapshotAt: string | null;
  lastError: string | null;
  readingHistory: boolean;
}

/**
 * Accounts saved but not read yet: a save reads them after it answers. The
 * page reloads its data until they are read, for a minute and a half.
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
    ? 0
    : accounts.filter((account) => account.readingHistory).length;
  useEffect(() => {
    if (!history) return;
    const poll = setInterval(() => void router.invalidate(), HISTORY_POLL_MS);
    return () => clearInterval(poll);
  }, [history > 0, router]);
  return {
    waiting,
    all: waiting > 0 && waiting === accounts.length,
    gaveUp,
    history,
  };
}

const accountsText = (count: number) =>
  count === 1 ? "1 account" : `${count} accounts`;

/** "3 accounts not fully read" when the last read of some failed, with what each said. */
export function failedReads(
  accounts: (Pick<Readable, "lastError"> & {
    platform: Platform;
    handle: string;
  })[],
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
  history: number;
}) {
  const readTime = useDailyReadTime();
  if (!waiting && history)
    return (
      <span role="status" className="flex items-center gap-1.5">
        <Spinner className="size-3" />
        Loading older posts…
      </span>
    );
  if (!waiting) return null;
  return (
    <span role="status" className="flex items-center gap-1.5">
      {gaveUp ? null : <Spinner className="size-3" />}
      {gaveUp
        ? `${accountsText(waiting)} not read yet: the ${readTime} read picks ${waiting === 1 ? "it" : "them"} up`
        : `Updating ${accountsText(waiting)}…`}
    </span>
  );
}

/** The page while none of its accounts has been read yet. */
export function ReadingState({ gaveUp }: { gaveUp: boolean }) {
  const readTime = useDailyReadTime();
  return (
    <EmptyState
      illustration={<ChartWaitingIllustration />}
      title={gaveUp ? "Not read yet" : "Updating your accounts"}
      why={
        gaveUp
          ? `The daily read at ${readTime} picks them up.`
          : "Followers and posts show up here in a minute."
      }
    />
  );
}
