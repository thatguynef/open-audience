import { useEffect, useId, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { cn } from "cn";
import { shortDate } from "./bits";

interface ChartSeries {
  id: string;
  label: string;
  /** A categorical slot, fixed per entity: var(--chart-1) … var(--chart-5). */
  color: string;
  points: { date: string; value: number }[];
}

/** Monotone cubic (Fritsch–Carlson): smooth, and never overshoots into a value that did not happen. */
function curve(points: [number, number][]): string {
  const count = points.length;
  if (count < 2) return "";
  const slopes = points
    .slice(0, -1)
    .map(([x, y], i) => (points[i + 1]![1] - y) / (points[i + 1]![0] - x));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0]!;
    if (i === count - 1) return slopes[count - 2]!;
    const [before, after] = [slopes[i - 1]!, slopes[i]!];
    return before * after <= 0 ? 0 : (before + after) / 2;
  });
  slopes.forEach((slope, i) => {
    if (slope === 0) {
      tangents[i] = 0;
      tangents[i + 1] = 0;
      return;
    }
    const a = tangents[i]! / slope;
    const b = tangents[i + 1]! / slope;
    const length = a * a + b * b;
    if (length > 9) {
      const tau = 3 / Math.sqrt(length);
      tangents[i] = tau * a * slope;
      tangents[i + 1] = tau * b * slope;
    }
  });
  return points
    .slice(1)
    .map(([x, y], i) => {
      const [x0, y0] = points[i]!;
      const step = (x - x0) / 3;
      return `C${x0 + step},${y0 + tangents[i]! * step} ${x - step},${
        y - tangents[i + 1]! * step
      } ${x},${y}`;
    })
    .join(" ");
}

const smooth = (points: [number, number][]) =>
  points.length ? `M${points[0]![0]},${points[0]![1]} ${curve(points)}` : "";

/** Round steps (1, 2, 2.5, 5 × 10ⁿ) that cover the data in about four ticks. */
function niceTicks(min: number, max: number, whole: boolean): number[] {
  const rough = (max - min) / 4;
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const nice =
    ([1, 2, 2.5, 5, 10].find((factor) => factor * magnitude >= rough) ?? 10) *
    magnitude;
  const step = whole ? Math.max(1, Math.ceil(nice)) : nice;
  const first = Math.floor(min / step) * step;
  const ticks: number[] = [];
  for (let tick = first; tick < max + step; tick += step) {
    ticks.push(Number(tick.toPrecision(12)));
  }
  return ticks;
}

const axisText = "fill-faint font-mono text-[10px] tracking-[0.06em] uppercase";

/** The hovered day's tooltip, beside `x` on the side with more room. */
function TooltipAt({
  x,
  width,
  className,
  children,
}: {
  x: number;
  width: number;
  className: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cn(
        "pointer-events-none absolute z-10 border border-border bg-popover text-xs leading-4 whitespace-nowrap",
        className,
      )}
      style={{
        left: `${(x / width) * 100}%`,
        transform:
          x > width / 2 ? "translateX(calc(-100% - 16px))" : "translateX(16px)",
      }}
    >
      {children}
    </div>
  );
}

/** Horizontal rules at the ticks, labelled on the left; the lowest and the baseline solid. */
function YGrid({
  ticks,
  y,
  left,
  right,
  baseline,
  format,
}: {
  ticks: number[];
  y: (value: number) => number;
  left: number;
  right: number;
  baseline?: number;
  format: (value: number) => string;
}) {
  return ticks.map((tick, i) => {
    const solid = i === 0 || tick === baseline;
    return (
      <g key={tick}>
        <line
          x1={left}
          x2={right}
          y1={y(tick)}
          y2={y(tick)}
          className={solid ? "stroke-input" : "stroke-border"}
          strokeDasharray={solid ? undefined : "3 4"}
          strokeWidth={1}
        />
        <text
          x={left - 8}
          y={y(tick)}
          textAnchor="end"
          dominantBaseline="middle"
          className={axisText}
        >
          {format(tick)}
        </text>
      </g>
    );
  });
}

function ChartTooltip({
  title,
  rows,
}: {
  title: string;
  rows: { label: string; color?: string; value: string }[];
}) {
  return (
    <>
      <p className="mb-1 text-faint">{title}</p>
      <ul className="space-y-1">
        {rows.map((row) => (
          <li key={row.label} className="flex items-center gap-1.5">
            {row.color ? (
              <span
                aria-hidden
                className="size-2 rounded-sm"
                style={{ background: row.color }}
              />
            ) : null}
            <span className="grow pr-4">{row.label}</span>
            <span className="font-mono tabular-nums">{row.value}</span>
          </li>
        ))}
      </ul>
    </>
  );
}

const PAD = { top: 8, right: 6, bottom: 30, left: 52 };

/** A chart is drawn at its box's own width, so labels keep their size on a phone. */
function useWidth() {
  const boxRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.max(260, Math.round(entry.contentRect.width)));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, []);
  return [boxRef, width] as const;
}

