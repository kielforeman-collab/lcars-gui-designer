import { describe, expect, it } from 'vitest';
import type { PowerFlowNodeKind } from '../types/lcars';
import {
  POWER_FLOW_KIND_ALT_COLORS,
  POWER_FLOW_KIND_COLORS,
  STATUS_STRIP_MAX_ITEMS,
  applyInverterModel,
  nearestFlowLineTarget,
  edgeFlowWatts,
  fitStateLine,
  flowArrowSize,
  flowDashPattern,
  flowEdgeDuration,
  flowEdgeWidth,
  formatPower,
  formatSecondary,
  inverterSpecForModel,
  inverterSpecLines,
  isFlowIdle,
  layoutPowerFlow,
  powerFlowNodeBoxHeight,
  powerFlowPresetEdges,
  powerFlowPresetNodes,
  powerFlowReferencesValid,
  resolveSolarStrings,
  truncateText,
} from './powerFlow';
import type { PowerFlowNode } from '../types/lcars';
import { LAYOUT_TEMPLATES } from '../data/templates';

const sampleNodes = (): PowerFlowNode[] => [
  { id: 'solar', label: 'SOLAR', kind: 'solar', value: 4820, unit: 'W', state: 'active', x: 0.16, y: 0.25 },
  { id: 'inverter', label: 'INVERTER', kind: 'inverter', value: 3580, unit: 'W', state: 'active', x: 0.5, y: 0.45 },
  { id: 'home', label: 'HOME', kind: 'load', value: 1240, unit: 'W', state: 'active', x: 0.84, y: 0.25 },
];

describe('power-flow kind colours', () => {
  it('assigns one fixed colour per kind', () => {
    const kinds = Object.keys(POWER_FLOW_KIND_COLORS) as (keyof typeof POWER_FLOW_KIND_COLORS)[];
    expect(kinds).toEqual(['solar', 'battery', 'inverter', 'generator', 'load', 'grid']);
    expect(new Set(Object.values(POWER_FLOW_KIND_COLORS)).size).toBe(6);
  });

  it('assigns a second accent per kind for the alternating dashes', () => {
    const kinds = Object.keys(POWER_FLOW_KIND_ALT_COLORS) as (keyof typeof POWER_FLOW_KIND_ALT_COLORS)[];
    expect(kinds).toEqual(['solar', 'battery', 'inverter', 'generator', 'load', 'grid']);
    for (const k of kinds) {
      expect(POWER_FLOW_KIND_ALT_COLORS[k]).not.toBe(POWER_FLOW_KIND_COLORS[k]);
    }
  });
});

describe('flow edge width', () => {
  it('is 3 px at rest and 9 px at or above the reference power', () => {
    expect(flowEdgeWidth(0)).toBe(3);
    expect(flowEdgeWidth(12000)).toBe(9);
    expect(flowEdgeWidth(48000)).toBe(9); // capped
  });

  it('scales sub-linearly (square root)', () => {
    // At 1/4 of reference power the width is half the way up.
    expect(flowEdgeWidth(3000)).toBeCloseTo(6, 5);
  });

  it('adds the widget width property on top of the base', () => {
    expect(flowEdgeWidth(0, 2)).toBe(5);
    expect(flowEdgeWidth(12000, 4)).toBe(13);
    expect(flowEdgeWidth(0, -3)).toBe(3); // negative extra is ignored
  });
});

describe('flow arrow size', () => {
  it('stays 14 px at idle and at the nominal 9 px line', () => {
    expect(flowArrowSize(3)).toBe(14); // idle floor
    expect(flowArrowSize(9)).toBe(14); // reference power, zero extra
  });

  it('grows 3 px for every extra px of line width above nominal', () => {
    expect(flowArrowSize(13)).toBe(26); // old +4 px cap
    expect(flowArrowSize(41)).toBe(110); // new +32 px cap at full power
  });

  it('is always wider than the line it caps', () => {
    for (const w of [3, 6, 9, 13, 20, 30, 41]) {
      expect(flowArrowSize(w)).toBeGreaterThan(w);
    }
  });

  it('clears the round cap: the tip pokes out past it above ~20 px', () => {
    // The triangle tip overhangs the path end by 3/14 of its size; the
    // round cap reaches width/2 past the end. Below ~20 px the tip
    // sits inside the cap, but the flared base still reads as an arrow.
    for (const w of [21, 30, 41]) {
      const tipOverhang = (3 / 14) * flowArrowSize(w);
      expect(tipOverhang).toBeGreaterThan(w / 2);
    }
  });
});

