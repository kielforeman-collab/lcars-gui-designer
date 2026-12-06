import { describe, expect, it } from 'vitest';
import { WIDGET_CATALOG } from '../data/catalog';
import type { LayoutDocument, LcarsWidget } from '../types/lcars';
import { parseLayoutJson } from './layoutSchema';
import {
  OPENSOLARPI_RENDER_HINTS,
  exportToOpenSolarPi,
  getOpenSolarPiRenderHint,
  getOpenSolarPiWarnings,
  summarizeOpenSolarPiExport,
} from './openSolarPiExport';

/** PWA components that actually exist in opensolarpi/web/src/lib/components/. */
const REAL_PWA_COMPONENTS = new Set(['PowerFlow', 'UplotChart']);

function widget(overrides: Partial<LcarsWidget> & { type: LcarsWidget['type'] }): LcarsWidget {
  return {
    id: `w-${overrides.type}`,
    col: 1,
    row: 1,
    colSpan: 2,
    rowSpan: 2,
    label: overrides.type.toUpperCase(),
    color: 'primary',
    ...overrides,
  };
}

function testDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Phase 8 test',
      columns: 12,
      rows: 10,
      rowHeight: 48,
      gap: 6,
      themeId: 'picard',
    },
    widgets: [
      widget({ type: 'power-flow' }),
      widget({ type: 'readout' }),
      widget({ type: 'elbow' }),
      widget({ type: 'line-chart' }),
      widget({ type: 'readout', id: 'w-hidden-readout', hidden: true }),
    ],
  };
}

describe('OpenSolarPi render hints', () => {
  it('covers every widget type in the catalog, plus group (not in the palette)', () => {
    // 'group' is deliberately absent from the palette (an empty group
    // has no size — groups are made from a multi-select), so the hint
    // table covers one more type than the catalog lists. The count
    // locks the union: adding a WidgetType must add a hint here too.
    const catalogTypes = new Set(WIDGET_CATALOG.map((item) => item.type));
    const hintedTypes = new Set(Object.keys(OPENSOLARPI_RENDER_HINTS));
    for (const type of catalogTypes) {
      expect(hintedTypes.has(type)).toBe(true);
    }
    expect(hintedTypes.has('group')).toBe(true);
    expect(hintedTypes.size).toBe(33);
  });

  it('only names PWA components that actually exist', () => {
    const namedComponents = Object.values(OPENSOLARPI_RENDER_HINTS)
      .filter((h) => h.kind === 'component')
      .map((h) => (h.kind === 'component' ? h.component : ''));
    for (const component of namedComponents) {
      expect(REAL_PWA_COMPONENTS.has(component)).toBe(true);
    }
    // The plan's §6.2 examples do not exist in the PWA and must never
    // be named as the rendering component.
    expect(namedComponents).not.toContain('MetricCard');
    expect(namedComponents).not.toContain('PowerFlowDiagram');
    expect(new Set(namedComponents)).toEqual(new Set(['PowerFlow', 'UplotChart']));
  });

  it('maps the power-flow family to the real PowerFlow view', () => {
    expect(getOpenSolarPiRenderHint('power-flow')).toEqual({
      kind: 'component',
      target: 'pwa',
      component: 'PowerFlow',
      note: expect.any(String),
    });
    expect(getOpenSolarPiRenderHint('power-node').kind).toBe('component');
    expect(getOpenSolarPiRenderHint('flow-line').kind).toBe('component');
    expect(getOpenSolarPiRenderHint('line-chart')).toMatchObject({
      kind: 'component',
      component: 'UplotChart',
    });
  });

  it('treats frame chrome as mapped, not as a warning', () => {
    for (const type of ['elbow', 'bar', 'text-bar', 'bar-panel', 'cap', 'emblem', 'group'] as const) {
      expect(getOpenSolarPiRenderHint(type).kind).toBe('chrome');
    }
  });
});

describe('exportToOpenSolarPi', () => {
  it('stamps the target marker and a renderHint on every shipped widget', () => {
    const exported = exportToOpenSolarPi(testDoc());
    expect(exported.version).toBe(2);
    expect(exported.target).toBe('opensolarpi');
    expect(exported.widgets).toHaveLength(4);
    for (const w of exported.widgets) {
      expect(w.renderHint).toBeDefined();
      expect(w.renderHint).toEqual(getOpenSolarPiRenderHint(w.type));
    }
  });

  it('omits hidden widgets, like the HTML/YAML exports', () => {
    const exported = exportToOpenSolarPi(testDoc());
    expect(exported.widgets.map((w) => w.id)).not.toContain('w-hidden-readout');
  });

  it('does not mutate the input document', () => {
    const doc = testDoc();
    exportToOpenSolarPi(doc);
    expect(doc.target).toBeUndefined();
    expect(doc.widgets.every((w) => w.renderHint === undefined)).toBe(true);
    expect(doc.widgets).toHaveLength(5);
  });

  it('round-trips through the v2 schema with target and hints intact', () => {
    const exported = exportToOpenSolarPi(testDoc());
    const reparsed = parseLayoutJson(JSON.stringify(exported));
    expect(reparsed.target).toBe('opensolarpi');
    expect(reparsed.widgets.find((w) => w.type === 'power-flow')?.renderHint).toEqual({
      kind: 'component',
      target: 'pwa',
      component: 'PowerFlow',
      note: expect.any(String),
    });
  });
});

describe('OpenSolarPi warnings', () => {
  it('lists only the unmapped widgets that actually ship', () => {
    const warnings = getOpenSolarPiWarnings(testDoc());
    expect(warnings).toHaveLength(1);
    expect(warnings[0]).toMatchObject({
      widgetId: 'w-readout',
      widgetType: 'readout',
      reason: expect.stringContaining('MetricCard'),
    });
  });

  it('is empty when every shipped widget maps or is chrome', () => {
    const doc = testDoc();
    doc.widgets = doc.widgets.filter((w) => w.type === 'power-flow' || w.type === 'elbow');
    expect(getOpenSolarPiWarnings(doc)).toHaveLength(0);
  });

  it('summarizes mapped / chrome / unmapped counts', () => {
    expect(summarizeOpenSolarPiExport(testDoc())).toEqual({
      total: 4,
      mapped: 2,
      chrome: 1,
      unmapped: 1,
    });
  });
});
