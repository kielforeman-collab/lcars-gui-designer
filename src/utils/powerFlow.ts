import type {
  FlowLineFace,
  LcarsColorToken,
  LcarsWidget,
  PowerFlowEdge,
  PowerFlowNode,
  PowerFlowNodeKind,
  PowerFlowNodeState,
  PowerFlowPreset,
} from '../types/lcars';
import { DEMO_SNAPSHOT, getPathValue, knownPathForBinding, resolveBinding, type LiveData } from './bindings';

/**
 * Power-flow schematic model — Phase 3 (§3.1, §3.3, §3.4).
 *
 * Pure functions only (no React): node-kind colours, diagram presets,
 * flow-line geometry (thickness / speed scale sub-linearly with power and
 * are capped), idle/zero handling, and value formatting. The renderer
 * (LcarsWidgetRenderer) and the HTML exporter both consume this module so
 * the canvas and the export agree.
 */

// ---------------------------------------------------------------------------
// Node kinds
// ---------------------------------------------------------------------------

/** One fixed colour token per node kind, everywhere (§3.1). */
export const POWER_FLOW_KIND_COLORS: Record<PowerFlowNodeKind, LcarsColorToken> = {
  solar: 'primary', // orange — the source of the flow
  battery: 'ice', // pale blue — stored energy
  inverter: 'info', // blue — conversion centre
  generator: 'highlight', // barley — backup source
  load: 'secondary', // violet — what is consumed
  grid: 'muted', // subdued — the external connection
};

export const POWER_FLOW_KIND_LABELS: Record<PowerFlowNodeKind, string> = {
  solar: 'Solar',
  battery: 'Battery',
  inverter: 'Inverter',
  generator: 'Generator',
  load: 'Load',
  grid: 'Grid',
};

/**
 * Second colour for the animated dashes: while a flow is animating, the
 * dash segments alternate between the kind colour (the solid base line)
 * and this token (the moving dashed overlay), so the animation reads as
 * moving segments rather than a single-colour march. Per-kind colours
 * themselves are unchanged.
 */
export const POWER_FLOW_KIND_ALT_COLORS: Record<PowerFlowNodeKind, LcarsColorToken> = {
  solar: 'highlight', // orange base, barley dashes
  battery: 'info', // pale blue base, blue dashes
  inverter: 'ice', // blue base, pale blue dashes
  generator: 'primary', // barley base, orange dashes
  load: 'accent', // violet base, red dashes
  grid: 'ice', // muted base, pale blue dashes
};

export const POWER_FLOW_NODE_STATES: PowerFlowNodeState[] = [
  'active',
  'idle',
  'standby',
  'fault',
];

export const POWER_FLOW_STATE_WORDS: Record<PowerFlowNodeState, string> = {
  active: 'ACTIVE',
  idle: 'IDLE',
  standby: 'STANDBY',
  fault: 'FAULT',
};

/** Flow below this power (W) is idle: the edge dims and flow stops (§3.1). */
export const POWER_FLOW_IDLE_WATTS = 50;

/** Reference power for the sub-linear flow scale (§3.1). */
export const POWER_FLOW_REFERENCE_WATTS = 12000;

// ---------------------------------------------------------------------------
// Inverter model specs (nameplate ratings, not live values)
// ---------------------------------------------------------------------------

/**
 * Rated specs for a known inverter model, shown as extra lines in the
 * taller inverter node. These are the manufacturer's nameplate numbers
 * — Kiel's verified hardware truth for the RX-12K (11.4 kW output,
 * 17.1 kW PV max, 228 A battery, 4 MPPTs) — not live readings; the live
 * output is the node's big value. Unknown models get no spec lines
 * (and the generic unit pictogram); never invent specs for a model
 * that is not listed here.
 */
export interface InverterModelSpec {
  /** Display name, e.g. 'RUiXU RX-12K'. */
  model: string;
  /** Substrings that identify the model in a node `model`/sublabel. */
  match: string[];
  /** Rated AC output, kW (omitted when not verified — never invented). */
  outputKw?: number;
  /** Max PV input, kW (omitted when not verified). */
  pvMaxKw?: number;
  /** Max battery charge/discharge current, A (omitted when not verified). */
  batteryAmps?: number;
  /** MPPT tracker count. */
  mppts: number;
}

