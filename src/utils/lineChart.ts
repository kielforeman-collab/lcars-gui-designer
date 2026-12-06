import type {
  LineChartSeries,
  LineChartTimeRange,
  WidgetBinding,
} from '../types/lcars';
import { formatBindingValue, knownPathForBinding } from './bindings';

/**
 * Line / Area Chart math (Phase 7, §3.5).
 *
 * Pure functions shared by the canvas renderer and the standalone HTML
 * export, so both draw the same chart from the same numbers — the same
 * arrangement as `layoutPowerFlow` for the power-flow widget.
 *
 * A series is a time-ordered list of values (oldest first). `values` on
 * the series is the demo history (24 points by default); a bound series
 * keeps that history in the editor/Demo mode and appends its live value
 * as the newest point in Live Preview (see `rollSeriesValues`).
 * Nothing here touches the network or React.
 */

/** Plot-area insets (px) inside the chart box: room for the y labels
 *  (left) and the x-axis tick labels (bottom). Shared with the
 *  renderer so gridlines and labels use the same numbers. */
export const LINE_CHART_PLOT_PAD = { left: 36, right: 8, top: 8, bottom: 20 } as const;

/** Demo history length — one point per hour over the default 24 h range. */
export const LINE_CHART_POINT_COUNT = 24;

/** Y pixel for a value inside a `height`-tall chart box, using the
 *  same plot area as `lineChartGeometry`. */
export function lineChartValueY(value: number, height: number, domain: LineChartDomain): number {
  const pad = LINE_CHART_PLOT_PAD;
  const plotH = Math.max(0, height - pad.top - pad.bottom);
  const span = domain.max - domain.min || 1;
  return Math.round((pad.top + (1 - (value - domain.min) / span) * plotH) * 10) / 10;
}

/** Time ranges (§3.5). The range sets the x-axis tick labels only —
 *  the plotted points are the series' own history, oldest first. */
export const LINE_CHART_TIME_RANGES: Record<
  LineChartTimeRange,
  { label: string; ms: number }
> = {
  '1h': { label: '1H', ms: 3_600_000 },
  '6h': { label: '6H', ms: 21_600_000 },
  '24h': { label: '24H', ms: 86_400_000 },
  '7d': { label: '7D', ms: 604_800_000 },
};

export const LINE_CHART_MAX_SERIES = 4;

/**
 * Deterministic demo history for a series with no stored `values`.
 * The curves are the same midday values as the Dec 2026 Power Flow
 * mockup — series 0 peaks at 10.40 kW (PV), series 1 hovers around
 * 3.2 kW (home load) — so a chart designed in Demo mode matches the
 * mockup. Later series get gentle sine curves. Pure function of the
 * index, so a document that stores no values still renders stably.
 *
 * The 24 points are the last 24 h ENDING NOW (midday in the demo
 * snapshot): the solar bell is at 10.40 kW at both ends — yesterday
 * midday and now — dips to ~0 overnight in the middle, and rises
 * again this morning. That way the legend's latest value IS the demo
 * snapshot value, not a midnight zero.
 */
export function demoSeriesValues(index: number, points: number = LINE_CHART_POINT_COUNT): number[] {
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = points <= 1 ? 0 : i / (points - 1);
    let v: number;
    if (index === 0) {
      // Solar bell over a 24 h cycle ending at midday: u = 0.5 at both
      // ends (midday, 10.40 kW), 0 at the middle (midnight, ~0).
      const u = (t + 0.5) % 1;
      v = 10.4 * Math.pow(Math.sin(Math.PI * u), 1.5) + 0.15 * Math.sin(2 * Math.PI * t * 3);
    } else if (index === 1) {
      // Home load: ~3.2 kW mean with morning/evening bumps, 3.2 at
      // both ends so the latest point matches the demo snapshot.
      v = 3.2 + 0.6 * Math.sin(2 * Math.PI * t * 1.5) + 0.3 * Math.sin(2 * Math.PI * t * 5);
    } else {
      v = 5 + 2.5 * Math.sin(2 * Math.PI * t + index * 1.3);
    }
    out.push(Math.round(Math.max(0, v) * 100) / 100);
  }
  return out;
}

/** Demo curve for a percent-bound series: a gentle oscillation around
 *  75%, the demo snapshot SoC — a power-shaped bell would be nonsense
 *  on a 0–100 axis. */
export function demoPercentValues(seed: number, count: number = LINE_CHART_POINT_COUNT): number[] {
  return Array.from({ length: count }, (_, i) => {
    const v = 75 + 3 * Math.sin(((i + seed * 5) * Math.PI) / 6);
    return Math.round(v * 10) / 10;
  });
}

/**
 * Effective format of a series' binding: the binding's own format, or
 * the known path's when the binding leaves it unset (§5.1, Phase 6).
 */
export function lineChartSeriesFormat(series: LineChartSeries): 'number' | 'percent' | 'word' {
  if (!series.binding) return 'number';
  return series.binding.format ?? knownPathForBinding(series.binding)?.format ?? 'number';
}

/** The values a series plots: its stored demo history, or the
 *  generated demo curve when it stores none. A percent-bound series
 *  gets the percent curve (a power bell on a 0–100 axis would be
 *  nonsense); anything else gets the power curve for its index.
 *  Never returns an empty array — a series with no values plots a
 *  flat zero line. */
export function lineChartSeriesValues(series: LineChartSeries, index: number): number[] {
  const stored = series.values ?? [];
  if (stored.length > 0) return stored;
  if (lineChartSeriesFormat(series) === 'percent') return demoPercentValues(index);
  return demoSeriesValues(index);
}