describe('flow dash pattern', () => {
  it('stays exactly 6 6 below 6 px (thin lines do not change)', () => {
    expect(flowDashPattern(0)).toEqual({ dash: 6, gap: 6, period: 12 });
    expect(flowDashPattern(3)).toEqual({ dash: 6, gap: 6, period: 12 });
    expect(flowDashPattern(5)).toEqual({ dash: 6, gap: 6, period: 12 });
  });

  it('scales with the line width at and above 6 px', () => {
    expect(flowDashPattern(6)).toEqual({ dash: 6, gap: 12, period: 18 });
    expect(flowDashPattern(9)).toEqual({ dash: 9, gap: 18, period: 27 });
    expect(flowDashPattern(41)).toEqual({ dash: 41, gap: 82, period: 123 });
  });

  it('always leaves a visible gap: round caps eat one line width of it', () => {
    // A dashed stroke with round caps extends each dash by width/2
    // on each end, so the visible gap is gap − width. Below 6 px the
    // fixed 6 6 pattern leaves 6 − width; at 6 px and above the gap
    // is twice the dash, so the visible gap is a full line width.
    for (const w of [3, 5, 6, 9, 13, 20, 30, 41]) {
      const { gap } = flowDashPattern(w);
      expect(gap - w).toBeGreaterThan(0);
    }
    for (const w of [6, 9, 13, 20, 30, 41]) {
      const { gap } = flowDashPattern(w);
      expect(gap - w).toBe(w);
    }
  });

  it('period is always dash + gap, so one cycle is one seamless loop', () => {
    for (const w of [0, 3, 6, 9, 13, 20, 30, 41]) {
      const { dash, gap, period } = flowDashPattern(w);
      expect(period).toBe(dash + gap);
    }
  });
});

describe('flow edge duration', () => {
  it('returns null below the idle threshold (no animation)', () => {
    expect(flowEdgeDuration(0)).toBeNull();
    expect(flowEdgeDuration(49)).toBeNull();
  });

  it('is faster at higher power, bounded between 0.6 s and 1.5 s', () => {
    expect(flowEdgeDuration(50)).toBeCloseTo(1.44, 2);
    expect(flowEdgeDuration(12000)).toBeCloseTo(0.6, 5);
    expect(flowEdgeDuration(48000)).toBeCloseTo(0.6, 5);
  });
});

describe('idle detection', () => {
  it('treats flows below 50 W as idle', () => {
    expect(isFlowIdle(0)).toBe(true);
    expect(isFlowIdle(49)).toBe(true);
    expect(isFlowIdle(50)).toBe(false);
  });
});

describe('formatPower', () => {
  it('shows watts below 1 kW and kW with two decimals above', () => {
    expect(formatPower(0)).toBe('0 W');
    expect(formatPower(420)).toBe('420 W');
    expect(formatPower(4820)).toBe('4.82 kW');
    expect(formatPower(10400)).toBe('10.40 kW');
  });

  it('clamps negative values to 0 W', () => {
    expect(formatPower(-100)).toBe('0 W');
  });
});

describe('formatSecondary', () => {
  it('formats value + unit, one decimal for non-integers', () => {
    expect(formatSecondary(28.4, 'kWh today')).toBe('28.4 kWh today');
    expect(formatSecondary(84, '% SoC')).toBe('84 % SoC');
    expect(formatSecondary(undefined, 'kWh')).toBe('');
  });
});

