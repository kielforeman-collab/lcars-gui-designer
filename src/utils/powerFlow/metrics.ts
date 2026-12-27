import type {
  LcarsWidget,
  PowerFlowNode,
  PowerFlowNodeState,
} from '../../types/lcars';
import { DEMO_SNAPSHOT, getPathValue } from '../bindings';
import {
  POWER_FLOW_BATTERY_ICON_H,
  POWER_FLOW_IDLE_WATTS,
  POWER_FLOW_INVERTER_ICON_H,
  POWER_FLOW_REFERENCE_WATTS,
  POWER_FLOW_STATE_WORDS,
  POWER_FLOW_STRING_BAR_H,
  inverterSpecForModel,
} from './constants';

/**
 * Power-flow sizing, solar string resolution, flow-edge visual math, and
 * text formatting helpers.
 */

/** Content blocks of a power node, for the height calculation. */
export interface PowerNodeContentOptions {
  showIcon: boolean;
  showSecondary: boolean;
  specLineCount: number;
  stringBarCount: number;
  graphRowCount: number;
  showState: boolean;
  iconHeight?: number;
}

/**
 * Stacked content height (px) of a power node: header + icon + value +
 * secondary + one line per spec + one row per string bar / graph row +
 * state line + padding. The renderer sizes the node box to this height
 * (scaling down only if the grid cell is shorter), so text never
 * overflows the box. Mirrors the old powerFlowNodeBoxHeight proportions
 * (header 24, value ~1.15×, sublabel lines 1.5×).
 */
export function powerNodeContentHeight(
  valueSize: number,
  sublabelSize: number,
  opts: PowerNodeContentOptions,
): number {
  let height = 24; // header bar
  if (opts.showIcon) height += (opts.iconHeight ?? POWER_FLOW_INVERTER_ICON_H) + 6;
  height += Math.round(valueSize * 1.15);
  if (opts.showSecondary) height += sublabelSize * 1.5;
  height += opts.specLineCount * sublabelSize * 1.5;
  if (opts.stringBarCount > 0) height += opts.stringBarCount * POWER_FLOW_STRING_BAR_H + 6;
  if (opts.graphRowCount > 0) height += opts.graphRowCount * POWER_FLOW_STRING_BAR_H + 6;
  if (opts.showState) height += sublabelSize * 1.5 + 8;
  return Math.round(height + 8);
}

// ---------------------------------------------------------------------------
// Per-string solar graphs
// ---------------------------------------------------------------------------

/**
 * Per-string MPPT powers for a solar node, resolved from a snapshot
 * (live or demo). The string count follows the data — the `mppts` array
 * length when present (4 on Kiel's RX-12K) — and falls back to the
 * demo snapshot (4 strings) when there is no snapshot at all. A null
 * value means unknown (stale/error in preview): the bar renders `—`,
 * never a frozen number. `visible` applies the widget's per-string
 * toggles; `stringGraphs` off hides every bar.
 */
export interface SolarStringData {
  values: (number | null)[];
  visible: boolean[];
}

export function resolveSolarStrings(
  widget: Pick<LcarsWidget, 'stringGraphs' | 'hiddenStrings'>,
  snapshot: Record<string, unknown> | null | undefined,
  unavailable: boolean,
): SolarStringData {
  const enabled = widget.stringGraphs !== false;
  const hidden = new Set(widget.hiddenStrings ?? []);
  const data = snapshot ?? DEMO_SNAPSHOT;
  const mppts = getPathValue(data, 'inverters[0].mppts');
  const count =
    Array.isArray(mppts) && mppts.length > 0 ? mppts.length : 4;
  const values = Array.from({ length: count }, (_, i) => {
    if (unavailable) return null;
    const v = getPathValue(data, `inverters[0].mppts[${i}].power_w`);
    return typeof v === 'number' && Number.isFinite(v) ? v : null;
  });
  return { values, visible: values.map((_, i) => enabled && !hidden.has(i)) };
}