/** First, last and as many evenly spaced dates between as fit without touching. */
function spacedDates(dates: string[], width: number): string[] {
  const count = Math.min(dates.length, Math.max(2, Math.floor(width / 110)));
  return [
    ...new Set(
      Array.from(
        { length: count },
        (_, i) =>
          dates[Math.round((i * (dates.length - 1)) / (count - 1 || 1))]!,
      ),
    ),
  ];
}

/**
 * Smooth lines on one axis. The hovered day gets a band, a dashed rule,
 * hollow points and a tooltip listing every series. `baseline` is the value
 * the others are read against (0 on a growth chart); `whole` keeps the axis
 * on whole numbers, for counts. One series gets a wash under its line.
 */
export function LineChart({
  series,
  format,
  height = 280,
  label,
  baseline,
  whole = false,
}: {
  series: ChartSeries[];
  format: (value: number) => string;
  height?: number;
  label: string;
  baseline?: number;
  whole?: boolean;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [boxRef, W] = useWidth();
  const washId = useId();
  const [hover, setHover] = useState<number | null>(null);
  const { dates, x, y, ticks, floor, dateTicks } = useMemo(() => {
    const dates = [
      ...new Set(series.flatMap((s) => s.points.map((p) => p.date))),
    ].sort();
    const values = series.flatMap((s) => s.points.map((p) => p.value));
    if (baseline !== undefined) values.push(baseline);
    let low = Math.min(...values);
    let high = Math.max(...values);
    if (low === high) {
      low -= Math.max(1, Math.abs(low) * 0.05);
      high += Math.max(1, Math.abs(high) * 0.05);
    }
    const ticks = niceTicks(low, high, whole);
    const min = ticks[0]!;
    const max = ticks.at(-1)!;
    const innerW = W - PAD.left - PAD.right;
    const innerH = height - PAD.top - PAD.bottom;
    const index = new Map(dates.map((date, i) => [date, i]));
    const x = (date: string) =>
      dates.length === 1
        ? PAD.left + innerW / 2
        : PAD.left + (index.get(date)! / (dates.length - 1)) * innerW;
    const y = (value: number) =>
      PAD.top + innerH - ((value - min) / (max - min)) * innerH;
    const dateTicks = spacedDates(dates, W);
    return {
      dates,
      x,
      y,
      ticks,
      floor: y(min),
      dateTicks,
    };
  }, [series, height, W, baseline, whole]);

  if (!dates.length) return null;
  const hoveredDate = hover === null ? null : dates[hover];

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    const box = svgRef.current?.getBoundingClientRect();
    if (!box) return;
    const px = ((event.clientX - box.left) / box.width) * W;
    let best = 0;
    dates.forEach((date, i) => {
      if (Math.abs(x(date) - px) < Math.abs(x(dates[best]!) - px)) best = i;
    });
    setHover(best);
  }

  const single = series.length === 1 ? series[0]! : null;

  return (
    <div ref={boxRef} className="relative">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${W} ${height}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={label}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        {single && single.points.length > 1 ? (
          <>
            <defs>
              <linearGradient id={washId} x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor={single.color} stopOpacity={0.14} />
                <stop
                  offset="0.55"
                  stopColor={single.color}
                  stopOpacity={0.045}
                />
                <stop offset="1" stopColor={single.color} stopOpacity={0} />
              </linearGradient>
            </defs>
            <path
              fill={`url(#${washId})`}
              d={`${smooth(single.points.map((p) => [x(p.date), y(p.value)]))} L${x(single.points.at(-1)!.date)},${floor} L${x(single.points[0]!.date)},${floor} Z`}
            />
          </>
        ) : null}
        <YGrid
          ticks={ticks}
          y={y}
          left={PAD.left}
          right={W - PAD.right}
          baseline={baseline}
          format={format}
        />
        {dateTicks.map((date) => (
          <text
            key={date}
            x={x(date)}
            y={height - 6}
            textAnchor={
              dates.length === 1
                ? "middle"
                : date === dates[0]
                  ? "start"
                  : date === dates.at(-1)
                    ? "end"
                    : "middle"
            }
            className={cn(axisText, date === hoveredDate && "fill-foreground")}
          >
            {shortDate(date)}
          </text>
        ))}
        {hoveredDate ? (
          <line
            x1={x(hoveredDate)}
            x2={x(hoveredDate)}
            y1={PAD.top - 4}
            y2={height - PAD.bottom}
            className="stroke-input"
            strokeWidth={1}
          />
        ) : null}
        {series.map((s) => (
          <g key={s.id}>
            {s.points.length > 1 ? (
              <path
                fill="none"
                style={{
                  stroke: `color-mix(in oklch, ${s.color} var(--line-mix), black)`,
                }}
                strokeWidth={2}
                strokeLinejoin="round"
                strokeLinecap="round"
                d={smooth(s.points.map((p) => [x(p.date), y(p.value)]))}
              />
            ) : null}
            {s.points
              .filter((p) => s.points.length === 1 || p.date === hoveredDate)
              .map((p) => (
                <circle
                  key={p.date}
                  cx={x(p.date)}
                  cy={y(p.value)}
                  r={4}
                  fill={s.color}
                  className="stroke-card"
                  strokeWidth={1.5}
                />
              ))}
          </g>
        ))}
      </svg>
      {hoveredDate ? (
        <TooltipAt
          x={x(hoveredDate)}
          width={W}
          className="top-6 min-w-42 rounded-lg px-2.5 py-2 shadow-[0_4px_12px_rgb(0_0_0/0.08)]"
        >
          <ChartTooltip
            title={shortDate(hoveredDate)}
            rows={series.flatMap((s) => {
              const point = s.points.find((p) => p.date === hoveredDate);
              return point
                ? [
                    {
                      label: s.label,
                      color: s.color,
                      value: format(point.value),
                    },
                  ]
                : [];
            })}
          />
        </TooltipAt>
      ) : null}
    </div>
  );
}