export const INVERTER_MODEL_SPECS: InverterModelSpec[] = [
  {
    model: 'RUiXU RX-12K',
    match: ['rx12k', 'rx-12k'],
    outputKw: 11.4,
    pvMaxKw: 17.1,
    batteryAmps: 228,
    mppts: 4,
  },
  {
    // Sunon 12: 2 MPPTs (Kiel, Dec 15 2026). Other nameplate numbers
    // are not verified here, so they are omitted, never invented.
    model: 'Sunon 12',
    match: ['sunon12', 'sunon-12'],
    mppts: 2,
  },
  {
    // EG4 12000XP: 2 MPPTs, 12 kW out, 24 kW utilized PV — EG4 spec
    // sheet v1.2 (NUMBER OF MPPTS 2, INPUTS PER MPPT 2/2).
    model: 'EG4 12000XP',
    match: ['12000xp', 'eg412000xp'],
    outputKw: 12,
    pvMaxKw: 24,
    mppts: 2,
  },
];

/** Model names offered by the inverter model selector, in menu order. */
export const INVERTER_MODEL_CHOICES = ['RX-12K', 'Sunon 12', 'EG4 12000XP'] as const;

/** The spec for a model string (node `model`, else its sublabel), or null. */
export function inverterSpecForModel(model: string | undefined): InverterModelSpec | null {
  if (!model) return null;
  const key = model.toLowerCase().replace(/[^a-z0-9]/g, '');
  return INVERTER_MODEL_SPECS.find((s) => s.match.some((m) => key.includes(m))) ?? null;
}

/** The two spec lines for an inverter node, e.g. `OUT 11.4 kW · PV MAX 17.1 kW`. */
export function inverterSpecLines(spec: InverterModelSpec): string[] {
  const lines: string[] = [];
  const top = [
    spec.outputKw != null ? `OUT ${spec.outputKw} kW` : null,
    spec.pvMaxKw != null ? `PV MAX ${spec.pvMaxKw} kW` : null,
  ].filter(Boolean);
  if (top.length) lines.push(top.join(' · '));
  lines.push(
    [spec.batteryAmps != null ? `BATT ${spec.batteryAmps} A` : null, `${spec.mppts} MPPT`]
      .filter(Boolean)
      .join(' · '),
  );
  return lines;
}

// ---------------------------------------------------------------------------
// Generic power node (mini-plan Phase 1)
// ---------------------------------------------------------------------------

/** Semantic role of a standalone power node. */
export type PowerNodeRole = 'source' | 'sink' | 'storage' | 'converter';

/**
 * One-click preset for a power node: the six old node kinds, each
 * filling in role, label, colour and content defaults. Colours are the
 * same fixed per-kind colours as POWER_FLOW_KIND_COLORS above, so a
 * node built from a preset looks exactly like the same node in the old
 * power-flow widget.
 */
export interface PowerNodeRolePreset {
  role: PowerNodeRole;
  label: string;
  color: LcarsColorToken;
  /** Show the inverter pictogram (converter preset only — it is the only
   *  icon drawing that exists). */
  showIcon: boolean;
  /** Show the per-string bars (solar preset only — MPPT data is solar). */
  showStrings: boolean;
}

export const POWER_NODE_ROLE_PRESETS: Record<PowerFlowNodeKind, PowerNodeRolePreset> = {
  solar: { role: 'source', label: 'SOLAR ARRAY', color: 'primary', showIcon: false, showStrings: true },
  battery: { role: 'storage', label: 'BATTERY BANK', color: 'ice', showIcon: false, showStrings: false },
  inverter: { role: 'converter', label: 'INVERTER', color: 'info', showIcon: true, showStrings: false },
  generator: { role: 'source', label: 'GENERATOR', color: 'highlight', showIcon: false, showStrings: false },
  load: { role: 'sink', label: 'HOME LOAD', color: 'secondary', showIcon: false, showStrings: false },
  grid: { role: 'sink', label: 'GRID', color: 'muted', showIcon: false, showStrings: false },
};

/**
 * Widget patch a role preset applies: preset kind + role + colour +
 * label + content defaults. The user can change any of them afterwards;
 * the preset only fills in the starting point.
 */
export function powerNodePresetPatch(kind: PowerFlowNodeKind): Partial<LcarsWidget> {
  const p = POWER_NODE_ROLE_PRESETS[kind];
  return {
    powerNodeKind: kind,
    powerNodeRole: p.role,
    color: p.color,
    label: p.label,
    powerNodeShowIcon: p.showIcon,
    powerNodeShowStrings: p.showStrings,
  };
}

