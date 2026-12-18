import { z } from "zod";

export const PERIODS = [7, 30, 90] as const;
export type Period = (typeof PERIODS)[number];

export const PERIOD_LABELS: Record<Period, string> = {
  7: "7 days",
  30: "30 days",
  90: "90 days",
};

export const periodSchema = z.union([
  z.literal(7),
  z.literal(30),
  z.literal(90),
]);

export const DEFAULT_PERIOD: Period = 30;

/** `?days=` on the project pages; left out or wrong, the period is 30 days. */
export const periodSearch = z.object({
  days: periodSchema.optional().catch(undefined),
});

export const DAY = 86_400_000;

/** `days + 1` dates ending on `end`: the first is the level the period starts from. */
export function periodDates(end: string, days: number): string[] {
  const last = new Date(`${end}T00:00:00Z`).getTime();
  return Array.from({ length: days + 1 }, (_, i) =>
    new Date(last - (days - i) * DAY).toISOString().slice(0, 10),
  );
}
