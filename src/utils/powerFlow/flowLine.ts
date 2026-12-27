import type {
  FlowLineFace,
  LcarsColorToken,
  LcarsWidget,
  PowerFlowNodeState,
} from '../../types/lcars';
import { knownPathForBinding, resolveBinding, type LiveData } from '../bindings';
import {
  POWER_FLOW_KIND_ALT_COLORS,
  POWER_FLOW_KIND_COLORS,
  POWER_FLOW_STATE_WORDS,
} from './constants';
import {
  flowEdgeDuration,
  flowEdgeWidth,
  formatPower,
  isFlowIdle,
} from './metrics';

/**
 * Standalone flow-line routing, label placement, live-value resolution, and
 * AutoConnect target snapping.
 */

/** Connector faces, in the order the Inspector lists them. */
export const FLOW_LINE_FACES: { value: FlowLineFace; label: string }[] = [
  { value: 'top', label: 'Top' },
  { value: 'right', label: 'Right' },
  { value: 'bottom', label: 'Bottom' },
  { value: 'left', label: 'Left' },
];

/** A widget's pixel box on the canvas (or in an export). */
export interface FlowLineBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** One straight leg of a routed line, for label placement. */
export interface FlowLineLeg {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

/** The midpoint of a box face — the connector a line attaches to. */
export function flowLineAnchor(box: FlowLineBox, face: FlowLineFace): { x: number; y: number } {
  const cx = (box.x0 + box.x1) / 2;
  const cy = (box.y0 + box.y1) / 2;
  switch (face) {
    case 'top':
      return { x: cx, y: box.y0 };
    case 'bottom':
      return { x: cx, y: box.y1 };
    case 'left':
      return { x: box.x0, y: cy };
    case 'right':
      return { x: box.x1, y: cy };
  }
}

/**
 * Route one flow line between two boxes, attached to a connector face
 * on each. Orthogonal, like the old power-flow edges: when both faces
 * are horizontal (or both vertical) the line leaves each face
 * perpendicular and bends once at the midpoint — a straight line when
 * the anchors line up. When the faces are mixed (one horizontal, one
 * vertical) it bends once at the corner, leaving the from-face first.
 * The same route feeds the canvas overlay and the HTML export, so
 * they agree; `layoutPowerFlow` routes its edges through here too.
 */
export function routeFlowLine(
  fromBox: FlowLineBox,
  toBox: FlowLineBox,
  fromFace: FlowLineFace,
  toFace: FlowLineFace,
): { d: string; legs: FlowLineLeg[]; start: { x: number; y: number }; end: { x: number; y: number } } {
  const start = flowLineAnchor(fromBox, fromFace);
  const end = flowLineAnchor(toBox, toFace);
  const fromHorizontal = fromFace === 'left' || fromFace === 'right';
  const toHorizontal = toFace === 'left' || toFace === 'right';
  const sx = start.x;
  const sy = start.y;
  const tx = end.x;
  const ty = end.y;
  if (fromHorizontal && toHorizontal) {
    if (sy === ty) {
      return { d: `M ${sx} ${sy} L ${tx} ${ty}`, legs: [{ x1: sx, y1: sy, x2: tx, y2: ty }], start, end };
    }
    const mx = (sx + tx) / 2;
    return {
      d: `M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ty} L ${tx} ${ty}`,
      legs: [
        { x1: sx, y1: sy, x2: mx, y2: sy },
        { x1: mx, y1: sy, x2: mx, y2: ty },
        { x1: mx, y1: ty, x2: tx, y2: ty },
      ],
      start,
      end,
    };
  }
  if (!fromHorizontal && !toHorizontal) {
    if (sx === tx) {
      return { d: `M ${sx} ${sy} L ${tx} ${ty}`, legs: [{ x1: sx, y1: sy, x2: tx, y2: ty }], start, end };
    }
    const my = (sy + ty) / 2;
    return {
      d: `M ${sx} ${sy} L ${sx} ${my} L ${tx} ${my} L ${tx} ${ty}`,
      legs: [
        { x1: sx, y1: sy, x2: sx, y2: my },
        { x1: sx, y1: my, x2: tx, y2: my },
        { x1: tx, y1: my, x2: tx, y2: ty },
      ],
      start,
      end,
    };
  }
  // Mixed faces: one corner, leaving the from-face first.
  if (fromHorizontal) {
    return {
      d: `M ${sx} ${sy} L ${tx} ${sy} L ${tx} ${ty}`,
      legs: [
        { x1: sx, y1: sy, x2: tx, y2: sy },
        { x1: tx, y1: sy, x2: tx, y2: ty },
      ],
      start,
      end,
    };
  }
  return {
    d: `M ${sx} ${sy} L ${sx} ${ty} L ${tx} ${ty}`,
    legs: [
      { x1: sx, y1: sy, x2: sx, y2: ty },
      { x1: sx, y1: ty, x2: tx, y2: ty },
    ],
    start,
    end,
  };
}

/**
 * Pick a label position for an edge from candidate spots around its legs
 * (above each horizontal leg, beside each vertical leg), returning the
 * first whose text box clears every node box. A label wider than its leg
 * spills over the source box when centred or start-anchored, so the
 * candidates also try end-anchored and the other legs. Falls back to
 * above the first leg if nothing is clear.
 */
export function placeEdgeLabel(
  legs: { x1: number; y1: number; x2: number; y2: number }[],
  label: string,
  fontSize: number,
  boxes: FlowLineBox[],
): { x: number; y: number; anchor: 'start' | 'end' } {
  const w = label.length * fontSize * 0.6;
  const clear = (x0: number, y0: number, x1: number, y1: number) =>
    !boxes.some((b) => x0 < b.x1 && x1 > b.x0 && y0 < b.y1 && y1 > b.y0);
  const candidates: { x: number; y: number; anchor: 'start' | 'end' }[] = [];
  for (const leg of legs) {
    if (leg.y1 === leg.y2) {
      // Horizontal leg: label above it, anchored at either end.
      candidates.push(
        { x: Math.min(leg.x1, leg.x2) + 4, y: leg.y1 - 8, anchor: 'start' },
        { x: Math.max(leg.x1, leg.x2) - 4, y: leg.y1 - 8, anchor: 'end' },
      );
    } else {
      // Vertical leg: label beside it, vertically centred.
      const midY = (leg.y1 + leg.y2) / 2;
      candidates.push(
        { x: leg.x1 + 8, y: midY, anchor: 'start' },
        { x: leg.x1 - 8, y: midY, anchor: 'end' },
      );
    }
  }
  for (const c of candidates) {
    const x0 = c.anchor === 'start' ? c.x : c.x - w;
    const x1 = c.anchor === 'start' ? c.x + w : c.x;
    if (clear(x0, c.y - fontSize, x1, c.y + 4)) return c;
  }
  return candidates[0] ?? { x: 0, y: 0, anchor: 'start' };
}

/**
 * Route a flow line and place its label: the first candidate spot
 * around the legs that clears both endpoint boxes (same rule as the
 * old power-flow edges).
 */
export function layoutFlowLine(
  fromBox: FlowLineBox,
  toBox: FlowLineBox,
  fromFace: FlowLineFace,
  toFace: FlowLineFace,
  label: string,
  fontSize: number,
): {
  d: string;
  legs: FlowLineLeg[];
  start: { x: number; y: number };
  end: { x: number; y: number };
  labelX: number;
  labelY: number;
  labelAnchor: 'start' | 'end';
} {
  const routed = routeFlowLine(fromBox, toBox, fromFace, toFace);
  const placed = placeEdgeLabel(routed.legs, label, fontSize, [fromBox, toBox]);
  return { ...routed, labelX: placed.x, labelY: placed.y, labelAnchor: placed.anchor };
}

/** The endpoint widgets a flow line references, or null when missing. */
export function flowLineEndpoints(
  line: Pick<LcarsWidget, 'flowLineFrom' | 'flowLineTo'>,
  widgets: LcarsWidget[],
): { from: LcarsWidget | undefined; to: LcarsWidget | undefined } {
  return {
    from: widgets.find((w) => w.id === line.flowLineFrom),
    to: widgets.find((w) => w.id === line.flowLineTo),
  };
}

/**
 * Reference check for a flow line. A dangling line (missing endpoint,
 * or both ends on the same widget) warns, never errors — the line
 * renders nothing on the canvas and the Inspector names the problem.
 */
export function flowLineReferencesValid(
  line: Pick<LcarsWidget, 'flowLineFrom' | 'flowLineTo'>,
  widgets: LcarsWidget[],
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  if (!line.flowLineFrom) issues.push('flow line has no source widget');
  else if (!widgets.some((w) => w.id === line.flowLineFrom)) {
    issues.push(`flow line references unknown source widget: ${line.flowLineFrom}`);
  }
  if (!line.flowLineTo) issues.push('flow line has no target widget');
  else if (!widgets.some((w) => w.id === line.flowLineTo)) {
    issues.push(`flow line references unknown target widget: ${line.flowLineTo}`);
  }
  if (
    line.flowLineFrom &&
    line.flowLineTo &&
    line.flowLineFrom === line.flowLineTo
  ) {
    issues.push('flow line connects a widget to itself');
  }
  return { valid: issues.length === 0, issues };
}

/**
 * A widget's static value converted to watts, from its unit. Flow
 * lines carry power, and their sources can be any widget — including
 * readouts that store kW-scale numbers (a "10.40 kW" readout has
 * value 10.4, unit "kW"). Reading that raw number as watts fed 10 W
 * into the flow math, so the line went idle, dim and thin, and the
 * width control's +0–4 px was nearly invisible on a 3 px line at
 * 35% opacity. Units that are not power (%, V, kWh, …) carry no
 * power: null, never the raw number dressed up as watts.
 */
export function flowSourceWatts(
  value: number | undefined,
  unit: string | undefined,
): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const u = (unit ?? 'W').trim().toLowerCase();
  if (u === 'w' || u === 'watts') return Math.max(0, value);
  if (u === 'kw' || u === 'kilowatts') return Math.max(0, value) * 1000;
  if (u === 'mw' || u === 'megawatts') return Math.max(0, value) * 1_000_000;
  return null;
}