/**
 * The nameplate spec lines for a model, one spec per line — the fix for
 * the overflowing inverter text, where `OUT 11.4 kW · PV MAX 17.1 kW`
 * was a single long line. Unlike inverterSpecLines (kept unchanged for
 * the old power-flow widget), each spec gets its own line.
 */
export function inverterSpecLinesPerLine(spec: InverterModelSpec): string[] {
  return [
    spec.outputKw != null ? `OUT ${spec.outputKw} kW` : null,
    spec.pvMaxKw != null ? `PV MAX ${spec.pvMaxKw} kW` : null,
    spec.batteryAmps != null ? `BATT ${spec.batteryAmps} A` : null,
    `${spec.mppts} MPPT`,
  ].filter((l): l is string => l != null);
}

/**
 * Effective spec lines for a power node, one spec per line. Explicit
 * `powerNodeSpecLines` win; otherwise a known model contributes its
 * nameplate lines (falling back to the sublabel for the model, as the
 * old node does); unknown models get none — specs are never invented.
 */
export function powerNodeSpecLines(
  widget: Pick<LcarsWidget, 'powerNodeModel' | 'powerNodeSpecLines' | 'sublabel'>,
): string[] {
  if (widget.powerNodeSpecLines && widget.powerNodeSpecLines.length > 0) {
    return widget.powerNodeSpecLines;
  }
  const spec = inverterSpecForModel(widget.powerNodeModel ?? widget.sublabel);
  return spec ? inverterSpecLinesPerLine(spec) : [];
}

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

/** Height (px) of the mini inverter pictogram inside an inverter node. */
export const POWER_FLOW_INVERTER_ICON_H = 30;

/** Height (px) of the RUiXU rack-battery pictogram inside a battery node. */
export const POWER_FLOW_BATTERY_ICON_H = 44;

/** Height (px) of one per-string bar row inside a solar node. */
export const POWER_FLOW_STRING_BAR_H = 13;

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

// ---------------------------------------------------------------------------
// Flow line — a component, not an edge (mini-plan Phase 2)
// ---------------------------------------------------------------------------

// ---------------------------------------------------------------------------
// Flow line — a component, not an edge (mini-plan Phase 2)
// ---------------------------------------------------------------------------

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

// ---------------------------------------------------------------------------
// Presets
// ---------------------------------------------------------------------------

interface PresetNodeSpec {
  id: string;
  label: string;
  sublabel?: string;
  kind: PowerFlowNodeKind;
  value: number;
  unit: string;
  secondaryValue?: number;
  secondaryUnit?: string;
  state: PowerFlowNodeState;
  model?: string;
  x: number;
  y: number;
}

interface PresetEdgeSpec {
  from: string;
  to: string;
  label?: string;
  animated?: boolean;
}

/**
 * Diagram presets (§3.1). Positions are relative (0–1, node centre) and
 * follow the energy path: sources left/top → inverter centre → loads
 * right, battery under the home load on the right, mirroring the
 * solar/generator stack on the left (Kiel's symmetry correction, Dec 5,
 * 2026: the battery lines up directly under the home load, same x, below
 * it). Demo values are the Dec 2026 Power Flow mockup values (midday,
 * 10.40 kW array at 75% SoC): solar 4.82 kW, inverter 3.58 kW, home
 * 1.24 kW, battery 84% charging at 1.2 kW, generator 0 W standby.
 */
const PRESETS: Record<
  PowerFlowPreset,
  { nodes: PresetNodeSpec[]; edges: PresetEdgeSpec[] }