/**
 * Extra node height (px) beyond the base box: the inverter pictogram +
 * spec lines for inverter nodes, the visible string bars for solar
 * nodes. The layout and the renderer both use this, so the box always
 * fits its content.
 */
export function powerFlowNodeExtraHeight(
  node: PowerFlowNode,
  sublabelSize: number,
  stringBarCount: number,
): number {
  let extra = 0;
  if (node.kind === 'inverter') {
    extra += POWER_FLOW_INVERTER_ICON_H + 6;
    if (inverterSpecForModel(node.model ?? node.sublabel)) {
      extra += sublabelSize * 1.5 * 2 + 4;
    }
  }
  if (node.kind === 'battery' && node.model === 'RX-LFP48100H') {
    extra += POWER_FLOW_BATTERY_ICON_H + 6;
  }
  if (node.kind === 'solar' && stringBarCount > 0) {
    extra += stringBarCount * POWER_FLOW_STRING_BAR_H + 6;
  }
  return extra;
}

/** Full box height (px) for one node, base content plus its extras. */
export function powerFlowNodeBoxHeight(
  node: PowerFlowNode,
  valueSize: number,
  sublabelSize: number,
  stringBarCount: number,
): number {
  const secondaryH = node.secondaryValue != null ? sublabelSize * 1.5 : 0;
  const base = Math.round(24 + valueSize * 1.15 + secondaryH + sublabelSize * 1.3 + 16);
  return base + powerFlowNodeExtraHeight(node, sublabelSize, stringBarCount);
}

// ---------------------------------------------------------------------------
// Flow math
// ---------------------------------------------------------------------------

/**
 * Edge pipe thickness in px for a flow of `watts`. Sub-linear (square
 * root) and capped: 3 px at rest, 9 px at or above the reference power
 * (raised a notch from 2–8 px so the lines read thicker without
 * overwhelming the nodes). `extraPx` is the widget's flow-width
 * property (0 by default); idle flows stay at the floor.
 */
export function flowEdgeWidth(watts: number, extraPx = 0): number {
  const w = Math.max(0, watts);
  return 3 + Math.max(0, extraPx) + 6 * Math.min(1, Math.sqrt(w / POWER_FLOW_REFERENCE_WATTS));
}

/**
 * Arrowhead size in px for a line of `width` px. The markers are fixed
 * 14×14 `userSpaceOnUse` triangles anchored with refX 11/14 of the way
 * along, and the line ends in a round cap — a disc of radius width/2
 * around the path end. While the width extra capped at +4 px the
 * thickest line was 13 px, so the 14 px arrow still poked out; at the
 * new +32 px cap a line can be 41 px wide, and the whole triangle
 * (11 px behind the end, 3 px beyond it) sits inside the 20.5 px cap
 * disc. Same fill colour as the stroke, so the arrow vanishes into
 * the cap.
 *
 * The arrow therefore scales with the line: 14 px at the nominal 9 px
 * line (reference power, zero extra — thin lines don't change), then
 * +3 px for every extra px of line width. That keeps the arrow wider
 * than the line at every width, and above ~20 px the tip pokes out
 * past the cap too: the tip overhang is 3/14 of the size, and
 * 3/14·(14 + 3·(w − 9)) > w/2 exactly when w > 19.5.
 */
export function flowArrowSize(width: number): number {
  return Math.round(14 + 3 * Math.max(0, width - 9));
}

/**
 * Dash pattern (px) for a flow line of `width` px. Every animated dash
 * used the same fixed `6 6` pattern with round line caps — and round
 * caps extend each dash by half the stroke width on each end, so the
 * visible gap between dashes is `6 − width` px. Once the line is 6 px
 * wide the gaps close completely and the dashed overlay renders as a
 * solid line: the dashoffset animation has no visible pattern to move,
 * so the animation vanishes. That is why it only showed at the lowest
 * line widths (3–5 px) and disappeared as soon as the line scaled up
 * — the same family as the arrowhead being swallowed by the round cap,
 * but in the dash pattern instead of the marker.
 *
 * The pattern therefore scales with the line: below 6 px it stays
 * exactly `6 6` (thin lines don't change); at 6 px and above the dash
 * tracks the width and the gap is twice the dash, so the visible gap
 * (gap minus the width the round caps eat) is one full line width and
 * the visible dash is two — clear marching segments at every width,
 * up to the 41 px max (41/82). `period` is dash + gap: the dashoffset
 * animation must move by exactly one period per cycle for a seamless
 * loop, so the renderers animate `to` by `-period`, not a fixed -12.
 */