/**
 * Flow power (W) for a line, from its source widget's value — lines
 * carry no power of their own. Same live rules as a power node: a
 * bound source follows its binding in preview (unavailable → 0 W, so
 * the line dims instead of showing a frozen number); a percent binding
 * (SoC on a storage node) is not a power, so the static value stands.
 * In the editor (no live data) the static value is the demo value,
 * converted to watts from the source's unit.
 */
export function flowLineWatts(
  line: Pick<LcarsWidget, 'flowLineFrom'>,
  widgets: LcarsWidget[],
  liveData?: LiveData,
  isPreview?: boolean,
): number {
  const from = widgets.find((w) => w.id === line.flowLineFrom);
  if (!from) return 0;
  const staticValue = flowSourceWatts(from.value, from.unit) ?? 0;
  if (!from.binding || !liveData || !isPreview) return staticValue;
  if (liveData.status === 'stale' || liveData.status === 'error' || liveData.snapshot == null) {
    return 0;
  }
  const resolved = resolveBinding(from.binding, liveData.snapshot);
  if (resolved.missing || resolved.numeric == null) return 0;
  const isPercent =
    from.binding.format === 'percent' ||
    (from.binding ? knownPathForBinding(from.binding)?.format === 'percent' : false);
  // A percent binding reads a state of charge, not a power — the line
  // keeps the static power value instead of drawing SoC as watts.
  if (isPercent) return staticValue;
  return resolved.numeric;
}