> = {
  'solar-home': {
    nodes: [
      { id: 'solar', label: 'SOLAR ARRAY', sublabel: '4 STRINGS', kind: 'solar', value: 4820, unit: 'W', secondaryValue: 28.4, secondaryUnit: 'kWh today', state: 'active', x: 0.16, y: 0.22 },
      { id: 'generator', label: 'GENERATOR', sublabel: 'BACKUP', kind: 'generator', value: 0, unit: 'W', secondaryValue: 0, secondaryUnit: 'kWh today', state: 'standby', x: 0.16, y: 0.68 },
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', model: 'RX-12K', x: 0.5, y: 0.45 },
      { id: 'home', label: 'HOME LOAD', kind: 'load', value: 1240, unit: 'W', secondaryValue: 9.7, secondaryUnit: 'kWh today', state: 'active', x: 0.84, y: 0.22 },
      { id: 'battery', label: 'BATTERY BANK', sublabel: 'LFP48100', kind: 'battery', value: 1200, unit: 'W', secondaryValue: 84, secondaryUnit: '% SoC', state: 'active', x: 0.84, y: 0.68 },
    ],
    edges: [
      { from: 'solar', to: 'inverter', label: 'DC', animated: true },
      { from: 'generator', to: 'inverter', label: 'AC', animated: false },
      { from: 'inverter', to: 'home', label: 'AC', animated: true },
      { from: 'inverter', to: 'battery', label: 'DC', animated: true },
    ],
  },
  'solar-battery': {
    nodes: [
      { id: 'solar', label: 'SOLAR ARRAY', sublabel: '4 STRINGS', kind: 'solar', value: 4820, unit: 'W', secondaryValue: 28.4, secondaryUnit: 'kWh today', state: 'active', x: 0.16, y: 0.25 },
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', model: 'RX-12K', x: 0.5, y: 0.45 },
      { id: 'home', label: 'HOME LOAD', kind: 'load', value: 1240, unit: 'W', secondaryValue: 9.7, secondaryUnit: 'kWh today', state: 'active', x: 0.84, y: 0.25 },
      { id: 'battery', label: 'BATTERY BANK', sublabel: 'LFP48100', kind: 'battery', value: 1200, unit: 'W', secondaryValue: 84, secondaryUnit: '% SoC', state: 'active', x: 0.84, y: 0.68 },
    ],
    edges: [
      { from: 'solar', to: 'inverter', label: 'DC', animated: true },
      { from: 'inverter', to: 'home', label: 'AC', animated: true },
      { from: 'inverter', to: 'battery', label: 'DC', animated: true },
    ],
  },
  'grid-tied': {
    nodes: [
      { id: 'solar', label: 'SOLAR ARRAY', sublabel: '4 STRINGS', kind: 'solar', value: 4820, unit: 'W', secondaryValue: 28.4, secondaryUnit: 'kWh today', state: 'active', x: 0.16, y: 0.22 },
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', model: 'RX-12K', x: 0.5, y: 0.45 },
      { id: 'home', label: 'HOME LOAD', kind: 'load', value: 1240, unit: 'W', secondaryValue: 9.7, secondaryUnit: 'kWh today', state: 'active', x: 0.84, y: 0.22 },
      { id: 'battery', label: 'BATTERY BANK', sublabel: 'LFP48100', kind: 'battery', value: 1200, unit: 'W', secondaryValue: 84, secondaryUnit: '% SoC', state: 'active', x: 0.84, y: 0.68 },
      { id: 'grid', label: 'GRID', sublabel: 'GRID', kind: 'grid', value: 420, unit: 'W', secondaryValue: 3.1, secondaryUnit: 'kWh today', state: 'active', x: 0.16, y: 0.68 },
    ],
    edges: [
      { from: 'solar', to: 'inverter', label: 'DC', animated: true },
      { from: 'inverter', to: 'home', label: 'AC', animated: true },
      { from: 'inverter', to: 'battery', label: 'DC', animated: true },
      { from: 'inverter', to: 'grid', label: 'AC', animated: true },
    ],
  },
  // OpenSolarPi schematic (Dec 15, 2026, corrected same day per Kiel):
  // four solar strings and the generator on the LEFT, RX-12K inverter
  // in the MIDDLE, battery stack (10 × RX-LFP48100H, 51.2 kWh) on the
  // RIGHT, home load above the inverter. Stand-alone off-grid: no grid
  // node. Column centres are 0.37 apart (box width caps at 0.27 of the
  // widget) and left-column rows 0.20 apart, so boxes never overlap —
  // pinned by the arrangement test.
  'opensolarpi-schematic': {
    nodes: [
      { id: 'string-1', label: 'STRING 1', kind: 'solar', value: 1240, unit: 'W', state: 'active', x: 0.13, y: 0.08 },
      { id: 'string-2', label: 'STRING 2', kind: 'solar', value: 1210, unit: 'W', state: 'active', x: 0.13, y: 0.28 },
      { id: 'string-3', label: 'STRING 3', kind: 'solar', value: 1190, unit: 'W', state: 'active', x: 0.13, y: 0.48 },
      { id: 'string-4', label: 'STRING 4', kind: 'solar', value: 1180, unit: 'W', state: 'active', x: 0.13, y: 0.68 },
      { id: 'generator', label: 'GENERATOR', sublabel: 'BACKUP', kind: 'generator', value: 0, unit: 'W', secondaryValue: 0, secondaryUnit: 'kWh today', state: 'standby', x: 0.13, y: 0.88 },
      { id: 'home', label: 'HOME LOAD', kind: 'load', value: 1240, unit: 'W', secondaryValue: 9.7, secondaryUnit: 'kWh today', state: 'active', x: 0.5, y: 0.14 },
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', model: 'RX-12K', x: 0.5, y: 0.55 },
      { id: 'battery-stack', label: 'BATTERY STACK', sublabel: '10 × RX-LFP48100H · 51.2 kWh', kind: 'battery', value: 1200, unit: 'W', secondaryValue: 84, secondaryUnit: '% SoC', state: 'active', model: 'RX-LFP48100H', x: 0.87, y: 0.5 },
    ],
    edges: [
      { from: 'string-1', to: 'inverter', label: 'DC', animated: true },
      { from: 'string-2', to: 'inverter', label: 'DC', animated: true },
      { from: 'string-3', to: 'inverter', label: 'DC', animated: true },
      { from: 'string-4', to: 'inverter', label: 'DC', animated: true },
      { from: 'generator', to: 'inverter', label: 'AC', animated: false },
      { from: 'inverter', to: 'battery-stack', label: 'DC', animated: true },
      { from: 'inverter', to: 'home', label: 'AC', animated: true },
    ],
  },
};

