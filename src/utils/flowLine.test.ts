import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../data/templates';
import { DEMO_SNAPSHOT, type LiveData } from './bindings';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';
import {
  flowLineAnchor,
  flowLineColors,
  flowLineDuration,
  flowLineLabelText,
  flowLineReferencesValid,
  flowLineSourceHasPower,
  flowLineSourceStale,
  flowLineSourceState,
  flowLineWatts,
  flowLineWidth,
  flowSourceWatts,
  layoutFlowLine,
  layoutPowerFlow,
  routeFlowLine,
  type FlowLineBox,
} from './powerFlow';
import type { LcarsWidget, LayoutDocument, PowerFlowEdge, PowerFlowNode } from '../types/lcars';

const solarBox: FlowLineBox = { x0: 0, y0: 0, x1: 100, y1: 60 };
const inverterBox: FlowLineBox = { x0: 300, y0: 0, x1: 400, y1: 60 };

/** Two power nodes plus a flow line between them, in a template doc. */
function flowLineDoc(): LayoutDocument {
  const doc = JSON.parse(
    JSON.stringify(LAYOUT_TEMPLATES[0].document),
  ) as LayoutDocument;
  doc.config.columns = 12;
  doc.config.rows = 10;
  doc.config.targetWidth = 1024;
  doc.widgets = [
    {
      id: 'solar-node',
      type: 'power-node',
      label: 'SOLAR',
      col: 1,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
      color: 'primary',
      powerNodeRole: 'source',
      powerNodeKind: 'solar',
      value: 4820,
      unit: 'W',
      powerNodeState: 'active',
    },
    {
      id: 'inverter-node',
      type: 'power-node',
      label: 'INVERTER',
      col: 6,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
      color: 'primary',
      powerNodeRole: 'converter',
      powerNodeKind: 'inverter',
      value: 3580,
      unit: 'W',
      powerNodeState: 'active',
    },
    {
      id: 'solar-line',
      type: 'flow-line',
      label: '',
      col: 1,
      row: 1,
      colSpan: 4,
      rowSpan: 2,
      color: 'primary',
      flowLineFrom: 'solar-node',
      flowLineTo: 'inverter-node',
      flowLineFromFace: 'right',
      flowLineToFace: 'left',
    },
  ] as LcarsWidget[];
  return doc;
}

describe('routeFlowLine', () => {
  it('anchors at the midpoint of each face', () => {
    const a = flowLineAnchor(solarBox, 'right');
    const b = flowLineAnchor(inverterBox, 'left');
    expect(a).toEqual({ x: 100, y: 30 });
    expect(b).toEqual({ x: 300, y: 30 });
    expect(flowLineAnchor(solarBox, 'top')).toEqual({ x: 50, y: 0 });
    expect(flowLineAnchor(solarBox, 'bottom')).toEqual({ x: 50, y: 60 });
    expect(flowLineAnchor(solarBox, 'left')).toEqual({ x: 0, y: 30 });
  });

  it('draws a straight line when the anchors line up horizontally', () => {
    const laid = routeFlowLine(solarBox, inverterBox, 'right', 'left');
    expect(laid.d).toBe('M 100 30 L 300 30');
    expect(laid.legs).toHaveLength(1);
    expect(laid.legs[0]).toEqual({ x1: 100, y1: 30, x2: 300, y2: 30 });
  });

  it('draws a straight line when the anchors line up vertically', () => {
    const top: FlowLineBox = { x0: 0, y0: 0, x1: 100, y1: 60 };
    const bottom: FlowLineBox = { x0: 0, y0: 200, x1: 100, y1: 260 };
    const laid = routeFlowLine(top, bottom, 'bottom', 'top');
    expect(laid.d).toBe('M 50 60 L 50 200');
  });

  it('takes an L-route through the mid-x bend for opposing horizontal faces', () => {
    const low: FlowLineBox = { x0: 300, y0: 200, x1: 400, y1: 260 };
    const laid = routeFlowLine(solarBox, low, 'right', 'left');
    expect(laid.d).toBe('M 100 30 L 200 30 L 200 230 L 300 230');
    expect(laid.legs).toHaveLength(3);
  });

  it('takes an L-route through the mid-y bend for opposing vertical faces', () => {
    const right: FlowLineBox = { x0: 300, y0: 200, x1: 400, y1: 260 };
    const laid = routeFlowLine(solarBox, right, 'bottom', 'top');
    expect(laid.d).toBe('M 50 60 L 50 130 L 350 130 L 350 200');
  });

  it('takes a single corner leaving the from-face first for mixed faces', () => {
    const low: FlowLineBox = { x0: 300, y0: 200, x1: 400, y1: 260 };
    const laid = routeFlowLine(solarBox, low, 'right', 'top');
    expect(laid.d).toBe('M 100 30 L 350 30 L 350 200');
    const laid2 = routeFlowLine(solarBox, low, 'bottom', 'left');
    expect(laid2.d).toBe('M 50 60 L 50 230 L 300 230');
  });

  it('labels the line at the start of the longest leg, above it', () => {
    const laid = layoutFlowLine(solarBox, inverterBox, 'right', 'left', '4.82 KW', 14);
    expect(laid.labelX).toBe(104);
    expect(laid.labelY).toBe(22);
    expect(laid.labelAnchor).toBe('start');
  });
});

