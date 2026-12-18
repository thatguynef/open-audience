import type { ReactNode } from "react";

/**
 * The page title, with an optional subtitle and actions on the right. A
 * `backLink` (a `BackButton`) sits above the title.
 */
export function PageHeader({
  title,
  description,
  actions,
  backLink,
}: {
  title: ReactNode;
  /** A subtitle, or metadata such as a `<dl>`. */
  description?: ReactNode;
  actions?: ReactNode;
  backLink?: ReactNode;
}) {
  const header = (
    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-4 pb-2">
      <div className="min-w-0 flex-auto space-y-1">
        <h1 className="text-[28px] leading-9 font-medium tracking-[-0.02em]">
          {title}
        </h1>
        {description ? (
          <div className="text-sm text-muted-foreground">{description}</div>
        ) : null}
      </div>
      {actions ? (
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">
          {actions}
        </div>
      ) : null}
    </div>
  );
  if (!backLink) return header;
  return (
    <div className="space-y-3">
      {backLink}
      {header}
    </div>
  );
}