export const POWER_FLOW_PRESETS: { value: PowerFlowPreset; label: string }[] = [
  { value: 'solar-home', label: 'Solar + Home (generator)' },
  { value: 'solar-battery', label: 'Solar + Battery (off-grid)' },
  { value: 'grid-tied', label: 'Grid-tied' },
  { value: 'opensolarpi-schematic', label: 'OpenSolarPi Schematic (off-grid)' },
];

/** Deep-cloned nodes for a preset (safe to edit after creation). */
export function powerFlowPresetNodes(preset: PowerFlowPreset): PowerFlowNode[] {
  return PRESETS[preset].nodes.map((n) => ({ ...n }));
}

/** Deep-cloned edges for a preset (safe to edit after creation). */
export function powerFlowPresetEdges(preset: PowerFlowPreset): PowerFlowEdge[] {
  return PRESETS[preset].edges.map((e) => ({ ...e }));
}

// ---------------------------------------------------------------------------
// Validation helpers (used by the schema tests and the renderer)
// ---------------------------------------------------------------------------

/** Every edge references an existing node id, and every node id is unique. */
export function powerFlowReferencesValid(
  nodes: PowerFlowNode[],
  edges: PowerFlowEdge[],
): { valid: boolean; issues: string[] } {
  const issues: string[] = [];
  const ids = new Set<string>();
  for (const n of nodes) {
    if (ids.has(n.id)) issues.push(`duplicate node id: ${n.id}`);
    ids.add(n.id);
    if (n.x < 0 || n.x > 1 || n.y < 0 || n.y > 1) {
      issues.push(`node ${n.id} position out of range (0–1): ${n.x}, ${n.y}`);
    }
  }
  for (const e of edges) {
    if (!ids.has(e.from)) issues.push(`edge references unknown node: ${e.from}`);
    if (!ids.has(e.to)) issues.push(`edge references unknown node: ${e.to}`);
    if (e.from === e.to) issues.push(`edge loops back to the same node: ${e.from}`);
  }
  return { valid: issues.length === 0, issues };
}

/**
 * Flow power for an edge, derived from the source node's value. Edges
 * carry no power of their own — the flow is the source node's output.
 */
export function edgeFlowWatts(edge: PowerFlowEdge, nodes: PowerFlowNode[]): number {
  const from = nodes.find((n) => n.id === edge.from);
  return from?.value ?? 0;
}

// ---------------------------------------------------------------------------
// Diagram layout (shared by the canvas renderer and the HTML export)
// ---------------------------------------------------------------------------

export interface PowerFlowLayoutNode {
  node: PowerFlowNode;
  cx: number;
  cy: number;
  x0: number;
  y0: number;
  boxW: number;
  boxH: number;
}