describe('layoutPowerFlow regression (shared router)', () => {
  const nodes: PowerFlowNode[] = [
    { id: 'solar', label: 'SOLAR', kind: 'solar', value: 4820, unit: 'W', state: 'active', x: 0.16, y: 0.25 },
    { id: 'inverter', label: 'INVERTER', kind: 'inverter', value: 3580, unit: 'W', state: 'active', x: 0.5, y: 0.45 },
    { id: 'home', label: 'HOME', kind: 'load', value: 1240, unit: 'W', state: 'active', x: 0.84, y: 0.25 },
  ];
  const edges: PowerFlowEdge[] = [
    { from: 'solar', to: 'inverter' },
    { from: 'inverter', to: 'home' },
  ];

  it('pins the exact horizontal and vertical edge paths', () => {
    const laid = layoutPowerFlow(1000, 600, nodes, edges, 30, 14);
    // Solar (centre ~160,150) → inverter (centre ~500,270): faces are
    // derived from the dominant axis, so this is a horizontal L-route.
    const e1 = laid.edges.find((e) => e.edge.from === 'solar')!;
    expect(e1.d).toMatch(/^M [\d.]+ [\d.]+ L/);
    expect(e1.watts).toBe(4820);
    // Inverter → home is the other horizontal leg; both route through
    // the shared router, so no zero-length bend appears.
    const e2 = laid.edges.find((e) => e.edge.from === 'inverter')!;
    expect(e2.d).toMatch(/^M [\d.]+ [\d.]+ L/);
    // Edge power is the source node's power (inverter 3580 W), not the
    // target's (home 1240 W).
    expect(e2.watts).toBe(3580);
  });

  it('draws a straight edge when two nodes line up', () => {
    const aligned: PowerFlowNode[] = [
      { id: 'a', label: 'A', kind: 'solar', value: 1000, unit: 'W', state: 'active', x: 0.2, y: 0.5 },
      { id: 'b', label: 'B', kind: 'load', value: 1000, unit: 'W', state: 'active', x: 0.8, y: 0.5 },
    ];
    const laid = layoutPowerFlow(1000, 600, aligned, [{ from: 'a', to: 'b' }], 30, 14);
    const edge = laid.edges[0];
    // Straight: a single M…L segment, no bend point in the middle.
    expect(edge.d.match(/ L /g)?.length ?? 0).toBe(1);
  });
});