export function flowDashPattern(width: number): {
  dash: number;
  gap: number;
  period: number;
} {
  const w = Math.max(0, Math.round(width));
  if (w < 6) return { dash: 6, gap: 6, period: 12 };
  return { dash: w, gap: 2 * w, period: 3 * w };
}

/**
 * Dash-animation cycle in seconds for a flow of `watts`. Faster flow =
 * shorter cycle (0.6 s at reference power), slower flow = longer cycle
 * (up to 1.5 s). Idle flows do not animate at all. The curve is
 * deliberately quick: at the old 1.2–3 s range the dashes crawled at
 * 4–10 px/s and read as a faint shimmer, not a flow.
 */
export function flowEdgeDuration(watts: number): number | null {
  if (watts < POWER_FLOW_IDLE_WATTS) return null;
  const t = Math.min(1, Math.sqrt(watts / POWER_FLOW_REFERENCE_WATTS));
  return 1.5 - 0.9 * t;
}

/** Is this flow idle (below ~50 W)? Idle edges dim and stop animating. */
export function isFlowIdle(watts: number): boolean {
  return watts < POWER_FLOW_IDLE_WATTS;
}

/**
 * Format a power value for a node/edge label. Below 1 kW show watts as a
 * whole number; at/above 1 kW show kW with two decimals (matches the Dec
 * 2026 mockup: "4.82 KW"). Zero flow is shown as "0 W" — the caller pairs
 * it with the IDLE state word, never a frozen number.
 */
export function formatPower(watts: number): string {
  const w = Math.max(0, watts);
  if (w < 1000) return `${Math.round(w)} W`;
  return `${(w / 1000).toFixed(2)} kW`;
}

/** Format a secondary value (e.g. today's kWh) with its unit. Integers
 *  print whole; non-integers keep one decimal. */
export function formatSecondary(value: number | undefined, unit: string | undefined): string {
  if (value == null) return '';
  const rounded = Number.isInteger(value) ? String(value) : value.toFixed(1);
  return unit ? `${rounded} ${unit}` : rounded;
}

/**
 * Truncate text with an ellipsis so it fits `maxWidth` px at `fontSize`
 * px. Advance estimate: 0.55 em/char (Antonio at small sizes). Used for
 * node labels and sublabels, which must never overflow their box.
 */
export function truncateText(text: string, maxWidth: number, fontSize: number): string {
  const charW = fontSize * 0.55;
  if (text.length * charW <= maxWidth) return text;
  const budget = Math.max(0, Math.floor(maxWidth / charW) - 1);
  return `${text.slice(0, budget)}…`;
}

/**
 * Fit a "sublabel · STATE" line into `maxWidth` px. The state word is
 * never truncated — the sublabel is ellipsised first, so IDLE/STANDBY/
 * FAULT always reads.
 */
export function fitStateLine(
  sublabel: string | undefined,
  state: PowerFlowNodeState,
  maxWidth: number,
  fontSize: number,
): string {
  const stateWord = POWER_FLOW_STATE_WORDS[state];
  if (!sublabel) return stateWord;
  const charW = fontSize * 0.55;
  const full = `${sublabel} · ${stateWord}`;
  if (full.length * charW <= maxWidth) return full;
  const budget = Math.max(
    0,
    Math.floor((maxWidth - (stateWord.length + 3) * charW) / charW) - 1,
  );
  return `${sublabel.slice(0, budget)}… · ${stateWord}`;
}