/** Source state word for a line's label, or undefined when unknown. */
export function flowLineSourceState(
  line: Pick<LcarsWidget, 'flowLineFrom'>,
  widgets: LcarsWidget[],
): PowerFlowNodeState | undefined {
  const from = widgets.find((w) => w.id === line.flowLineFrom);
  return from?.powerNodeState;
}

/**
 * Whether the source widget's live power is unknown in preview (§5.2:
 * stale/error feed, no snapshot, or a binding that resolves to nothing).
 * Unbound sources are never stale — their static value stands.
 */
export function flowLineSourceStale(
  line: Pick<LcarsWidget, 'flowLineFrom'>,
  widgets: LcarsWidget[],
  liveData?: LiveData,
  isPreview?: boolean,
): boolean {
  if (!isPreview || !liveData) return false;
  const from = widgets.find((w) => w.id === line.flowLineFrom);
  if (!from?.binding) return false;
  if (liveData.status === 'stale' || liveData.status === 'error' || liveData.snapshot == null) {
    return true;
  }
  const resolved = resolveBinding(from.binding, liveData.snapshot);
  return resolved.missing || resolved.numeric == null;
}

/**
 * Whether the source widget has a power value the line can show. A
 * finite static value always counts; otherwise only a binding that
 * resolves to a number in preview counts (a percent binding reads a
 * state of charge, not a power, so it never counts on its own). A
 * source with neither has no power — the line shows nothing rather
 * than inventing a number.
 */
export function flowLineSourceHasPower(
  line: Pick<LcarsWidget, 'flowLineFrom'>,
  widgets: LcarsWidget[],
  liveData?: LiveData,
  isPreview?: boolean,
): boolean {
  const from = widgets.find((w) => w.id === line.flowLineFrom);
  if (!from) return false;
  if (flowSourceWatts(from.value, from.unit) != null) return true;
  if (!from.binding) return false;
  const isPercent =
    from.binding.format === 'percent' ||
    knownPathForBinding(from.binding)?.format === 'percent';
  if (isPercent) return false;
  if (!liveData || !isPreview) return false;
  if (flowLineSourceStale(line, widgets, liveData, isPreview)) return false;
  const resolved = resolveBinding(from.binding, liveData.snapshot);
  return !resolved.missing && resolved.numeric != null;
}