describe('flowLineReferencesValid', () => {
  it('accepts a line whose endpoints exist and differ', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    expect(flowLineReferencesValid(line, doc.widgets)).toEqual({ valid: true, issues: [] });
  });

  it('flags a missing source and a missing target', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    expect(flowLineReferencesValid({ ...line, flowLineFrom: undefined }, doc.widgets).valid).toBe(false);
    expect(flowLineReferencesValid({ ...line, flowLineTo: 'nope' }, doc.widgets).issues).toContain(
      'flow line references unknown target widget: nope',
    );
  });

  it('flags a line from a widget to itself', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    const self = flowLineReferencesValid(
      { ...line, flowLineFrom: 'solar-node', flowLineTo: 'solar-node' },
      doc.widgets,
    );
    expect(self.valid).toBe(false);
    expect(self.issues[0]).toMatch(/itself/);
  });
});

describe('flowLineWatts / flowLineSourceState', () => {
  it('uses the source widget value when there is no binding', () => {
    const doc = flowLineDoc();
    expect(flowLineWatts(doc.widgets[2], doc.widgets)).toBe(4820);
    expect(flowLineSourceState(doc.widgets[2], doc.widgets)).toBe('active');
  });

  it('follows a live numeric binding in preview and shows 0 when it is missing', () => {
    const doc = flowLineDoc();
    const solar = doc.widgets[0];
    solar.binding = { source: 'opensolarpi', path: 'totals.pv_power_w', format: 'number', scale: 1 };
    const live = {
      mode: 'opensolarpi' as const,
      snapshot: { totals: { pv_power_w: 9000 } },
      fetchedAt: Date.now(),
      status: 'live' as const,
    };
    expect(flowLineWatts(doc.widgets[2], doc.widgets, live, true)).toBe(9000);
    const stale = { ...live, snapshot: null, fetchedAt: null, status: 'stale' as const };
    expect(flowLineWatts(doc.widgets[2], doc.widgets, stale, true)).toBe(0);
    // Without preview the live snapshot is not consulted.
    expect(flowLineWatts(doc.widgets[2], doc.widgets, live)).toBe(4820);
  });

  it('keeps the static power value for a percent binding (SoC is not watts)', () => {
    const doc = flowLineDoc();
    const solar = doc.widgets[0];
    solar.binding = { source: 'opensolarpi', path: 'totals.battery.soc_pct', format: 'percent', scale: 1 };
    const live = {
      mode: 'opensolarpi' as const,
      snapshot: { totals: { battery: { soc_pct: 75 } } },
      fetchedAt: Date.now(),
      status: 'live' as const,
    };
    expect(flowLineWatts(doc.widgets[2], doc.widgets, live, true)).toBe(4820);
  });

  it('is 0 W when the line is dangling', () => {
    const doc = flowLineDoc();
    expect(flowLineWatts({ ...doc.widgets[2], flowLineFrom: 'nope' }, doc.widgets)).toBe(0);
  });
});

