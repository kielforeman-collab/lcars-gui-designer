import { describe, expect, it } from 'vitest';
import { getCatalogItem } from '../data/catalog';
import type { LcarsWidget, LayoutDocument, PowerFlowNodeKind } from '../types/lcars';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';
import {
  POWER_FLOW_KIND_COLORS,
  POWER_NODE_ROLE_PRESETS,
  inverterSpecForModel,
  inverterSpecLines,
  inverterSpecLinesPerLine,
  powerNodeContentHeight,
  powerNodePresetPatch,
  powerNodeSpecLines,
} from './powerFlow';

/**
 * Generic power node (mini-plan Phase 1): role presets, one-spec-per-line
 * spec lines, content height, schema round-trip and exports. The old
 * power-flow widget is a regression guard here — its model is untouched.
 */

const ALL_KINDS: PowerFlowNodeKind[] = [
  'solar',
  'battery',
  'inverter',
  'generator',
  'load',
  'grid',
];

function powerNodeDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Power Node Test',
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [
      {
        id: 'pn1',
        type: 'power-node',
        col: 1,
        row: 1,
        colSpan: 3,
        rowSpan: 5,
        label: 'INVERTER',
        sublabel: 'RX-12K',
        fontSize: 30,
        labelSize: 16,
        sublabelSize: 14,
        color: 'info',
        value: 3580,
        unit: 'W',
        powerNodeKind: 'inverter',
        powerNodeRole: 'converter',
        powerNodeState: 'active',
        powerNodeModel: 'RX-12K',
      },
    ],
  };
}

describe('power-node role presets', () => {
  it('covers all six old node kinds', () => {
    expect(Object.keys(POWER_NODE_ROLE_PRESETS).sort()).toEqual(
      [...ALL_KINDS].sort(),
    );
  });

  it('uses the same fixed colours as the old power-flow nodes', () => {
    for (const kind of ALL_KINDS) {
      expect(POWER_NODE_ROLE_PRESETS[kind].color).toBe(POWER_FLOW_KIND_COLORS[kind]);
    }
  });

  it('maps kinds to roles: solar/generator are sources, load/grid are sinks', () => {
    expect(POWER_NODE_ROLE_PRESETS.solar.role).toBe('source');
    expect(POWER_NODE_ROLE_PRESETS.generator.role).toBe('source');
    expect(POWER_NODE_ROLE_PRESETS.battery.role).toBe('storage');
    expect(POWER_NODE_ROLE_PRESETS.inverter.role).toBe('converter');
    expect(POWER_NODE_ROLE_PRESETS.load.role).toBe('sink');
    expect(POWER_NODE_ROLE_PRESETS.grid.role).toBe('sink');
  });

  it('only the inverter preset shows the icon, only solar shows strings', () => {
    for (const kind of ALL_KINDS) {
      expect(POWER_NODE_ROLE_PRESETS[kind].showIcon).toBe(kind === 'inverter');
      expect(POWER_NODE_ROLE_PRESETS[kind].showStrings).toBe(kind === 'solar');
    }
  });

  it('powerNodePresetPatch fills in kind, role, colour, label and toggles', () => {
    const patch = powerNodePresetPatch('inverter');
    expect(patch.powerNodeKind).toBe('inverter');
    expect(patch.powerNodeRole).toBe('converter');
    expect(patch.color).toBe(POWER_FLOW_KIND_COLORS.inverter);
    expect(patch.label).toBe('INVERTER');
    expect(patch.powerNodeShowIcon).toBe(true);
    expect(patch.powerNodeShowStrings).toBe(false);
  });
});