/** Append a live value as the newest point, keeping a rolling window
 *  of at most `maxPoints` points. Pure — the renderer holds the
 *  rolling history in state and calls this once per poll. */
export function rollSeriesValues(
  values: number[],
  next: number,
  maxPoints: number = LINE_CHART_POINT_COUNT,
): number[] {
  if (maxPoints <= 1) return [next];
  return [...values.slice(-(maxPoints - 1)), next];
}

export interface LineChartDomain {
  min: number;
  max: number;
}

/** Combined value domain across all series, padded 10% so the line
 *  never touches the plot edges. A flat series gets a ±1 band around
 *  its value instead of a zero-height plot. */
export function lineChartDomain(allValues: number[][]): LineChartDomain {
  let min = Infinity;
  let max = -Infinity;
  for (const values of allValues) {
    for (const v of values) {
      if (Number.isFinite(v)) {
        if (v < min) min = v;
        if (v > max) max = v;
      }
    }
  }
  if (!Number.isFinite(min) || !Number.isFinite(max)) return { min: 0, max: 1 };
  const span = max - min;
  if (span <= 0) return { min: min - 1, max: max + 1 };
  const pad = span * 0.1;
  return { min: min - pad, max: max + pad };
}

export interface LineChartPoint {
  x: number;
  y: number;
}

export interface LineChartGeometry {
  /** Polyline points as an SVG `points` attribute. */
  line: string;
  /** Area path (line + down to the baseline + close). */
  area: string;
  /** The plotted points, for the end dot / hit testing. */
  points: LineChartPoint[];
}

/** Plot geometry for one series inside a `width` × `height` box.
 *  The plot area leaves room for the y labels (left) and the x-axis
 *  tick labels (bottom). Coordinates are rounded to 0.1 px. */
export function lineChartGeometry(
  values: number[],
  width: number,
  height: number,
  domain: LineChartDomain,
): LineChartGeometry {
  const pad = LINE_CHART_PLOT_PAD;
  const padLeft = pad.left;
  const padRight = pad.right;
  const padTop = pad.top;
  const padBottom = pad.bottom;
  const plotW = Math.max(0, width - padLeft - padRight);
  const plotH = Math.max(0, height - padTop - padBottom);
  const span = domain.max - domain.min || 1;
  const round = (n: number) => Math.round(n * 10) / 10;
  const points: LineChartPoint[] = values.map((v, i) => {
    const x = values.length <= 1 ? padLeft + plotW / 2 : padLeft + (i / (values.length - 1)) * plotW;
    const y = padTop + (1 - (v - domain.min) / span) * plotH;
    return { x: round(x), y: round(y) };
  });
  const line = points.map((p) => `${p.x},${p.y}`).join(' ');
  const baselineY = round(padTop + plotH);
  const area =
    points.length === 0
      ? ''
      : `M ${points[0].x} ${baselineY} L ${points.map((p) => `${p.x} ${p.y}`).join(' L ')} L ${points[points.length - 1].x} ${baselineY} Z`;
  return { line, area, points };
}

/** Min / max / latest of one series' values. */
export function lineChartStats(values: number[]): { min: number; max: number; last: number } {
  if (values.length === 0) return { min: 0, max: 0, last: 0 };
  let min = Infinity;
  let max = -Infinity;
  for (const v of values) {
    if (Number.isFinite(v)) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  if (!Number.isFinite(min)) return { min: 0, max: 0, last: 0 };
  return { min, max, last: values[values.length - 1] };
}

export interface LineChartTicks {
  start: string;
  mid: string;
  end: string;
}

function formatTick(date: Date, range: LineChartTimeRange): string {
  if (range === '7d') {
    return date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return date.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false });
}

/** X-axis tick labels for a range ending at `now` (default: now).
 *  Start / middle / end of the range, local time. */
export function lineChartTicks(
  range: LineChartTimeRange,
  now: number = Date.now(),
): LineChartTicks {
  const span = LINE_CHART_TIME_RANGES[range].ms;
  return {
    start: formatTick(new Date(now - span), range),
    mid: formatTick(new Date(now - span / 2), range),
    end: formatTick(new Date(now), range),
  };
}

/** Format a chart value for a legend / axis label: a binding formats
 *  with its own decimals + unit; otherwise up to 2 decimals, trailing
 *  zeros trimmed (10.40 → "10.4"). The `value` is a RAW value — the
 *  binding's scale applies. */
export function formatChartValue(value: number, binding?: WidgetBinding): string {
  if (binding) return formatBindingValue(value, binding);
  return String(Math.round(value * 100) / 100);
}

/**
 * Format a value that is ALREADY in display units (a plotted demo
 * value, or a live `displayNumeric` from `resolveBinding`) for the
 * legend: the binding's decimals + unit, but NOT its scale — applying
 * the scale again would divide a kW value by 1000 a second time.
 */
export function formatChartLegendValue(value: number, binding?: WidgetBinding): string {
  if (!binding) return formatChartValue(value);
  const format = binding.format ?? knownPathForBinding(binding)?.format ?? 'number';
  const decimals =
    binding.decimals ?? knownPathForBinding(binding)?.decimals ?? (format === 'percent' ? 0 : 1);
  const text = value.toFixed(decimals);
  if (format === 'percent') return `${text}%`;
  const unit = binding.unit ?? knownPathForBinding(binding)?.unit ?? '';
  return unit ? `${text} ${unit}` : text;
}