/**
 * Line colours as tokens. Explicit per-line colours win; otherwise the
 * source node's kind colours (a power node looks exactly like the same
 * node in the old power-flow widget); otherwise the source widget's
 * own colour, with its secondary colour as the dash accent.
 */
export function flowLineColors(
  line: Pick<LcarsWidget, 'flowLineColor' | 'flowLineAltColor' | 'flowLineFrom'>,
  widgets: LcarsWidget[],
): { base: LcarsColorToken; alt: LcarsColorToken } {
  const from = widgets.find((w) => w.id === line.flowLineFrom);
  const kind = from?.powerNodeKind;
  return {
    base:
      line.flowLineColor ??
      (kind ? POWER_FLOW_KIND_COLORS[kind] : (from?.color ?? 'primary')),
    alt:
      line.flowLineAltColor ??
      (kind ? POWER_FLOW_KIND_ALT_COLORS[kind] : (from?.secondaryColor ?? 'highlight')),
  };
}

/**
 * Label text for a line. A set label shows as-is while the flow is
 * live; idle (< 50 W) and zero flows show `0 W` with the source state
 * word instead of a frozen number — prefixed by the label when one is
 * set. A live flow with no label shows the source's power, same format
 * as the old power-flow edge labels ("4.82 kW"). `source` (from
 * `flowLineSourceHasPower` / `flowLineSourceStale`) is optional:
 * without it the label is computed from the watts alone, while with
 * it stale live data renders `—` and a source with no power renders
 * nothing rather than an invented number.
 */
export function flowLineLabelText(
  line: Pick<LcarsWidget, 'label'>,
  watts: number,
  sourceState?: PowerFlowNodeState,
  source?: { hasPower: boolean; stale: boolean },
): string {
  if (source?.stale) return line.label ? `${line.label} · —` : '—';
  if (source && !source.hasPower) return line.label ?? '';
  if (isFlowIdle(watts)) {
    const stateWord = sourceState ? ` · ${POWER_FLOW_STATE_WORDS[sourceState]}` : '';
    const zero = `0 W${stateWord}`;
    return line.label ? `${line.label} · ${zero}` : zero;
  }
  return line.label ? line.label : formatPower(watts);
}

/** Pipe thickness for a line (sub-linear √ scale, 3–9 px + extra). */
export function flowLineWidth(
  line: Pick<LcarsWidget, 'flowLineWidthExtra'>,
  watts: number,
): number {
  return flowEdgeWidth(watts, line.flowLineWidthExtra ?? 0);
}

/**
 * Dash-animation cycle (s) for a line. A set duration overrides the
 * power-derived cycle (kept for layouts that set one); otherwise the
 * cycle derives from the flow divided by the speed multiplier
 * (`flowLineSpeed`, 0.25–4×, unset = 1×). A non-positive override is
 * ignored. Idle lines stop either way (null).
 */
export function flowLineDuration(
  line: Pick<LcarsWidget, 'flowLineDuration' | 'flowLineSpeed'>,
  watts: number,
): number | null {
  if (line.flowLineDuration != null && line.flowLineDuration > 0) {
    return isFlowIdle(watts) ? null : line.flowLineDuration;
  }
  const base = flowEdgeDuration(watts);
  if (base == null) return null;
  const speed =
    line.flowLineSpeed != null && Number.isFinite(line.flowLineSpeed)
      ? Math.min(4, Math.max(0.25, line.flowLineSpeed))
      : 1;
  return base / speed;
}

/**
 * AutoConnect snap target: the nearest widget face anchor to a dragged
 * line end, within `threshold` px. Returns null when nothing is near
 * enough — the end then stays disconnected where it was dropped.
 */
export function nearestFlowLineTarget(
  point: { x: number; y: number },
  candidates: { id: string; box: FlowLineBox }[],
  threshold = 56,
): { id: string; face: FlowLineFace; anchor: { x: number; y: number }; distance: number } | null {
  let best: { id: string; face: FlowLineFace; anchor: { x: number; y: number }; distance: number } | null =
    null;
  const faces: FlowLineFace[] = ['left', 'right', 'top', 'bottom'];
  for (const c of candidates) {
    for (const face of faces) {
      const anchor = flowLineAnchor(c.box, face);
      const distance = Math.hypot(anchor.x - point.x, anchor.y - point.y);
      if (distance <= threshold && (best == null || distance < best.distance)) {
        best = { id: c.id, face, anchor, distance };
      }
    }
  }
  return best;
}