describe('power-node spec lines', () => {
  it('splits the RX-12K nameplate into one spec per line', () => {
    const spec = inverterSpecForModel('RX-12K');
    expect(spec).toBeDefined();
    expect(inverterSpecLinesPerLine(spec!)).toEqual([
      'OUT 11.4 kW',
      'PV MAX 17.1 kW',
      'BATT 228 A',
      '4 MPPT',
    ]);
  });

  it('never joins two specs onto one line (the overflowing inverter text)', () => {
    const spec = inverterSpecForModel('RX-12K')!;
    const lines = inverterSpecLinesPerLine(spec);
    expect(lines.some((l) => l.includes('·'))).toBe(false);
    // The old two-line form still exists, unchanged, for the old widget.
    expect(inverterSpecLines(spec)).toEqual([
      'OUT 11.4 kW · PV MAX 17.1 kW',
      'BATT 228 A · 4 MPPT',
    ]);
  });

  it('derives spec lines from a known model', () => {
    const w = { powerNodeModel: 'RX-12K' } as LcarsWidget;
    expect(powerNodeSpecLines(w)).toEqual([
      'OUT 11.4 kW',
      'PV MAX 17.1 kW',
      'BATT 228 A',
      '4 MPPT',
    ]);
  });

  it('prefers explicit spec lines over the model', () => {
    const w = {
      powerNodeModel: 'RX-12K',
      powerNodeSpecLines: ['CUSTOM 1', 'CUSTOM 2'],
    } as LcarsWidget;
    expect(powerNodeSpecLines(w)).toEqual(['CUSTOM 1', 'CUSTOM 2']);
  });

  it('gives unknown models no spec lines — specs are never invented', () => {
    const w = { powerNodeModel: 'MYSTERY-9000' } as LcarsWidget;
    expect(powerNodeSpecLines(w)).toEqual([]);
    const noModel = {} as LcarsWidget;
    expect(powerNodeSpecLines(noModel)).toEqual([]);
  });
});

describe('power-node content height', () => {
  const base = {
    showIcon: false,
    showSecondary: false,
    specLineCount: 0,
    stringBarCount: 0,
    graphRowCount: 0,
    showState: false,
  };

  it('grows with each content block', () => {
    const minimal = powerNodeContentHeight(30, 14, base);
    const withIcon = powerNodeContentHeight(30, 14, { ...base, showIcon: true });
    const withSpecs = powerNodeContentHeight(30, 14, { ...base, specLineCount: 4 });
    const withStrings = powerNodeContentHeight(30, 14, { ...base, stringBarCount: 4 });
    const withState = powerNodeContentHeight(30, 14, { ...base, showState: true });
    expect(withIcon).toBeGreaterThan(minimal);
    expect(withSpecs).toBeGreaterThan(minimal);
    expect(withStrings).toBeGreaterThan(minimal);
    expect(withState).toBeGreaterThan(minimal);
    // Four spec lines cost four sublabel lines.
    expect(withSpecs - minimal).toBe(4 * 14 * 1.5);
  });

  it('scales with the value font size', () => {
    const small = powerNodeContentHeight(20, 14, base);
    const large = powerNodeContentHeight(40, 14, base);
    expect(large - small).toBe(Math.round(40 * 1.15) - Math.round(20 * 1.15));
  });
});