describe('presets', () => {
  it('all three presets have valid references and positions in range', () => {
    for (const preset of ['solar-home', 'solar-battery', 'grid-tied'] as const) {
      const nodes = powerFlowPresetNodes(preset);
      const edges = powerFlowPresetEdges(preset);
      expect(nodes.length).toBeGreaterThanOrEqual(4);
      expect(powerFlowReferencesValid(nodes, edges).valid).toBe(true);
    }
  });

  it('solar-home has the generator left under the solar array (no grid — off-grid)', () => {
    const nodes = powerFlowPresetNodes('solar-home');
    const gen = nodes.find((n) => n.kind === 'generator');
    const solar = nodes.find((n) => n.kind === 'solar');
    expect(gen).toBeDefined();
    expect(solar).toBeDefined();
    expect(gen!.x).toBeLessThan(0.5);
    expect(gen!.y).toBeGreaterThan(solar!.y);
    expect(gen!.value).toBe(0);
    expect(gen!.state).toBe('standby');
    // Off-grid: the mockup has no grid node at all.
    expect(nodes.some((n) => n.kind === 'grid')).toBe(false);
  });

  it('battery lines up directly under the home load, mirroring the solar/generator stack (Kiel symmetry correction, Dec 5 2026)', () => {
    for (const preset of ['solar-home', 'solar-battery', 'grid-tied'] as const) {
      const nodes = powerFlowPresetNodes(preset);
      const battery = nodes.find((n) => n.kind === 'battery');
      const home = nodes.find((n) => n.kind === 'load');
      expect(battery).toBeDefined();
      expect(home).toBeDefined();
      // Same x as the home load, below it.
      expect(battery!.x).toBe(home!.x);
      expect(battery!.y).toBeGreaterThan(home!.y);
    }
    // Where the left column has a second node, the two columns mirror
    // exactly: same y on each row. (solar-home: generator; grid-tied:
    // grid — grid-tied has no generator node.)
    const mirror: { preset: 'solar-home' | 'grid-tied'; lowerLeft: PowerFlowNodeKind }[] = [
      { preset: 'solar-home', lowerLeft: 'generator' },
      { preset: 'grid-tied', lowerLeft: 'grid' },
    ];
    for (const { preset, lowerLeft } of mirror) {
      const nodes = powerFlowPresetNodes(preset);
      const battery = nodes.find((n) => n.kind === 'battery')!;
      const home = nodes.find((n) => n.kind === 'load')!;
      const lower = nodes.find((n) => n.kind === lowerLeft)!;
      const solar = nodes.find((n) => n.kind === 'solar')!;
      expect(battery.y).toBe(lower.y);
      expect(home.y).toBe(solar.y);
      expect(battery.x).toBe(home.x);
      expect(lower.x).toBe(solar.x);
    }
  });

  it('opensolarpi-schematic: strings+generator left, inverter middle, battery stack right, no grid, no overlaps', () => {
    const nodes = powerFlowPresetNodes('opensolarpi-schematic');
    const edges = powerFlowPresetEdges('opensolarpi-schematic');
    expect(powerFlowReferencesValid(nodes, edges).valid).toBe(true);
    const stack = nodes.find((n) => n.id === 'battery-stack')!;
    const inverter = nodes.find((n) => n.kind === 'inverter')!;
    const generator = nodes.find((n) => n.kind === 'generator')!;
    const strings = nodes.filter((n) => n.kind === 'solar');
    expect(stack.kind).toBe('battery');
    expect(stack.model).toBe('RX-LFP48100H');
    expect(stack.x).toBeGreaterThan(0.75);
    expect(inverter.model).toBe('RX-12K');
    expect(inverter.x).toBeGreaterThan(0.4);
    expect(inverter.x).toBeLessThan(0.6);
    expect(strings).toHaveLength(4);
    for (const str of strings) expect(str.x).toBeLessThan(inverter.x);
    expect(generator.x).toBeLessThan(inverter.x);
    expect(generator.state).toBe('standby');
    expect(nodes.some((n) => n.kind === 'grid')).toBe(false);
    for (const str of strings) {
      expect(edges.some((e) => e.from === str.id && e.to === inverter.id)).toBe(true);
    }
    expect(edges.some((e) => e.from === generator.id && e.to === inverter.id)).toBe(true);
    expect(edges.some((e) => e.from === inverter.id && e.to === stack.id)).toBe(true);
    // Zero box overlaps at panel and desktop widget sizes (the Dec 15
    // defect: boxes wider than the column spacing).
    for (const [w, h] of [[1024, 600], [850, 500], [1280, 700]] as const) {
      const { nodes: placed } = layoutPowerFlow(w, h, nodes, edges, 22, 12);
      for (let i = 0; i < placed.length; i++) {
        for (let j = i + 1; j < placed.length; j++) {
          const a = placed[i]; const b = placed[j];
          const overlap =
            a.x0 < b.x0 + b.boxW && b.x0 < a.x0 + a.boxW &&
            a.y0 < b.y0 + b.boxH && b.y0 < a.y0 + a.boxH;
          expect(overlap, `${a.node.id} overlaps ${b.node.id} at ${w}x${h}`).toBe(false);
        }
      }
    }
  });
  it('grid-tied keeps the grid as a source on the left', () => {
    const nodes = powerFlowPresetNodes('grid-tied');
    const grid = nodes.find((n) => n.kind === 'grid');
    expect(grid).toBeDefined();
    expect(grid!.x).toBeLessThan(0.5);
    expect(grid!.value).toBeGreaterThan(0);
  });

  it('no node boxes overlap in any preset, at template or catalog size', () => {
    // Regression: the first solar-home draft stacked generator and grid in
    // one column and the boxes overlapped at real widget sizes.
    const sizes: [number, number][] = [
      [595, 344], // template: 7 cols x 7 rows at 1024x600
      [660, 274], // catalog default: 8 cols x 5 rows, 50 px rows
    ];
    for (const preset of ['solar-home', 'solar-battery', 'grid-tied'] as const) {
      const nodes = powerFlowPresetNodes(preset);
      const edges = powerFlowPresetEdges(preset);
      for (const [w, h] of sizes) {
        const layout = layoutPowerFlow(w, h, nodes, edges, 30, 14);
        const placed = layout.nodes;
        for (let i = 0; i < placed.length; i++) {
          for (let j = i + 1; j < placed.length; j++) {
            const a = placed[i];
            const b = placed[j];
            const overlapX = a.x0 < b.x0 + b.boxW && b.x0 < a.x0 + a.boxW;
            const overlapY = a.y0 < b.y0 + b.boxH && b.y0 < a.y0 + a.boxH;
            expect(
              overlapX && overlapY,
              `${preset} ${w}x${h}: ${a.node.id} overlaps ${b.node.id}`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('returns deep copies (editing one does not affect the next call)', () => {
    const a = powerFlowPresetNodes('solar-home');
    a[0].value = 1;
    const b = powerFlowPresetNodes('solar-home');
    expect(b[0].value).not.toBe(1);
  });
});

describe('powerFlowReferencesValid', () => {
  it('flags unknown edge endpoints, duplicate ids and out-of-range positions', () => {
    const nodes = sampleNodes();
    const bad = powerFlowReferencesValid(nodes, [
      { from: 'solar', to: 'missing' },
      { from: 'solar', to: 'solar' },
    ]);
    expect(bad.valid).toBe(false);
    expect(bad.issues).toHaveLength(2);

    const dup = powerFlowReferencesValid([...nodes, { ...nodes[0] }], []);
    expect(dup.valid).toBe(false);
    expect(dup.issues.some((i) => i.includes('duplicate'))).toBe(true);

    const out = powerFlowReferencesValid(
      [{ ...nodes[0], x: 1.5 }],
      [],
    );
    expect(out.valid).toBe(false);
  });
});

describe('edgeFlowWatts', () => {
  it('derives flow from the source node value', () => {
    const nodes = sampleNodes();
    expect(edgeFlowWatts({ from: 'solar', to: 'inverter' }, nodes)).toBe(4820);
    expect(edgeFlowWatts({ from: 'missing', to: 'inverter' }, nodes)).toBe(0);
  });
});

describe('layoutPowerFlow', () => {
  it('keeps every node box inside the widget and routes edges between them', () => {
    const nodes = sampleNodes();
    const edges = [
      { from: 'solar', to: 'inverter', label: 'DC', animated: true },
      { from: 'inverter', to: 'home', label: 'AC', animated: true },
    ];
    const layout = layoutPowerFlow(600, 400, nodes, edges, 30, 14);
    expect(layout.nodes).toHaveLength(3);
    for (const p of layout.nodes) {
      expect(p.x0).toBeGreaterThanOrEqual(0);
      expect(p.y0).toBeGreaterThanOrEqual(0);
      expect(p.x0 + p.boxW).toBeLessThanOrEqual(600);
      expect(p.y0 + p.boxH).toBeLessThanOrEqual(400);
    }
    expect(layout.edges).toHaveLength(2);
    for (const e of layout.edges) {
      expect(e.d).toMatch(/^M /);
      expect(e.width).toBeGreaterThanOrEqual(3);
      expect(e.width).toBeLessThanOrEqual(9);
    }
  });

  it('drops edges whose endpoints are missing instead of crashing', () => {
    const layout = layoutPowerFlow(600, 400, sampleNodes(), [
      { from: 'solar', to: 'missing' },
    ], 30, 14);
    expect(layout.edges).toHaveLength(0);
  });

  it('edge labels sit clear of every node box', () => {
    // Regression: "DC BUS" first rendered at the bend midpoint, on top of
    // the inverter's state line. Labels now anchor to the first leg.
    const sizes: [number, number][] = [
      [595, 344],
      [660, 274],
    ];
    for (const preset of ['solar-home', 'solar-battery', 'grid-tied'] as const) {
      const nodes = powerFlowPresetNodes(preset);
      const edges = powerFlowPresetEdges(preset);
      for (const [w, h] of sizes) {
        const layout = layoutPowerFlow(w, h, nodes, edges, 30, 14);
        for (const laid of layout.edges) {
          if (!laid.edge.label) continue;
          const labelW = laid.edge.label.length * 14 * 0.6;
          const lx0 = laid.labelAnchor === 'start' ? laid.labelX : laid.labelX - labelW;
          const lx1 = laid.labelAnchor === 'start' ? laid.labelX + labelW : laid.labelX;
          const ly0 = laid.labelY - 14;
          const ly1 = laid.labelY + 4;
          for (const p of layout.nodes) {
            const hits =
              lx0 < p.x0 + p.boxW && lx1 > p.x0 && ly0 < p.y0 + p.boxH && ly1 > p.y0;
            expect(
              hits,
              `${preset} ${w}x${h}: label "${laid.edge.label}" overlaps ${p.node.id}`,
            ).toBe(false);
          }
        }
      }
    }
  });

  it('marks a 0 W edge idle with no animation duration', () => {
    const nodes: PowerFlowNode[] = [
      { id: 'gen', label: 'GEN', kind: 'generator', value: 0, unit: 'W', state: 'standby', x: 0.2, y: 0.7 },
      { id: 'inv', label: 'INV', kind: 'inverter', value: 0, unit: 'W', state: 'idle', x: 0.6, y: 0.5 },
    ];
    const layout = layoutPowerFlow(600, 400, nodes, [{ from: 'gen', to: 'inv' }], 30, 14);
    expect(layout.edges[0].idle).toBe(true);
    expect(layout.edges[0].duration).toBeNull();
    expect(layout.edges[0].width).toBe(3);
  });
});

describe('status strip', () => {
  it('caps at 4 items (§3.4)', () => {
    expect(STATUS_STRIP_MAX_ITEMS).toBe(4);
  });
});

describe('truncateText / fitStateLine', () => {
  it('leaves short text untouched', () => {
    expect(truncateText('BATTERY BANK', 146, 16)).toBe('BATTERY BANK');
    expect(fitStateLine('BACKUP', 'standby', 146, 12)).toBe('BACKUP · STANDBY');
  });

  it('ellipsises a long label instead of overflowing its box', () => {
    const out = truncateText('A VERY LONG NODE LABEL HERE', 100, 16);
    expect(out).toContain('…');
    expect(out.length).toBeLessThan('A VERY LONG NODE LABEL HERE'.length);
  });

  it('never truncates the state word', () => {
    const out = fitStateLine('10 × RX-LFP48100 · 51.2 kWh', 'active', 100, 12);
    expect(out.endsWith('ACTIVE')).toBe(true);
    expect(out).toContain('…');
  });

  it('returns just the state word when there is no sublabel', () => {
    expect(fitStateLine(undefined, 'fault', 100, 12)).toBe('FAULT');
  });
});

describe('inverter model specs', () => {
  it('knows the RX-12K nameplate ratings (verified hardware truth)', () => {
    const spec = inverterSpecForModel('RX-12K');
    expect(spec).not.toBeNull();
    expect(spec?.model).toBe('RUiXU RX-12K');
    expect(spec?.outputKw).toBe(11.4);
    expect(spec?.pvMaxKw).toBe(17.1);
    expect(spec?.batteryAmps).toBe(228);
    expect(spec?.mppts).toBe(4);
  });

  it('matches the full model name and is case-insensitive', () => {
    expect(inverterSpecForModel('RUiXU RX-12K')?.outputKw).toBe(11.4);
    expect(inverterSpecForModel('rx-12k')?.outputKw).toBe(11.4);
  });

  it('returns null for unknown models — specs are never invented', () => {
    expect(inverterSpecForModel('Some Unknown Inverter 9000')).toBeNull();
    expect(inverterSpecForModel(undefined)).toBeNull();
    expect(inverterSpecForModel('')).toBeNull();
  });

  it('formats two spec lines', () => {
    const spec = inverterSpecForModel('RX-12K');
    expect(spec && inverterSpecLines(spec)).toEqual([
      'OUT 11.4 kW · PV MAX 17.1 kW',
      'BATT 228 A · 4 MPPT',
    ]);
  });
});

describe('per-string solar graphs', () => {
  it('resolves the 4 demo strings with their own powers', () => {
    const { values, visible } = resolveSolarStrings({}, null, false);
    expect(values).toEqual([2680, 2610, 2570, 2540]);
    expect(visible).toEqual([true, true, true, true]);
  });

  it('follows the data for the string count, not a fixed number', () => {
    const snapshot = {
      inverters: [{ mppts: [{ power_w: 100 }, { power_w: 200 }] }],
    };
    const { values } = resolveSolarStrings({}, snapshot, false);
    expect(values).toEqual([100, 200]);
  });

  it('applies the per-string toggles', () => {
    const { values, visible } = resolveSolarStrings({ hiddenStrings: [1, 3] }, null, false);
    expect(values).toHaveLength(4);
    expect(visible).toEqual([true, false, true, false]);
  });

  it('hides every bar when string graphs are off', () => {
    const { visible } = resolveSolarStrings({ stringGraphs: false }, null, false);
    expect(visible).toEqual([false, false, false, false]);
  });

  it('returns nulls when unavailable — bars show —, never a frozen number', () => {
    const { values } = resolveSolarStrings({}, null, true);
    expect(values).toEqual([null, null, null, null]);
  });
});

describe('per-node box heights', () => {
  it('makes the inverter node taller (pictogram + spec lines)', () => {
    const load: PowerFlowNode = { id: 'home', label: 'HOME', kind: 'load', value: 1000, unit: 'W', state: 'active', x: 0.5, y: 0.5 };
    const inverter: PowerFlowNode = { ...load, id: 'inv', label: 'INVERTER', kind: 'inverter', model: 'RX-12K' };
    expect(powerFlowNodeBoxHeight(inverter, 30, 14, 0)).toBeGreaterThan(
      powerFlowNodeBoxHeight(load, 30, 14, 0),
    );
  });

  it('makes a solar node taller with string bars, and only by the visible count', () => {
    const solar: PowerFlowNode = { id: 'solar', label: 'SOLAR', kind: 'solar', value: 4000, unit: 'W', state: 'active', x: 0.2, y: 0.3 };
    const none = powerFlowNodeBoxHeight(solar, 30, 14, 0);
    const two = powerFlowNodeBoxHeight(solar, 30, 14, 2);
    const four = powerFlowNodeBoxHeight(solar, 30, 14, 4);
    expect(two).toBeGreaterThan(none);
    expect(four).toBeGreaterThan(two);
    expect(four - two).toBe(2 * 13);
  });

  it('keeps boxes inside the widget even when nodes are tall', () => {
    const nodes = powerFlowPresetNodes('solar-home');
    const edges = powerFlowPresetEdges('solar-home');
    const layout = layoutPowerFlow(600, 400, nodes, edges, 30, 14, {
      stringBars: { solar: 4 },
    });
    for (const p of layout.nodes) {
      expect(p.x0).toBeGreaterThanOrEqual(0);
      expect(p.y0).toBeGreaterThanOrEqual(0);
      expect(p.x0 + p.boxW).toBeLessThanOrEqual(600);
      expect(p.y0 + p.boxH).toBeLessThanOrEqual(400);
    }
    const inv = layout.nodes.find((p) => p.node.id === 'inverter');
    const home = layout.nodes.find((p) => p.node.id === 'home');
    expect(inv?.boxH).toBeGreaterThan(home?.boxH ?? 0);
  });

  it('anchors a vertical edge on each node own top/bottom face', () => {
    const nodes: PowerFlowNode[] = [
      { id: 'a', label: 'INVERTER', kind: 'inverter', value: 3000, unit: 'W', state: 'active', model: 'RX-12K', x: 0.5, y: 0.25 },
      { id: 'b', label: 'BATTERY', kind: 'battery', value: 1000, unit: 'W', state: 'active', x: 0.5, y: 0.75 },
    ];
    const layout = layoutPowerFlow(600, 400, nodes, [{ from: 'a', to: 'b' }], 30, 14);
    const a = layout.nodes.find((p) => p.node.id === 'a');
    const b = layout.nodes.find((p) => p.node.id === 'b');
    expect(a).toBeDefined();
    expect(b).toBeDefined();
    // d starts "M sx sy ..." — the vertical route starts on a's bottom
    // face and ends on b's top face.
    const m = /^M ([\d.]+) ([\d.]+) L/.exec(layout.edges[0].d);
    expect(m).not.toBeNull();
    expect(Number(m?.[2])).toBeCloseTo((a?.y0 ?? 0) + (a?.boxH ?? 0), 5);
    expect(layout.edges[0].d).toContain(
      `${(b?.y0 ?? 0)}`,
    );
  });

  it('adds the widget width property to edge widths', () => {
    const nodes = sampleNodes();
    const layout = layoutPowerFlow(600, 400, nodes, [{ from: 'solar', to: 'inverter' }], 30, 14, {
      flowWidthExtra: 2,
    });
    expect(layout.edges[0].width).toBeCloseTo(flowEdgeWidth(4820, 2), 5);
  });
});

describe('opensolarpi-schematic template (modular)', () => {
  it('every element is its own movable widget, arranged left/middle/right, zero overlaps', () => {
    const t = LAYOUT_TEMPLATES.find((x) => x.id === 'opensolarpi-schematic')!;
    const widgets = t.document.widgets;
    const nodes = widgets.filter((w) => w.type === 'power-node');
    const strings = nodes.filter((w) => w.powerNodeKind === 'solar');
    const batteries = nodes.filter((w) => w.powerNodeKind === 'battery');
    const generator = nodes.find((w) => w.powerNodeKind === 'generator')!;
    const inverter = nodes.find((w) => w.powerNodeKind === 'inverter')!;
    expect(strings).toHaveLength(4);
    expect(batteries).toHaveLength(10);
    for (const b of batteries) {
      expect(b.powerNodeModel).toBe('RX-LFP48100H');
      expect(b.powerNodeShowIcon).toBe(true);
      expect(b.col).toBeGreaterThan(inverter.col);
    }
    for (const str of strings) expect(str.col).toBeLessThan(inverter.col);
    expect(generator.col).toBeLessThan(inverter.col);
    // No baked single diagram widget; flow lines connect the elements.
    expect(widgets.some((w) => w.type === 'power-flow')).toBe(false);
    expect(widgets.filter((w) => w.type === 'flow-line').length).toBeGreaterThanOrEqual(7);
    // Zero grid-rectangle overlaps (flow lines are overlays, excluded).
    const boxes = widgets.filter((w) => w.type !== 'flow-line');
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]; const b = boxes[j];
        const overlap =
          a.col < b.col + b.colSpan && b.col < a.col + a.colSpan &&
          a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan;
        expect(overlap, `${a.id} overlaps ${b.id}`).toBe(false);
      }
    }
  });
});

describe('inverter model switching + AutoConnect snap', () => {
  const schematic = () =>
    LAYOUT_TEMPLATES.find((t) => t.id === 'opensolarpi-schematic')!.document.widgets;
  const stringsOf = (ws: ReturnType<typeof schematic>) =>
    ws.filter((w) => w.type === 'power-node' && w.powerNodeKind === 'solar');
  const noOverlaps = (ws: ReturnType<typeof schematic>) => {
    const boxes = ws.filter((w) => w.type !== 'flow-line');
    for (let i = 0; i < boxes.length; i++) {
      for (let j = i + 1; j < boxes.length; j++) {
        const a = boxes[i]; const b = boxes[j];
        expect(
          a.col < b.col + b.colSpan && b.col < a.col + a.colSpan &&
            a.row < b.row + b.rowSpan && b.row < a.row + a.rowSpan,
          `${a.id} overlaps ${b.id}`,
        ).toBe(false);
      }
    }
  };

  it('knows MPPT counts: RX-12K 4, Sunon 12 2, EG4 12000XP 2', () => {
    expect(inverterSpecForModel('RX-12K')?.mppts).toBe(4);
    expect(inverterSpecForModel('Sunon 12')?.mppts).toBe(2);
    expect(inverterSpecForModel('EG4 12000XP')?.mppts).toBe(2);
  });

  it('Sunon 12 switch drops to two strings, RX-12K restores four, zero overlaps', () => {
    const sunon = applyInverterModel(schematic(), 'sch-inverter', 'Sunon 12');
    expect(stringsOf(sunon)).toHaveLength(2);
    expect(sunon.find((w) => w.id === 'sch-inverter')?.powerNodeModel).toBe('Sunon 12');
    noOverlaps(sunon);
    const back = applyInverterModel(sunon, 'sch-inverter', 'RX-12K');
    expect(stringsOf(back)).toHaveLength(4);
    expect(
      back.filter((w) => w.type === 'flow-line' && w.flowLineTo === 'sch-inverter' && stringsOf(back).some((s) => s.id === w.flowLineFrom)),
    ).toHaveLength(4);
    noOverlaps(back);
    const eg4 = applyInverterModel(back, 'sch-inverter', 'EG4 12000XP');
    expect(stringsOf(eg4)).toHaveLength(2);
    noOverlaps(eg4);
  });

  it('nearestFlowLineTarget snaps to the closest face within threshold only', () => {
    const box = { x0: 100, y0: 100, x1: 200, y1: 160 };
    expect(nearestFlowLineTarget({ x: 88, y: 130 }, [{ id: 'n', box }])?.face).toBe('left');
    expect(nearestFlowLineTarget({ x: 150, y: 84 }, [{ id: 'n', box }])?.face).toBe('top');
    expect(nearestFlowLineTarget({ x: 0, y: 0 }, [{ id: 'n', box }])).toBeNull();
  });
});