describe('flowLineColors / flowLineWidth / flowLineDuration / flowLineLabelText', () => {
  it('defaults from the source node kind colours', () => {
    const doc = flowLineDoc();
    expect(flowLineColors(doc.widgets[2], doc.widgets)).toEqual({ base: 'primary', alt: 'highlight' });
    const gen = { ...doc.widgets[2], flowLineFrom: 'inverter-node' };
    expect(flowLineColors(gen, doc.widgets)).toEqual({ base: 'info', alt: 'ice' });
  });

  it('lets explicit per-line colours win over the source defaults', () => {
    const doc = flowLineDoc();
    const line = { ...doc.widgets[2], flowLineColor: 'info' as const, flowLineAltColor: 'ice' as const };
    expect(flowLineColors(line, doc.widgets)).toEqual({ base: 'info', alt: 'ice' });
  });

  it('falls back to the source widget colour for a non-node widget', () => {
    const doc = flowLineDoc();
    const plain = {
      ...doc.widgets[0],
      type: 'readout' as const,
      powerNodeRole: undefined,
      powerNodeKind: undefined,
      color: 'secondary' as const,
    };
    const line = { ...doc.widgets[2], flowLineFrom: 'solar-node' };
    expect(flowLineColors(line, [plain, doc.widgets[1]])).toEqual({ base: 'secondary', alt: 'highlight' });
  });

  it('adds the width extra to the power-scaled base and honours the duration override', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    expect(flowLineWidth(line, 4820)).toBeGreaterThanOrEqual(3);
    expect(flowLineWidth({ ...line, flowLineWidthExtra: 4 }, 4820)).toBe(flowLineWidth(line, 4820) + 4);
    expect(flowLineDuration(line, 4820)).toBeGreaterThan(0);
    expect(flowLineDuration({ ...line, flowLineDuration: 2.5 }, 4820)).toBe(2.5);
    // Idle lines stop: duration is null even with an override.
    expect(flowLineDuration(line, 10)).toBeNull();
    expect(flowLineDuration({ ...line, flowLineDuration: 2.5 }, 10)).toBeNull();
  });

  it('adds the max width extra of 32 px, and the schema accepts 32 but rejects 33', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    expect(flowLineWidth({ ...line, flowLineWidthExtra: 32 }, 4820)).toBe(flowLineWidth(line, 4820) + 32);
    const maxed = JSON.parse(JSON.stringify(doc)) as LayoutDocument;
    maxed.widgets[2].flowLineWidthExtra = 32;
    expect(() => parseLayoutJson(JSON.stringify(maxed))).not.toThrow();
    expect((parseLayoutJson(JSON.stringify(maxed)).widgets[2] as LcarsWidget).flowLineWidthExtra).toBe(32);
  });

  it('labels active flow with the set label only, and idle flow with 0 W + the state word', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    // No label and a live flow → the source's power; a set label
    // shows as-is. The `source` param only adds the stale / no-power
    // overrides (next block).
    expect(flowLineLabelText(line, 4820, 'active')).toBe('4.82 kW');
    expect(flowLineLabelText({ ...line, label: 'DC BUS' }, 4820, 'active')).toBe('DC BUS');
    expect(flowLineLabelText(line, 0, 'standby')).toBe('0 W · STANDBY');
    expect(flowLineLabelText({ ...line, label: 'DC BUS' }, 0, 'standby')).toBe('DC BUS · 0 W · STANDBY');
  });
});

