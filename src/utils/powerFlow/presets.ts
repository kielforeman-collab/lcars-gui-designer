import type {
  FlowLineFace,
  PowerFlowEdge,
  PowerFlowNode,
  PowerFlowNodeKind,
  PowerFlowNodeState,
  PowerFlowPreset,
} from '../../types/lcars';
import { placeEdgeLabel, routeFlowLine } from './flowLine';
import {
  flowEdgeDuration,
  flowEdgeWidth,
  isFlowIdle,
  powerFlowNodeBoxHeight,
} from './metrics';

/**
 * Power-flow diagram presets, reference validation, and layout engine.
 */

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
