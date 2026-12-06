import { describe, expect, it } from 'vitest';
import type { LayoutDocument, WidgetBinding } from '../types/lcars';
import {
  DEMO_SNAPSHOT,
  bindingStatus,
  formatBindingValue,
  getPathValue,
  isSnapshotStale,
  knownPathForBinding,
  knownPathsForSource,
  resolveBinding,
  worstStatus,
} from './bindings';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';

/**
 * Phase 6 (§5.1–§5.2): structured data bindings, W→kW scaling,
 * thresholds, schema round-trip, legacy migration, and exporter
 * handling (HTML data-binding attributes, YAML entity/comments).
 */

const pvBinding: WidgetBinding = { source: 'opensolarpi', path: 'totals.pv_power_w' };
const socBinding: WidgetBinding = { source: 'opensolarpi', path: 'totals.battery_soc_pct' };

describe('getPathValue', () => {
  it('reads nested paths and [n] array indexes', () => {
    expect(getPathValue(DEMO_SNAPSHOT, 'totals.pv_power_w')).toBe(10400);
    expect(getPathValue(DEMO_SNAPSHOT, 'inverters[0].mppts[2].power_w')).toBe(2570);
    expect(getPathValue(DEMO_SNAPSHOT, 'battery_bank.remaining_kwh')).toBe(38.4);
    expect(getPathValue(DEMO_SNAPSHOT, 'site_name')).toBe('Off-Grid Cabin');
  });

  it('returns undefined for missing segments and non-object steps', () => {
    expect(getPathValue(DEMO_SNAPSHOT, 'totals.nope')).toBeUndefined();
    expect(getPathValue(DEMO_SNAPSHOT, 'inverters[9].power_w')).toBeUndefined();
    expect(getPathValue(DEMO_SNAPSHOT, 'totals.pv_power_w.foo')).toBeUndefined();
    expect(getPathValue(DEMO_SNAPSHOT, '')).toBeUndefined();
    expect(getPathValue(null, 'totals.pv_power_w')).toBeUndefined();
  });
});

describe('formatBindingValue', () => {
  it('renders API watts as kW through the known-path scale', () => {
    // No scale on the binding itself — the known path supplies 0.001.
    expect(formatBindingValue(10400, pvBinding)).toBe('10.40 kW');
    expect(formatBindingValue(1200, { source: 'opensolarpi', path: 'totals.battery_power_w' })).toBe('1.20 kW');
  });

  it('honours an explicit scale/unit override on the binding', () => {
    expect(formatBindingValue(10400, { ...pvBinding, scale: 1, unit: 'W', decimals: 0 })).toBe('10400 W');
  });

  it('formats percent and word values', () => {
    expect(formatBindingValue(75, socBinding)).toBe('75%');
    expect(formatBindingValue(true, { source: 'opensolarpi', path: 'inverters[0].online' })).toBe('ON');
    expect(formatBindingValue(false, { source: 'opensolarpi', path: 'inverters[0].online' })).toBe('OFF');
    expect(formatBindingValue('Normal', { source: 'opensolarpi', path: 'inverters[0].device_mode' })).toBe('Normal');
  });

  it('falls back to the known path for unit/decimals', () => {
    expect(formatBindingValue(23.4, { source: 'opensolarpi', path: 'totals.battery_current_a' })).toBe('23.4 A');
  });
});

describe('bindingStatus', () => {
  it('applies thresholds in the displayed unit (kW, not W)', () => {
    const thresholds = { warn: 10, alert: 12 };
    expect(bindingStatus(9.9, { ...pvBinding, thresholds })).toBe('nominal');
    expect(bindingStatus(10.4, { ...pvBinding, thresholds })).toBe('caution');
    expect(bindingStatus(12.5, { ...pvBinding, thresholds })).toBe('alert');
    expect(bindingStatus(null, { ...pvBinding, thresholds })).toBe('nominal');
  });
});

describe('resolveBinding', () => {
  it('resolves a power path with raw and displayed numerics', () => {
    const r = resolveBinding(pvBinding, DEMO_SNAPSHOT);
    expect(r.missing).toBe(false);
    expect(r.numeric).toBe(10400);
    expect(r.displayNumeric).toBeCloseTo(10.4);
    expect(r.text).toBe('10.40 kW');
    expect(r.status).toBe('nominal');
  });

  it('resolves a percent path and derives alert status from thresholds', () => {
    const r = resolveBinding(
      { ...socBinding, thresholds: { warn: 90, alert: 95 } },
      { totals: { battery_soc_pct: 96 } },
    );
    expect(r.displayNumeric).toBe(96);
    expect(r.text).toBe('96%');
    expect(r.status).toBe('alert');
  });

  it('reports a missing path instead of inventing a value', () => {
    const r = resolveBinding({ source: 'opensolarpi', path: 'totals.nope' }, DEMO_SNAPSHOT);
    expect(r.missing).toBe(true);
    expect(r.numeric).toBeNull();
    expect(r.displayNumeric).toBeNull();
    expect(r.text).toBe('');
  });
});

describe('worstStatus', () => {
  it('returns the worst severity, never a list', () => {
    expect(worstStatus(['nominal', 'nominal'])).toBe('nominal');
    expect(worstStatus(['nominal', 'caution'])).toBe('caution');
    expect(worstStatus(['caution', 'alert', 'nominal'])).toBe('alert');
  });
});