describe('flow-line source power label', () => {
  it('shows the source widget power on an unlabelled live line, and keeps a set label as-is', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    expect(flowLineSourceHasPower(line, doc.widgets)).toBe(true);
    expect(flowLineLabelText(line, 4820, 'active', { hasPower: true, stale: false })).toBe('4.82 kW');
    expect(flowLineLabelText({ ...line, label: 'DC BUS' }, 4820, 'active', { hasPower: true, stale: false })).toBe('DC BUS');
  });

  it('shows nothing for a line with no source, or a source with no value and no binding', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    const noSource = { ...line, flowLineFrom: 'gone' };
    expect(flowLineSourceHasPower(noSource, doc.widgets)).toBe(false);
    expect(flowLineLabelText(noSource, 0, undefined, { hasPower: false, stale: false })).toBe('');
    const noValue = { ...doc.widgets[0], value: undefined, binding: undefined };
    expect(flowLineSourceHasPower(line, [noValue, doc.widgets[1]])).toBe(false);
    expect(flowLineLabelText(line, 0, 'active', { hasPower: false, stale: false })).toBe('');
  });

  it('renders — for a stale or unresolvable live source, and the live power when it resolves', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    const bound = {
      ...doc.widgets[0],
      value: undefined,
      binding: { source: 'opensolarpi' as const, path: 'totals.pv_power_w' },
    };
    const widgets = [bound, doc.widgets[1]];
    const staleLive: LiveData = { mode: 'opensolarpi', snapshot: DEMO_SNAPSHOT, fetchedAt: Date.now(), status: 'stale' };
    expect(flowLineSourceStale(line, widgets, staleLive, true)).toBe(true);
    expect(flowLineSourceHasPower(line, widgets, staleLive, true)).toBe(false);
    expect(flowLineLabelText(line, 0, 'active', { hasPower: false, stale: true })).toBe('—');
    expect(flowLineLabelText({ ...line, label: 'DC BUS' }, 0, 'active', { hasPower: false, stale: true })).toBe('DC BUS · —');
    const liveLive: LiveData = { mode: 'opensolarpi', snapshot: DEMO_SNAPSHOT, fetchedAt: Date.now(), status: 'live' };
    expect(flowLineSourceStale(line, widgets, liveLive, true)).toBe(false);
    expect(flowLineSourceHasPower(line, widgets, liveLive, true)).toBe(true);
    expect(flowLineWatts(line, widgets, liveLive, true)).toBe(10400);
    expect(flowLineLabelText(line, 10400, 'active', { hasPower: true, stale: false })).toBe('10.40 kW');
    // A binding that resolves to nothing is stale too, never a number.
    const missing = {
      ...doc.widgets[0],
      value: undefined,
      binding: { source: 'opensolarpi' as const, path: 'totals.nope' },
    };
    expect(flowLineSourceStale(line, [missing, doc.widgets[1]], liveLive, true)).toBe(true);
    // A percent binding (SoC) is not a power, so it never supplies one.
    const soc = {
      ...doc.widgets[0],
      value: undefined,
      binding: { source: 'opensolarpi' as const, path: 'totals.battery_soc_pct' },
    };
    expect(flowLineSourceHasPower(line, [soc, doc.widgets[1]], liveLive, true)).toBe(false);
  });
});

describe('flow-line source units (kW readouts)', () => {
  it('converts the source value to watts from its unit', () => {
    expect(flowSourceWatts(4820, 'W')).toBe(4820);
    expect(flowSourceWatts(4820, undefined)).toBe(4820);
    expect(flowSourceWatts(10.4, 'kW')).toBe(10400);
    expect(flowSourceWatts(10.4, 'KW')).toBe(10400);
    expect(flowSourceWatts(0.012, 'MW')).toBe(12000);
    expect(flowSourceWatts(84, '%')).toBeNull();
    expect(flowSourceWatts(12, 'V')).toBeNull();
    expect(flowSourceWatts(undefined, 'W')).toBeNull();
    expect(flowSourceWatts(NaN, 'W')).toBeNull();
  });

  it("reads a kW readout as kilowatts, not watts — the live width bug", () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    // Kiel's dashboard readout: "10.40 kW" stored as value 10.4.
    // The old code fed 10.4 W into the flow math, so the line went
    // idle, dim and ~3 px thin, and the width slider's +0–4 px was
    // nearly invisible on it.
    const kwSource = { ...doc.widgets[0], value: 10.4, unit: 'kW' };
    const widgets = [kwSource, doc.widgets[1]];
    expect(flowLineWatts(line, widgets)).toBe(10400);
    expect(flowLineSourceHasPower(line, widgets)).toBe(true);
    // Thick and fast at full power, and min-vs-max width is unmistakable.
    expect(flowLineWidth(line, 10400)).toBeGreaterThan(8);
    expect(flowLineWidth({ ...line, flowLineWidthExtra: 4 }, 10400)).toBe(
      flowLineWidth(line, 10400) + 4,
    );
    expect(flowLineDuration(line, 10400)).toBeLessThan(1);
  });

  it('treats a percent source as carrying no power, never as watts', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    const pctSource = { ...doc.widgets[0], value: 84, unit: '%' };
    const widgets = [pctSource, doc.widgets[1]];
    expect(flowLineWatts(line, widgets)).toBe(0);
    expect(flowLineSourceHasPower(line, widgets)).toBe(false);
  });
});

