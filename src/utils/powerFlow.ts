import type {
  LcarsColorToken,
  PowerFlowEdge,
  PowerFlowNode,
  PowerFlowNodeKind,
  PowerFlowNodeState,
  PowerFlowPreset,
} from '../types/lcars';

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
// Flow math
// ---------------------------------------------------------------------------

/**
 * Edge pipe thickness in px for a flow of `watts`. Sub-linear (square
 * root) and capped: 2 px at rest, 8 px at or above the reference power.
 * Idle flows stay at the 2 px floor.
 */
export function flowEdgeWidth(watts: number): number {
  const w = Math.max(0, watts);
  return 2 + 6 * Math.min(1, Math.sqrt(w / POWER_FLOW_REFERENCE_WATTS));
}

/**
 * Dash-animation cycle in seconds for a flow of `watts`. Faster flow =
 * shorter cycle (1.2 s at reference power), slower flow = longer cycle
 * (up to 3 s). Idle flows do not animate at all.
 */
export function flowEdgeDuration(watts: number): number | null {
  if (watts < POWER_FLOW_IDLE_WATTS) return null;
  const t = Math.min(1, Math.sqrt(watts / POWER_FLOW_REFERENCE_WATTS));
  return 3 - 1.8 * t;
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
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', x: 0.5, y: 0.45 },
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
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', x: 0.5, y: 0.45 },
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
      { id: 'inverter', label: 'INVERTER', sublabel: 'RX-12K', kind: 'inverter', value: 3580, unit: 'W', secondaryValue: 21.6, secondaryUnit: 'kWh today', state: 'active', x: 0.5, y: 0.45 },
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
};

export const POWER_FLOW_PRESETS: { value: PowerFlowPreset; label: string }[] = [
  { value: 'solar-home', label: 'Solar + Home (generator)' },
  { value: 'solar-battery', label: 'Solar + Battery (off-grid)' },
  { value: 'grid-tied', label: 'Grid-tied' },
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
 * height follows the type sizes. Node centres are clamped so boxes stay
 * inside. Edges are orthogonal L-shaped routes between the facing sides
 * of the two boxes. The same layout feeds the canvas renderer and the
 * standalone HTML export, so they agree.
 */
export function layoutPowerFlow(
  width: number,
  height: number,
  nodes: PowerFlowNode[],
  edges: PowerFlowEdge[],
  valueSize: number,
  sublabelSize: number,
): { nodes: PowerFlowLayoutNode[]; edges: PowerFlowLayoutEdge[] } {
  const boxW = Math.max(140, Math.min(230, Math.round(width * 0.27)));
  const boxH = Math.round(24 + valueSize * 1.15 + sublabelSize * 2.8 + 16);

  const placed: PowerFlowLayoutNode[] = nodes.map((node) => {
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
    let sx: number, sy: number, tx: number, ty: number;
    if (Math.abs(dx) >= Math.abs(dy)) {
      sx = a.cx + (dx >= 0 ? boxW / 2 : -boxW / 2);
      sy = a.cy;
      tx = b.cx - (dx >= 0 ? boxW / 2 : -boxW / 2);
      ty = b.cy;
    } else {
      sx = a.cx;
      sy = a.cy + (dy >= 0 ? boxH / 2 : -boxH / 2);
      tx = b.cx;
      ty = b.cy - (dy >= 0 ? boxH / 2 : -boxH / 2);
    }
    const mx = (sx + tx) / 2;
    const my = (sy + ty) / 2;
    const horizontalFirst = Math.abs(dx) >= Math.abs(dy);
    const d = horizontalFirst
      ? `M ${sx} ${sy} L ${mx} ${sy} L ${mx} ${ty} L ${tx} ${ty}`
      : `M ${sx} ${sy} L ${sx} ${my} L ${tx} ${my} L ${tx} ${ty}`;
    // Label placement: try spots around the legs (above horizontal legs,
    // beside vertical legs) and take the first that clears every node box.
    // A label wider than its leg spills over the source box when centred
    // or start-anchored, so candidates also try end-anchored and the other
    // legs (the "DC BUS" / "AC" collisions in the first screenshot rounds).
    const legs = horizontalFirst
      ? [
          { x1: sx, y1: sy, x2: mx, y2: sy },
          { x1: mx, y1: sy, x2: mx, y2: ty },
          { x1: mx, y1: ty, x2: tx, y2: ty },
        ]
      : [
          { x1: sx, y1: sy, x2: sx, y2: my },
          { x1: sx, y1: my, x2: tx, y2: my },
          { x1: tx, y1: my, x2: tx, y2: ty },
        ];
    const label = placeEdgeLabel(
      legs,
      edge.label ?? '',
      sublabelSize,
      placed.map((p) => ({ x0: p.x0, y0: p.y0, x1: p.x0 + p.boxW, y1: p.y0 + p.boxH })),
    );
    const watts = edgeFlowWatts(edge, nodes);
    laidEdges.push({
      edge,
      d,
      mx,
      my,
      labelX: label.x,
      labelY: label.y,
      labelAnchor: label.anchor,
      watts,
      idle: isFlowIdle(watts),
      width: flowEdgeWidth(watts),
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
