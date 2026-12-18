import { useState, type ReactNode } from "react";
import { cn } from "cn";
import { LoadErrorIllustration } from "./Illustrations";

/** Numbers are set in mono, with a tabular figures. */
export const figure = "font-mono font-medium tracking-tight tabular-nums";

/** Keyboard focus on a custom control: a full-strength ring with a gap that shows what is behind it. */
export const focusRing =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-solid focus-visible:outline-ring";

/** On a touch screen, a hit area at least 44px each way around a smaller control. */
export const touchTarget =
  "relative pointer-coarse:after:absolute pointer-coarse:after:inset-[min(0px,calc((100%_-_44px)/2))]";

const EMPTY_SIZES = {
  inset: {
    box: "py-9",
    picture: "mb-3.5",
    title: "text-sm leading-5",
    why: "text-[13px] leading-[18px]",
    action: "mt-4",
  },
  page: {
    box: "min-h-[min(679px,calc(100dvh-14rem))] flex-1 justify-center rounded-xl border border-border bg-card p-12",
    picture: "mb-5",
    title: "text-base leading-[22px]",
    why: "text-sm",
    action: "mt-5",
  },
};

/**
 * What will appear here, why (only when not obvious) and one way to start.
 * `inset` sits inside a card; on its own it draws a dashed outline, so an
 * empty place never reads as a filled one.
 */
/** Every empty state has the same parts: a picture, a title, a line under it and, on a page, one action. */
export function EmptyState({
  illustration,
  title,
  why,
  action,
  inset = false,
  className,
}: {
  illustration: ReactNode;
  title: string;
  why: ReactNode;
  action?: ReactNode;
  inset?: boolean;
  className?: string;
}) {
  const sized = EMPTY_SIZES[inset ? "inset" : "page"];
  return (
    <div
      data-slot="empty"
      className={cn(
        "flex flex-col items-center px-6 text-center",
        sized.box,
        className,
      )}
    >
      <div className={sized.picture}>{illustration}</div>
      <p className={cn("max-w-sm font-medium text-balance", sized.title)}>
        {title}
      </p>
      <div
        className={cn(
          "mt-1.5 max-w-sm text-pretty text-muted-foreground",
          sized.why,
        )}
      >
        {why}
      </div>
      {action ? <div className={sized.action}>{action}</div> : null}
    </div>
  );
}

const textLink =
  "font-medium text-foreground underline decoration-input underline-offset-4 hover:decoration-foreground";

export function Avatar({
  src,
  name,
  className,
  eager = false,
}: {
  src: string | null;
  name: string;
  className?: string;
  /** Above the fold on every page, such as a header: drawn in the first frame, without a blank one. */
  eager?: boolean;
}) {
  // A picture that fails to load (a moved icon, an expired CDN link) falls back to the initials.
  const [failed, setFailed] = useState<string | null>(null);
  return src && failed !== src ? (
    <img
      src={src}
      alt=""
      referrerPolicy="no-referrer"
      loading={eager ? "eager" : "lazy"}
      decoding={eager ? "sync" : "async"}
      onError={() => setFailed(src)}
      className={cn(
        "size-8 shrink-0 rounded-full bg-muted object-cover",
        className,
      )}
    />
  ) : (
    <span
      aria-hidden
      className={cn(
        "flex size-8 shrink-0 items-center justify-center rounded-full bg-secondary font-mono text-xs font-medium text-foreground",
        className,
      )}
    >
      {name
        .replace(/[^\p{L}\p{N}]/gu, "")
        .slice(0, 2)
        .toUpperCase()}
    </span>
  );
}

const pill =
  "inline-flex h-[22px] shrink-0 items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap";

type Tone = "good" | "bad" | "warning" | "idle";

const PILL_DOT: Record<Tone, string> = {
  good: "bg-success",
  bad: "bg-destructive",
  warning: "bg-warning",
  idle: "bg-muted-foreground/60",
};

/** Without the pill, the word takes the tone's colour and the dot follows it. */
const BARE_TEXT: Record<Tone, string> = {
  good: "text-up",
  bad: "text-destructive",
  warning: "text-down",
  idle: "text-muted-foreground",
};

/** A state as a word with a dot; the word carries it, the dot repeats it. `bare` drops the pill. */
export function StatusPill({
  tone,
  bare = false,
  className,
  children,
}: {
  tone: Tone;
  bare?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        bare
          ? ["inline-flex items-center gap-1.5", BARE_TEXT[tone]]
          : [pill, "border border-border bg-card text-foreground"],
        className,
      )}
    >
      <span
        aria-hidden
        className={
          bare
            ? "size-2 rounded-sm bg-current"
            : cn("size-1.5 rounded-full", PILL_DOT[tone])
        }
      />
      {children}
    </span>
  );
}

const compact = new Intl.NumberFormat("en", {
  notation: "compact",
  maximumFractionDigits: 1,
});
const full = new Intl.NumberFormat("en");

export function formatCount(value: number | null, exact = false): string {
  if (value === null) return "–";
  return exact || Math.abs(value) < 10_000
    ? full.format(value)
    : compact.format(value);
}

const sign = (value: number) => (value > 0 ? "+" : value < 0 ? "−" : "");

export function formatSigned(value: number | null): string {
  return value === null ? "–" : `${sign(value)}${formatCount(Math.abs(value))}`;
}

export function shortDate(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleDateString("en", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

export const tableHead =
  "h-7 border-b border-border font-mono text-[10px] leading-3 tracking-[0.08em] whitespace-nowrap text-faint uppercase";

export const tableRow =
  "group/row border-b border-border transition-colors last:border-0 hover:bg-foreground/[0.035]";

/** A page that failed to load: what failed, and a retry. */
export function LoadError({ what, error }: { what: string; error: unknown }) {
  // A validation error arrives as a JSON dump: say something a person can read.
  const readable =
    error instanceof Error &&
    error.message.length < 160 &&
    !/^\s*[[{]/.test(error.message);
  return (
    <EmptyState
      illustration={<LoadErrorIllustration />}
      title={`Couldn't load ${what}`}
      why={
        readable
          ? error.message
          : "The address may be wrong, or the server didn't answer."
      }
      action={
        <button
          type="button"
          onClick={() => window.location.reload()}
          className={`text-sm ${textLink}`}
        >
          Try again
        </button>
      }
    />
  );
}