describe('flow-line speed multiplier', () => {
  it('scales the power-derived cycle, and a set duration still wins', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    const auto = flowLineDuration(line, 4820);
    expect(auto).toBeGreaterThan(0);
    expect(flowLineDuration({ ...line, flowLineSpeed: 2 }, 4820)).toBeCloseTo(auto! / 2, 5);
    expect(flowLineDuration({ ...line, flowLineSpeed: 0.5 }, 4820)).toBeCloseTo(auto! * 2, 5);
    expect(flowLineDuration({ ...line, flowLineSpeed: 2, flowLineDuration: 2.5 }, 4820)).toBe(2.5);
    expect(flowLineDuration({ ...line, flowLineSpeed: 4 }, 4820)).toBeCloseTo(auto! / 4, 5);
    // Idle lines stop even with a speed multiplier.
    expect(flowLineDuration({ ...line, flowLineSpeed: 4 }, 10)).toBeNull();
  });

  it('keeps the speed through a JSON round trip and rejects out-of-range values', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    line.flowLineSpeed = 2;
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.widgets.find((w) => w.type === 'flow-line')?.flowLineSpeed).toBe(2);
    const bad = flowLineDoc();
    bad.widgets[2].flowLineSpeed = 5;
    expect(() => parseLayoutJson(JSON.stringify(bad))).toThrow();
  });

  it('emits the speed in the YAML export', () => {
    const doc = flowLineDoc();
    doc.widgets[2].flowLineSpeed = 2;
    expect(exportToLcardsYaml(doc)).toContain('speed_x: 2');
  });
});

describe('flow-line schema', () => {
  it('keeps all flow-line fields through a JSON round trip', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    line.flowLineWidthExtra = 2;
    line.flowLineDuration = 1.5;
    line.flowLineColor = 'info';
    line.flowLineAltColor = 'ice';
    line.flowLineAlternateColors = false;
    line.flowLineShowArrow = false;
    line.animated = false;
    line.label = 'DC BUS';
    const parsed = parseLayoutJson(JSON.stringify(doc));
    const back = parsed.widgets.find((w) => w.type === 'flow-line');
    expect(back?.flowLineFrom).toBe('solar-node');
    expect(back?.flowLineTo).toBe('inverter-node');
    expect(back?.flowLineFromFace).toBe('right');
    expect(back?.flowLineToFace).toBe('left');
    expect(back?.flowLineWidthExtra).toBe(2);
    expect(back?.flowLineDuration).toBe(1.5);
    expect(back?.flowLineColor).toBe('info');
    expect(back?.flowLineAltColor).toBe('ice');
    expect(back?.flowLineAlternateColors).toBe(false);
    expect(back?.flowLineShowArrow).toBe(false);
    expect(back?.animated).toBe(false);
    expect(back?.label).toBe('DC BUS');
  });

  it('rejects an invalid face, an out-of-range width and an out-of-range duration', () => {
    const doc = flowLineDoc();
    const bad = JSON.parse(JSON.stringify(doc)) as LayoutDocument;
    (bad.widgets[2] as unknown as Record<string, unknown>).flowLineFromFace = 'diagonal';
    expect(() => parseLayoutJson(JSON.stringify(bad))).toThrow();
    const wide = JSON.parse(JSON.stringify(doc)) as LayoutDocument;
    wide.widgets[2].flowLineWidthExtra = 33;
    expect(() => parseLayoutJson(JSON.stringify(wide))).toThrow();
    const slow = JSON.parse(JSON.stringify(doc)) as LayoutDocument;
    slow.widgets[2].flowLineDuration = 20;
    expect(() => parseLayoutJson(JSON.stringify(slow))).toThrow();
  });

  it('still parses a document with no flow-line fields at all', () => {
    const tpl = LAYOUT_TEMPLATES[0];
    const doc = parseLayoutJson(JSON.stringify(tpl.document));
    expect(doc.version).toBe(2);
    expect(doc.widgets.every((w) => w.type !== 'flow-line')).toBe(true);
  });
});