const BAR_PAD = { top: 8, right: 0, bottom: 30, left: 40 };

/**
 * One bar a day in one colour, on one axis from 0; a day without a value is
 * a short dash on the baseline. The hovered day gets a band and a tooltip
 * with what `describe` says of it.
 */
export function BarChart({
  bars,
  color,
  format,
  describe,
  label,
  height = 210,
}: {
  bars: { date: string; value: number | null }[];
  color: string;
  format: (value: number) => string;
  describe: (index: number) => ReactNode;
  label: string;
  height?: number;
}) {
  const [boxRef, W] = useWidth();
  const [hover, setHover] = useState<number | null>(null);
  const values = bars.map((bar) => bar.value ?? 0);
  const ticks = niceTicks(0, Math.max(...values, 0) || 1, false);
  const max = ticks.at(-1)!;
  const innerW = W - BAR_PAD.left - BAR_PAD.right;
  const innerH = height - BAR_PAD.top - BAR_PAD.bottom;
  const slot = innerW / Math.max(1, bars.length);
  const barWidth = Math.min(16, Math.max(2, slot * 0.6));
  const radius = Math.min(4, barWidth / 2);
  const center = (i: number) => BAR_PAD.left + slot * (i + 0.5);
  const y = (value: number) => BAR_PAD.top + innerH - (value / max) * innerH;
  const floor = y(0);
  const dates = bars.map((bar) => bar.date);
  const dateTicks = new Set(spacedDates(dates, W));

  function onMove(event: React.PointerEvent<SVGSVGElement>) {
    const box = event.currentTarget.getBoundingClientRect();
    const px = ((event.clientX - box.left) / box.width) * W;
    const index = Math.floor((px - BAR_PAD.left) / slot);
    setHover(index >= 0 && index < bars.length ? index : null);
  }

  return (
    <div ref={boxRef} className="relative">
      <svg
        viewBox={`0 0 ${W} ${height}`}
        className="w-full touch-pan-y select-none"
        role="img"
        aria-label={label}
        onPointerMove={onMove}
        onPointerDown={onMove}
        onPointerLeave={() => setHover(null)}
      >
        <YGrid
          ticks={ticks}
          y={y}
          left={BAR_PAD.left}
          right={W - BAR_PAD.right}
          format={(tick) => (tick === 0 ? "0" : format(tick))}
        />
        {hover !== null ? (
          <rect
            x={center(hover) - slot / 2 + 1}
            y={BAR_PAD.top}
            width={slot - 2}
            height={innerH}
            rx={4}
            className="fill-foreground/[0.04]"
          />
        ) : null}
        {bars.map((bar, i) => {
          const x = center(i) - barWidth / 2;
          if (bar.value === null || bar.value <= 0)
            return (
              <line
                key={bar.date}
                x1={center(i) - 3}
                x2={center(i) + 3}
                y1={floor}
                y2={floor}
                className="stroke-faint"
                strokeWidth={2}
                strokeLinecap="round"
              />
            );
          const top = y(bar.value);
          return (
            <path
              key={bar.date}
              fill={color}
              d={`M${x} ${floor}V${
                top + radius
              }a${radius} ${radius} 0 0 1 ${radius}-${radius}h${
                barWidth - 2 * radius
              }a${radius} ${radius} 0 0 1 ${radius} ${radius}V${floor}Z`}
            />
          );
        })}
        {dates.map((date, i) =>
          dateTicks.has(date) ? (
            <text
              key={date}
              x={center(i)}
              y={height - 6}
              textAnchor={
                i === 0 ? "start" : i === dates.length - 1 ? "end" : "middle"
              }
              className={cn(axisText, i === hover && "fill-foreground")}
            >
              {shortDate(date)}
            </text>
          ) : null,
        )}
      </svg>
      {hover !== null ? (
        <TooltipAt
          x={center(hover)}
          width={W}
          className="top-4 rounded-[10px] px-3 py-2.5 shadow-[0_8px_24px_rgb(0_0_0/0.1)]"
        >
          {describe(hover)}
        </TooltipAt>
      ) : null}
    </div>
  );
}