export interface PowerFlowLayoutEdge {
  edge: PowerFlowEdge;
  d: string;
  mx: number;
  my: number;
  /** Label anchor: first candidate position that clears every node box. */
  labelX: number;
  labelY: number;
  labelAnchor: 'start' | 'end';
  watts: number;
  idle: boolean;
  width: number;
  duration: number | null;
}

/** A placed node box, for label collision checks. */
interface LabelBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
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
  boxes: LabelBox[],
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
 * Place nodes and route edges for a widget of `width` × `height` px.
 * Node boxes scale with the widget (27% of width, 140–230 px); their
 * height follows the type sizes, plus per-node extras (the inverter
 * pictogram + spec lines, the solar string bars), so each box fits its
 * own content. Node centres are clamped so boxes stay inside. Edges
 * are orthogonal L-shaped routes between the facing sides of the two
 * boxes. The same layout feeds the canvas renderer and the standalone
 * HTML export, so they agree.
 */
export interface PowerFlowLayoutOptions {
  /** Extra px on every flow edge (the widget's `flowWidthExtra`). */
  flowWidthExtra?: number;
  /** Visible per-string bar counts per solar node id. */
  stringBars?: Record<string, number>;
}

export function layoutPowerFlow(
  width: number,
  height: number,
  nodes: PowerFlowNode[],
  edges: PowerFlowEdge[],
  valueSize: number,
  sublabelSize: number,
  options?: PowerFlowLayoutOptions,
): { nodes: PowerFlowLayoutNode[]; edges: PowerFlowLayoutEdge[] } {
  const boxW = Math.max(140, Math.min(230, Math.round(width * 0.27)));

  const placed: PowerFlowLayoutNode[] = nodes.map((node) => {
    const boxH = powerFlowNodeBoxHeight(
      node,
      valueSize,
      sublabelSize,
      options?.stringBars?.[node.id] ?? 0,
    );
    const cx = Math.max(boxW / 2 + 2, Math.min(width - boxW / 2 - 2, node.x * width));
    const cy = Math.max(boxH / 2 + 2, Math.min(height - boxH / 2 - 2, node.y * height));
    return { node, cx, cy, x0: cx - boxW / 2, y0: cy - boxH / 2, boxW, boxH };
  });
  const byId = new Map(placed.map((p) => [p.node.id, p]));

  const laidEdges: PowerFlowLayoutEdge[] = [];
  for (const edge of edges) {
    const a = byId.get(edge.from);
    const b = byId.get(edge.to);
    if (!a || !b) continue;
    const dx = b.cx - a.cx;
    const dy = b.cy - a.cy;
    const horizontalFirst = Math.abs(dx) >= Math.abs(dy);
    // Facing sides, same rule as before: the dominant axis picks the
    // faces, so a taller node (inverter, solar with string bars) still
    // connects exactly at its edge. The route itself is the shared
    // routeFlowLine — one difference from the old code: anchors that
    // line up now draw a straight line instead of a zero-length bend
    // (renders identically, shorter path).
    const fromFace: FlowLineFace = horizontalFirst
      ? dx >= 0
        ? 'right'
        : 'left'
      : dy >= 0
        ? 'bottom'
        : 'top';
    const toFace: FlowLineFace = horizontalFirst
      ? dx >= 0
        ? 'left'
        : 'right'
      : dy >= 0
        ? 'top'
        : 'bottom';
    const routed = routeFlowLine(
      { x0: a.x0, y0: a.y0, x1: a.x0 + a.boxW, y1: a.y0 + a.boxH },
      { x0: b.x0, y0: b.y0, x1: b.x0 + b.boxW, y1: b.y0 + b.boxH },
      fromFace,
      toFace,
    );
    const mx = (routed.start.x + routed.end.x) / 2;
    const my = (routed.start.y + routed.end.y) / 2;
    // Label placement: try spots around the legs (above horizontal legs,
    // beside vertical legs) and take the first that clears every node box.
    // A label wider than its leg spills over the source box when centred
    // or start-anchored, so candidates also try end-anchored and the other
    // legs (the "DC BUS" / "AC" collisions in the first screenshot rounds).
    const label = placeEdgeLabel(
      routed.legs,
      edge.label ?? '',
      sublabelSize,
      placed.map((p) => ({ x0: p.x0, y0: p.y0, x1: p.x0 + p.boxW, y1: p.y0 + p.boxH })),
    );
    const watts = edgeFlowWatts(edge, nodes);
    laidEdges.push({
      edge,
      d: routed.d,
      mx,
      my,
      labelX: label.x,
      labelY: label.y,
      labelAnchor: label.anchor,
      watts,
      idle: isFlowIdle(watts),
      width: flowEdgeWidth(watts, options?.flowWidthExtra ?? 0),
      duration: flowEdgeDuration(watts),
    });
  }
  return { nodes: placed, edges: laidEdges };
}

