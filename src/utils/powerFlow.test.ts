import { describe, expect, it } from 'vitest';
import type { PowerFlowNodeKind } from '../types/lcars';
import {
  POWER_FLOW_KIND_COLORS,
  STATUS_STRIP_MAX_ITEMS,
  edgeFlowWatts,
  fitStateLine,
  flowEdgeDuration,
  flowEdgeWidth,
  formatPower,
  formatSecondary,
  isFlowIdle,
  layoutPowerFlow,
  powerFlowPresetEdges,
  powerFlowPresetNodes,
  powerFlowReferencesValid,
  truncateText,
} from './powerFlow';
import type { PowerFlowNode } from '../types/lcars';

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
});

describe('flow edge width', () => {
  it('is 2 px at rest and 8 px at or above the reference power', () => {
    expect(flowEdgeWidth(0)).toBe(2);
    expect(flowEdgeWidth(12000)).toBe(8);
    expect(flowEdgeWidth(48000)).toBe(8); // capped
  });

  it('scales sub-linearly (square root)', () => {
    // At 1/4 of reference power the width is half the way up.
    expect(flowEdgeWidth(3000)).toBeCloseTo(5, 5);
  });
});

describe('flow edge duration', () => {
  it('returns null below the idle threshold (no animation)', () => {
    expect(flowEdgeDuration(0)).toBeNull();
    expect(flowEdgeDuration(49)).toBeNull();
  });

  it('is faster at higher power, bounded between 1.2 s and 3 s', () => {
    expect(flowEdgeDuration(50)).toBeCloseTo(2.88, 2);
    expect(flowEdgeDuration(12000)).toBeCloseTo(1.2, 5);
    expect(flowEdgeDuration(48000)).toBeCloseTo(1.2, 5);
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
      expect(e.width).toBeGreaterThanOrEqual(2);
      expect(e.width).toBeLessThanOrEqual(8);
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
    expect(layout.edges[0].width).toBe(2);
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
