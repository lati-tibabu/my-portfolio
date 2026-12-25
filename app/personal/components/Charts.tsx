"use client";

import { useState, type KeyboardEvent, type PointerEvent } from "react";
import type { ChartPoint } from "../../lib/personal/dashboard";

const HEIGHT = 100;

/** A smooth line through every point that never dips below or overshoots them. */
function smoothPath(points: [number, number][]) {
  const slopes = points.slice(1).map(([x, y], i) => (y - points[i][1]) / (x - points[i][0]));
  const tangents = points.map((_, i) => {
    if (i === 0) return slopes[0];
    if (i === points.length - 1) return slopes[i - 1];
    const [before, after] = [slopes[i - 1], slopes[i]];
    return before * after <= 0 ? 0 : (2 * before * after) / (before + after);
  });
  return points.reduce((path, [x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = points[i - 1];
    const third = (x - px) / 3;
    return `${path}C${px + third},${py + tangents[i - 1] * third} ${x - third},${y - tangents[i] * third} ${x},${y}`;
  }, "");
}

/** Pointer and arrow-key selection of one point, shared by every chart. */
function usePointSelection(count: number, bars: boolean) {
  const [index, setIndex] = useState<number | null>(null);
  return {
    index,
    handlers: {
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const box = event.currentTarget.getBoundingClientRect();
        const ratio = (event.clientX - box.left) / box.width;
        const next = bars ? Math.floor(ratio * count) : Math.round(ratio * (count - 1));
        setIndex(Math.max(0, Math.min(count - 1, next)));
      },
      onPointerLeave: () => setIndex(null),
      onFocus: () => setIndex((value) => value ?? count - 1),
      onBlur: () => setIndex(null),
      onKeyDown(event: KeyboardEvent<HTMLElement>) {
        const step = event.key === "ArrowLeft" ? -1 : event.key === "ArrowRight" ? 1 : 0;
        if (!step) return;
        event.preventDefault();
        setIndex((value) => Math.max(0, Math.min(count - 1, (value ?? count - 1) + step)));
      },
    },
  };
}

function ChartTooltip({ point, left, unit }: { point: ChartPoint; left: number; unit: string }) {
  return (
    <div className="pa-tooltip" style={{ left: `${left}%`, transform: `translateX(-${left}%)` }} role="status">
      <strong>{point.value}</strong> {unit}
      <span>{point.label}</span>
      {point.detail && <span>{point.detail}</span>}
    </div>
  );
}

function ChartTable({ points, title }: { points: ChartPoint[]; title: string }) {
  return (
    <div className="sr-only">
      <table>
        <caption>{title}</caption>
        <tbody>
          {points.map((point, index) => (
            <tr key={index}><th scope="row">{point.label}</th><td>{point.value}{point.detail ? ` (${point.detail})` : ""}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

type ChartProps = { points: ChartPoint[]; title: string; unit: string };

export function LineChart({ points, title, unit, variant }: ChartProps & { variant: "area" | "line" | "activity" }) {
  const { index, handlers } = usePointSelection(points.length, false);
  // Room above the peak, and a floor so a single item does not look like a spike.
  const max = Math.max(4, ...points.map(({ value }) => value)) * 1.12;
  const left = (i: number) => (i / (points.length - 1)) * 100;
  const top = (value: number) => HEIGHT - 4 - (value / max) * (HEIGHT - 4);
  const line = smoothPath(points.map(({ value }, i) => [left(i), top(value)]));
  const empty = points.every(({ value }) => value === 0);
  const peak = points.reduce((best, { value }, i) => (value >= points[best].value ? i : best), 0);
  const marked = index ?? (variant === "area" || empty ? null : peak);

  return (
    <div className={`pa-chart pa-chart-${variant}`}>
      <div className="pa-plot" tabIndex={0} role="group" aria-label={`${title}. Use the left and right arrow keys to read each point.`} {...handlers}>
        <svg viewBox={`0 0 100 ${HEIGHT}`} preserveAspectRatio="none" aria-hidden="true">
          {variant === "activity" && [0.25, 0.5, 0.75].map((ratio) => (
            <line key={ratio} className="pa-grid" x1="0" x2="100" y1={HEIGHT * ratio} y2={HEIGHT * ratio} />
          ))}
          {!empty && <path className="pa-area" d={`${line}V${HEIGHT}H0Z`} />}
          {!empty && <path className="pa-line" d={line} />}
          {index !== null && <line className="pa-crosshair" x1={left(index)} x2={left(index)} y1="0" y2={HEIGHT} />}
        </svg>
        {marked !== null && (
          <span className="pa-dot" style={{ left: `${left(marked)}%`, top: `${top(points[marked].value)}%` }} />
        )}
        {empty && <p className="pa-chart-empty">Nothing here yet</p>}
        {index !== null && <ChartTooltip point={points[index]} left={left(index)} unit={unit} />}
      </div>
      {variant === "activity" && (
        <div className="pa-axis" aria-hidden="true">
          {points.filter((_, i) => i % 7 === 1).map(({ label }) => <span key={label}>{label}</span>)}
        </div>
      )}
      <ChartTable points={points} title={title} />
    </div>
  );
}

export function BarChart({ points, title, unit, highlight, mini = false }: ChartProps & { highlight?: number; mini?: boolean }) {
  const { index, handlers } = usePointSelection(points.length, true);
  const max = Math.max(mini ? 1 : 4, ...points.map(({ value }) => value));

  return (
    <div className={`pa-chart ${mini ? "pa-chart-mini" : "pa-chart-bars"}`}>
      <div className="pa-plot" tabIndex={0} role="group" aria-label={`${title}. Use the left and right arrow keys to read each bar.`} {...handlers}>
        {points.map(({ value }, i) => (
          <span key={i} className="pa-bar-slot" data-active={i === index || undefined} data-highlight={i === highlight || undefined}>
            <span className="pa-bar" style={{ height: `max(4px, ${(value / max) * 100}%)` }} />
          </span>
        ))}
        {index !== null && <ChartTooltip point={points[index]} left={((index + 0.5) / points.length) * 100} unit={unit} />}
      </div>
      <ChartTable points={points} title={title} />
    </div>
  );
}