// ---------------------------------------------------------------------------
// Hero readout (§3.3)
// ---------------------------------------------------------------------------

/** Default value size (px) for a hero readout at 1024×600 (§3.3: 56–72 px). */
export const HERO_READOUT_DEFAULT_SIZE = 64;

// ---------------------------------------------------------------------------
// Status strip (§3.4)
// ---------------------------------------------------------------------------

/** The strip never shows more than 4 items (§3.4, §5.3). */
export const STATUS_STRIP_MAX_ITEMS = 4;

/**
 * Apply an inverter model change to a document's widgets: set the
 * inverter node's model/sublabel and resize the connected solar
 * string set to the model's MPPT count (RX-12K 4, Sunon 12 / EG4
 * 12000XP 2). Excess strings (highest-numbered first) and their flow
 * lines are removed; missing strings are cloned from an existing
 * string widget into the next free slot below the existing strings
 * (scanning down until a non-overlapping rect is found), each with
 * its own flow line to the inverter. Every element stays an
 * individual movable widget. Unknown model / no connected strings:
 * only the model fields change.
 */
export function applyInverterModel(
  widgets: LcarsWidget[],
  inverterId: string,
  model: string,
): LcarsWidget[] {
  const inverter = widgets.find((w) => w.id === inverterId);
  if (!inverter) return widgets;
  const spec = inverterSpecForModel(model);
  let next = widgets.map((w) =>
    w.id === inverterId
      ? { ...w, powerNodeModel: model, sublabel: model }
      : w,
  );
  if (!spec) return next;
  const stringLines = next.filter(
    (w) => w.type === 'flow-line' && w.flowLineTo === inverterId,
  );
  const strings = stringLines
    .map((l) => next.find((w) => w.id === l.flowLineFrom))
    .filter(
      (w): w is LcarsWidget =>
        w != null && w.type === 'power-node' && w.powerNodeKind === 'solar',
    )
    .sort((a, b) => a.row - b.row || a.col - b.col);
  if (strings.length === 0) return next;
  if (strings.length > spec.mppts) {
    const drop = new Set(strings.slice(spec.mppts).map((w) => w.id));
    next = next.filter(
      (w) =>
        !drop.has(w.id) &&
        !(w.type === 'flow-line' && w.flowLineFrom != null && drop.has(w.flowLineFrom)),
    );
    return next;
  }
  const template = strings[strings.length - 1];
  const lineTemplate = stringLines.find((l) => l.flowLineFrom === template.id);
  const step =
    strings.length > 1 ? Math.max(1, strings[1].row - strings[0].row) : template.rowSpan;
  const overlaps = (col: number, row: number) =>
    next.some(
      (w) =>
        w.type !== 'flow-line' &&
        col < w.col + w.colSpan &&
        col + template.colSpan > w.col &&
        row < w.row + w.rowSpan &&
        row + template.rowSpan > w.row,
    );
  for (let n = strings.length + 1; n <= spec.mppts; n += 1) {
    let row = strings[0].row + step * (n - 1);
    while (overlaps(template.col, row)) row += 1;
    let id = `sch-string-${n}`;
    let suffix = 2;
    while (next.some((w) => w.id === id)) {
      id = `sch-string-${n}-${suffix}`;
      suffix += 1;
    }
    const widget: LcarsWidget = {
      ...template,
      id,
      row,
      label: `STRING ${n}`,
    };
    next = [...next, widget];
    if (lineTemplate) {
      let lineId = `sch-line-string-${n}`;
      suffix = 2;
      while (next.some((w) => w.id === lineId)) {
        lineId = `sch-line-string-${n}-${suffix}`;
        suffix += 1;
      }
      next = [
        ...next,
        {
          ...lineTemplate,
          id: lineId,
          row,
          flowLineFrom: id,
          flowLineTo: inverterId,
        },
      ];
    }
  }
  return next;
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