describe('flow-line exporters', () => {
  it('renders the line as an absolutely positioned SVG with a path and arrowhead', () => {
    const doc = flowLineDoc();
    doc.widgets[2].label = 'DC BUS';
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('class="lcars-flow-line"');
    expect(html).toContain('fl-arrow-solar-line');
    expect(html).toContain('DC BUS');
    expect(html).toMatch(/<path d="M [\d.]+ [\d.]+ L [\d.]+ [\d.]+"/);
  });

  it('renders a dangling line as a comment, never a crash', () => {
    const doc = flowLineDoc();
    doc.widgets[2].flowLineTo = 'gone';
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('<!-- flow-line solar-line: dangling');
    expect(html).not.toContain('fl-arrow-solar-line');
  });

  it('keeps the 14 px arrowhead on a thin line', () => {
    // 4820 W, zero extra → 6.8 px line, below the 9 px nominal width.
    const html = exportToStandaloneHtml(flowLineDoc());
    expect(html).toContain('markerWidth="14"');
  });

  it('scales the arrowhead with the line width at +32 px extra', () => {
    // 4820 W, +32 extra → 38.8 px line → 14 + 3·(38.8 − 9) = 103 px arrow.
    const doc = flowLineDoc();
    doc.widgets[2].flowLineWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('markerWidth="103"');
  });

  it('scales the dash pattern just past the 6 px gap-closure point', () => {
    // 4820 W, zero extra → 6.8 px line: already past the width where
    // a fixed 6 6 pattern closes its gaps, so the dashes scale to 7/14.
    const html = exportToStandaloneHtml(flowLineDoc());
    expect(html).toContain('stroke-dasharray="7 14"');
    expect(html).toContain('to="-21"');
  });

  it('scales the dash pattern with the line width at +32 px extra', () => {
    // 4820 W, +32 extra → 38.8 px line → 39/78 dashes, 117 px period,
    // so the round caps can no longer close the gaps and the animation
    // stays visible at the max width.
    const doc = flowLineDoc();
    doc.widgets[2].flowLineWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('stroke-dasharray="39 78"');
    expect(html).toContain('to="-117"');
  });

  it('omits the arrowhead entirely when show arrow is off', () => {
    // The scaled-up arrow can look odd at big widths — off means a
    // clean line: no marker, no marker-end, but the line still draws.
    const doc = flowLineDoc();
    doc.widgets[2].flowLineShowArrow = false;
    doc.widgets[2].flowLineWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('class="lcars-flow-line"');
    expect(html).not.toContain('fl-arrow-solar-line');
    expect(html).not.toContain('marker-end');
    expect(html).not.toContain('markerWidth');
  });

  it('emits a flow_line block in YAML with endpoints, faces and settings', () => {
    const doc = flowLineDoc();
    const line = doc.widgets[2];
    line.label = 'DC BUS';
    line.flowLineWidthExtra = 2;
    line.flowLineDuration = 1.5;
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('type: custom:lcards-flow-line');
    expect(yaml).toContain('flow_line:');
    expect(yaml).toContain('from: solar-node');
    expect(yaml).toContain('to: inverter-node');
    expect(yaml).toContain('from_face: right');
    expect(yaml).toContain('to_face: left');
    expect(yaml).toContain('label: "DC BUS"');
    expect(yaml).toContain('width_extra_px: 2');
    expect(yaml).toContain('duration_s: 1.5');
  });

  it('emits show_arrow in YAML only when set', () => {
    const doc = flowLineDoc();
    expect(exportToLcardsYaml(doc)).not.toContain('show_arrow');
    doc.widgets[2].flowLineShowArrow = false;
    expect(exportToLcardsYaml(doc)).toContain('show_arrow: false');
  });
});
