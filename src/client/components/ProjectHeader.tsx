import { Link, useNavigate } from "@tanstack/react-router";
import type { KeyboardEvent, ReactNode } from "react";
import { cn } from "cn";
import { PERIODS, PERIOD_LABELS, type Period } from "@/lib/periods";
import { Avatar, focusRing } from "./bits";
import { CountPill } from "./blocks";
import { Tooltip, TooltipContent, TooltipTrigger } from "./ui/tooltip";

/**
 * Text that keeps its medium-weight width at any weight, so a tab or segment
 * doesn't grow when it is picked and push its neighbours.
 */
function SteadyText({ children }: { children: string }) {
  return (
    <span
      data-text={children}
      className="inline-flex flex-col after:pointer-events-none after:invisible after:h-0 after:overflow-hidden after:font-medium after:content-[attr(data-text)]"
    >
      {children}
    </span>
  );
}

const NEXT_KEYS: Record<string, 1 | -1> = {
  ArrowRight: 1,
  ArrowDown: 1,
  ArrowLeft: -1,
  ArrowUp: -1,
};

/**
 * White pill on a grey track: the period, the platform filter and the
 * settings choices. A radio group: one Tab stop, and the arrow keys move and
 * pick, as Home and End do.
 */
export function Track<T extends string | number>({
  options,
  value,
  onChange,
  label,
  disabled = false,
  className,
}: {
  /** With `name`, the label is an icon: the name is its tooltip and accessible name. */
  options: { value: T; label: ReactNode; name?: string }[];
  value: T;
  onChange: (value: T) => void;
  label: string;
  disabled?: boolean;
  className?: string;
}) {
  const tabStop = options.some((option) => option.value === value)
    ? value
    : options[0]?.value;
  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    const index = options.findIndex((option) => option.value === value);
    const step = NEXT_KEYS[event.key];
    const target =
      event.key === "Home"
        ? 0
        : event.key === "End"
          ? options.length - 1
          : step
            ? (index + step + options.length) % options.length
            : null;
    if (target === null || disabled) return;
    event.preventDefault();
    const radios =
      event.currentTarget.querySelectorAll<HTMLButtonElement>("[role=radio]");
    radios[target]?.focus();
    if (target !== index) onChange(options[target]!.value);
  }
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn(
        "flex h-8 w-fit shrink-0 items-center rounded-lg bg-foreground/[0.08] p-[3px]",
        className,
      )}
    >
      {options.map((option) => {
        const button = (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={option.value === value}
            aria-label={option.name}
            tabIndex={option.value === tabStop ? 0 : -1}
            aria-disabled={disabled || undefined}
            onClick={() =>
              disabled || option.value === value || onChange(option.value)
            }
            className={cn(
              "flex h-[26px] grow items-center justify-center gap-1.5 rounded-md text-[13px] leading-4 whitespace-nowrap text-foreground/65 hover:text-foreground aria-disabled:opacity-60 aria-checked:bg-card aria-checked:font-medium aria-checked:text-foreground aria-checked:shadow-[0_1px_2px_rgb(0_0_0/0.1)] dark:aria-checked:bg-foreground/15",
              focusRing,
              "focus-visible:outline-offset-0 relative pointer-coarse:after:absolute pointer-coarse:after:inset-x-0 pointer-coarse:after:-inset-y-[9px]",
              option.name ? "min-w-[30px]" : "px-2.5",
            )}
          >
            {typeof option.label === "string" ? (
              <SteadyText>{option.label}</SteadyText>
            ) : (
              option.label
            )}
          </button>
        );
        return option.name ? (
          <Tooltip key={option.value}>
            <TooltipTrigger render={button} />
            <TooltipContent>{option.name}</TooltipContent>
          </Tooltip>
        ) : (
          button
        );
      })}
    </div>
  );
}

/** The project's name, the period switch, the page's main action, and the two tabs. */
export function ProjectHeader({
  project,
  days,
  accounts,
  competitors,
  action,
  filter,
}: {
  project: { id: string; name: string; avatarUrl: string | null };
  days: Period;
  accounts: number;
  competitors: number;
  action?: ReactNode;
  filter?: ReactNode;
}) {
  const navigate = useNavigate();
  const tabClass =
    "flex h-9 shrink-0 items-center gap-2 border-b-2 border-transparent text-sm leading-[18px] text-muted-foreground hover:text-foreground aria-[current=page]:border-foreground aria-[current=page]:font-medium aria-[current=page]:text-foreground";
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar
            src={project.avatarUrl}
            name={project.name}
            className="size-9 text-xs"
            eager
          />
          <h1 className="truncate text-[22px] leading-7 font-semibold tracking-[-0.02em]">
            {project.name}
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Track
            label="Period"
            value={days}
            options={PERIODS.map((value) => ({
              value,
              label: PERIOD_LABELS[value],
            }))}
            onChange={(next) =>
              navigate({
                to: ".",
                search: (prev: Record<string, unknown>) => ({
                  ...prev,
                  days: next,
                }),
              })
            }
          />
          {action}
        </div>
      </div>
      {/* One height on both tabs, with or without the platform filter, so nothing below moves. */}
      <div className="@container">
        <div className="flex h-[38px] items-end gap-x-6 border-b border-border">
          <Link
            to="/projects/$projectId"
            params={{ projectId: project.id }}
            search={{ days }}
            activeOptions={{ exact: true, includeSearch: false }}
            className={tabClass}
          >
            <SteadyText>Accounts</SteadyText> <CountPill>{accounts}</CountPill>
          </Link>
          <Link
            to="/projects/$projectId/competition"
            params={{ projectId: project.id }}
            search={{ days }}
            activeOptions={{ includeSearch: false }}
            className={tabClass}
          >
            <SteadyText>Competition</SteadyText>{" "}
            <CountPill>{competitors}</CountPill>
          </Link>
          {filter ? (
            <div className="ml-auto shrink-0 pb-1.5 @max-lg:hidden">
              {filter}
            </div>
          ) : null}
        </div>
        {/* Where the tabs leave no room (a phone), the filter gets its own row, kept on every tab. */}
        <div className="mt-3 h-8 @lg:hidden [&>[role=radiogroup]]:w-full">
          {filter}
        </div>
      </div>
    </div>
  );
}

/** The ink button at the head of a page: the default button a step smaller, its fill to the edge. */
export const headerAction = cn(
  "h-8 gap-1.5 border-0 pr-3 pl-2.5 text-[13px] leading-4 hover:bg-primary/90 focus-visible:ring-0",
  focusRing,
);