describe('isSnapshotStale', () => {
  it('never stales demo mode; stales live data older than 5 s', () => {
    const now = Date.now();
    expect(isSnapshotStale({ mode: 'demo', status: 'live', snapshot: DEMO_SNAPSHOT, fetchedAt: 0 }, now)).toBe(false);
    expect(
      isSnapshotStale({ mode: 'opensolarpi', status: 'live', snapshot: DEMO_SNAPSHOT, fetchedAt: now - 4000 }, now),
    ).toBe(false);
    expect(
      isSnapshotStale({ mode: 'opensolarpi', status: 'live', snapshot: DEMO_SNAPSHOT, fetchedAt: now - 5001 }, now),
    ).toBe(true);
    expect(isSnapshotStale({ mode: 'opensolarpi', status: 'live', snapshot: null, fetchedAt: null }, now)).toBe(true);
  });
});

describe('known paths', () => {
  it('lists the real OpenSolarPi API fields (§9 decision 4)', () => {
    const paths = knownPathsForSource('opensolarpi');
    expect(paths.length).toBe(43);
    const pv = paths.find((p) => p.path === 'totals.pv_power_w');
    expect(pv?.unit).toBe('kW');
    expect(pv?.scale).toBe(0.001);
    expect(paths.some((p) => p.path === 'battery_bank.estimated_runtime_min')).toBe(true);
    expect(paths.some((p) => p.path === 'inverters[0].mppts[3].power_w')).toBe(true);
  });

  it('lists 20 Home Assistant entity ids and mirrors demo paths', () => {
    expect(knownPathsForSource('home-assistant').length).toBe(20);
    expect(knownPathsForSource('demo').length).toBe(43);
    expect(knownPathForBinding(pvBinding)?.label).toBe('PV power');
    expect(knownPathForBinding({ source: 'opensolarpi', path: 'totals.nope' })).toBeUndefined();
  });
});

function baseDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Phase 6 Test',
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [
      {
        id: 'w1',
        type: 'readout',
        col: 1,
        row: 1,
        colSpan: 4,
        rowSpan: 2,
        label: 'PV POWER',
        color: 'primary',
        value: 0,
        unit: 'kW',
        binding: { ...pvBinding, thresholds: { warn: 12, alert: 15 } },
      },
    ],
  };
}

describe('binding schema', () => {
  it('round-trips a structured binding with thresholds and scale', () => {
    const parsed = parseLayoutJson(JSON.stringify(baseDoc()));
    expect(parsed.widgets[0].binding).toEqual({
      source: 'opensolarpi',
      path: 'totals.pv_power_w',
      thresholds: { warn: 12, alert: 15 },
    });
    const withScale = baseDoc();
    withScale.widgets[0].binding = { ...pvBinding, scale: 0.001 };
    expect(parseLayoutJson(JSON.stringify(withScale)).widgets[0].binding?.scale).toBe(0.001);
  });

  it('rejects a non-positive scale', () => {
    const bad = baseDoc();
    bad.widgets[0].binding = { ...pvBinding, scale: -1 };
    expect(() => parseLayoutJson(JSON.stringify(bad))).toThrow(LayoutImportError);
  });

  it('migrates a legacy free-text node binding to a demo binding', () => {
    const doc = baseDoc();
    doc.widgets[0] = {
      id: 'pf1',
      type: 'power-flow',
      col: 1,
      row: 1,
      colSpan: 8,
      rowSpan: 4,
      label: 'POWER FLOW',
      color: 'primary',
      nodes: [
        {
          id: 'n1',
          label: 'SOLAR',
          kind: 'solar',
          value: 4800,
          state: 'active',
          x: 0.1,
          y: 0.1,
          // Legacy Phase 3/5 shape: a plain string.
          binding: 'sensor.solar_power' as unknown as WidgetBinding,
        },
      ],
      edges: [],
    } as LayoutDocument['widgets'][0];
    const parsed = parseLayoutJson(JSON.stringify(doc));
    const node = (parsed.widgets[0] as { nodes: { binding?: unknown }[] }).nodes[0];
    expect(node.binding).toEqual({ source: 'demo', path: 'sensor.solar_power' });
  });
});

describe('binding exporters', () => {
  it('emits data-binding on a bound readout, and none when unbound', () => {
    const html = exportToStandaloneHtml(baseDoc());
    expect(html).toContain('data-binding="{&quot;source&quot;:&quot;opensolarpi&quot;');
    expect(html).toContain('totals.pv_power_w');
    const unbound = baseDoc();
    delete unbound.widgets[0].binding;
    expect(exportToStandaloneHtml(unbound)).not.toContain('data-binding');
  });

  it('exports a Home Assistant binding as entity, others as comments', () => {
    const doc = baseDoc();
    doc.widgets[0].binding = { source: 'home-assistant', path: 'sensor.solar_power' };
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('entity: sensor.solar_power');

    const osp = exportToLcardsYaml(baseDoc());
    expect(osp).toContain('# binding: opensolarpi:totals.pv_power_w');
    expect(osp).not.toContain('entity: totals.pv_power_w');
  });

  it('exports power-flow node bindings the same way', () => {
    const doc = baseDoc();
    doc.widgets[0] = {
      id: 'pf1',
      type: 'power-flow',
      col: 1,
      row: 1,
      colSpan: 8,
      rowSpan: 4,
      label: 'POWER FLOW',
      color: 'primary',
      nodes: [
        {
          id: 'n1',
          label: 'SOLAR',
          kind: 'solar',
          value: 4800,
          state: 'active',
          x: 0.1,
          y: 0.1,
          binding: { source: 'home-assistant', path: 'sensor.solar_power' },
        },
        {
          id: 'n2',
          label: 'HOME',
          kind: 'home',
          value: 1200,
          state: 'active',
          x: 0.7,
          y: 0.1,
          binding: { source: 'opensolarpi', path: 'totals.load_power_w' },
        },
      ],
      edges: [{ from: 'n1', to: 'n2' }],
    } as LayoutDocument['widgets'][0];
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('entity: sensor.solar_power');
    expect(yaml).toContain('# binding: opensolarpi:totals.load_power_w');
  });
});