describe('power-node default size fits its content', () => {
  // Rows needed for a content height at full scale: smallest n with
  // n * rowHeight + (n - 1) * gap >= contentH.
  function rowsNeeded(contentH: number, rowHeight: number, gap: number): number {
    let n = 1;
    while (n * rowHeight + (n - 1) * gap < contentH) n += 1;
    return n;
  }

  // Height of an n-row cell, and the scale the renderer applies to fit
  // contentH into it — the same Math.min(1, cellH / contentH) rule as
  // PowerNodeWidget in LcarsWidgetRenderer.tsx (scale down, never clip).
  function cellHeight(rows: number, rowHeight: number, gap: number): number {
    return rows * rowHeight + (rows - 1) * gap;
  }
  function fitScale(contentH: number, rows: number, rowHeight: number, gap: number): number {
    return Math.min(1, cellHeight(rows, rowHeight, gap) / contentH);
  }

  it('default solar node is 3x2 and its content scales to fit 2 rows', () => {
    const item = getCatalogItem('power-node');
    const node = item.createDefault('solar-default', 1, 1);
    expect(node.label).toBe('SOLAR ARRAY');
    expect(node.colSpan).toBe(3);
    expect(node.rowSpan).toBe(2);
    expect(item.defaultRowSpan).toBe(2);
    // The catalog defaults the value/sublabel sizes the height is built from.
    expect(node.fontSize).toBe(30);
    expect(node.sublabelSize).toBe(14);

    // The default solar node: no icon, no spec lines, secondary shown,
    // 4 string bars, state line shown — the same blocks the renderer sizes.
    const contentH = powerNodeContentHeight(30, 14, {
      showIcon: false,
      showSecondary: true,
      specLineCount: 0,
      stringBarCount: 4,
      graphRowCount: 0,
      showState: true,
    });
    expect(contentH).toBe(175);

    // Honest numbers: 175 px of content does NOT fit unscaled in 2 rows —
    // 4 rows would be needed at full scale. The renderer scales the whole
    // box down to fit the cell instead of clipping, so the default is 3x2
    // and the box renders scaled. Kiel verified on screen that it reads
    // fine at 3x2. At his dashboard's rowHeight 44 the scale is 94/175
    // (~0.54, effective value size ~16 px); at the 50 px templates it is
    // 106/175 (~0.61, effective value size ~18 px).
    expect(rowsNeeded(contentH, 44, 6)).toBe(4);
    expect(fitScale(contentH, 2, 44, 6)).toBeCloseTo(94 / 175, 5);
    expect(fitScale(contentH, 2, 50, 6)).toBeCloseTo(106 / 175, 5);
  });
});

describe('power-node schema + exports', () => {
  it('round-trips a power-node widget through the v2 schema', () => {
    const parsed = parseLayoutJson(JSON.stringify(powerNodeDoc()));
    const node = parsed.widgets[0];
    expect(node.type).toBe('power-node');
    expect(node.powerNodeKind).toBe('inverter');
    expect(node.powerNodeRole).toBe('converter');
    expect(node.powerNodeModel).toBe('RX-12K');
  });

  it('rejects an unknown power-node role', () => {
    const doc = powerNodeDoc();
    (doc.widgets[0] as unknown as Record<string, unknown>).powerNodeRole = 'warp-core';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });

  it('still accepts the old power-flow widget unchanged', () => {
    const doc = powerNodeDoc();
    doc.widgets.push({
      id: 'pf1',
      type: 'power-flow',
      col: 4,
      row: 1,
      colSpan: 8,
      rowSpan: 5,
      label: 'POWER FLOW',
      color: 'primary',
      powerFlowPreset: 'solar-home',
      nodes: [],
      edges: [],
    });
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.widgets).toHaveLength(2);
    expect(parsed.widgets[1].type).toBe('power-flow');
  });

  it('HTML export renders the node box with one spec per line', () => {
    const html = exportToStandaloneHtml(powerNodeDoc());
    expect(html).toContain('lcars-power-node');
    for (const line of ['OUT 11.4 kW', 'PV MAX 17.1 kW', 'BATT 228 A', '4 MPPT']) {
      expect(html).toContain(line);
    }
    // The old joined form must not appear.
    expect(html).not.toContain('OUT 11.4 kW · PV MAX 17.1 kW');
  });

  it('YAML export emits a power_node block with the model specs', () => {
    const yaml = exportToLcardsYaml(powerNodeDoc());
    expect(yaml).toContain('custom:lcards-power-node');
    expect(yaml).toContain('power_node:');
    expect(yaml).toContain('kind: inverter');
    expect(yaml).toContain('role: converter');
    expect(yaml).toContain('model: "RX-12K"');
    expect(yaml).toContain('spec_lines:');
    expect(yaml).toContain('- "OUT 11.4 kW"');
    expect(yaml).toContain('- "4 MPPT"');
  });
});
