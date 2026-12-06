import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../../src/data/templates';
import type { LayoutDocument } from '../../src/types/lcars';
import {
  addWidget,
  applyTemplate,
  duplicateWidget,
  exportLayout,
  listTemplates,
  listThemes,
  listWidgetTypes,
  moveWidget,
  removeWidget,
  resizeWidget,
  setCanvas,
  setTheme,
  updateWidget,
  validateLayout,
} from '../src/ops.js';

function freshDoc(): LayoutDocument {
  return JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as LayoutDocument;
}

describe('addWidget', () => {
  it('adds a widget at the first free slot and returns its id', () => {
    const doc = freshDoc();
    const before = doc.widgets.length;
    const { widget, warnings } = addWidget(doc, { type: 'button', label: 'MCP Button' });
    expect(doc.widgets.length).toBe(before + 1);
    expect(widget.label).toBe('MCP Button');
    expect(widget.id).toMatch(/^w-/);
    expect(warnings).toEqual([]);
  });

  it('places at an explicit cell and clamps off-canvas positions', () => {
    const doc = freshDoc();
    const { widget } = addWidget(doc, { type: 'readout', col: 999, row: 999 });
    // clampRect allows rows up to max(rows, 20) — the canvas grows.
    expect(widget.col).toBeLessThanOrEqual(doc.config.columns);
    expect(widget.row).toBeLessThanOrEqual(Math.max(doc.config.rows, 20));
  });

  it('rejects an unknown props field instead of silently dropping it', () => {
    const doc = freshDoc();
    expect(() =>
      addWidget(doc, { type: 'button', props: { typoField: 1 } }),
    ).toThrow(/Unknown widget field "typoField"/);
  });

  it('warns on overlap instead of rejecting the add', () => {
    const doc = freshDoc();
    const first = doc.widgets[0];
    const { warnings } = addWidget(doc, {
      type: 'cap',
      col: first.col,
      row: first.row,
      colSpan: first.colSpan,
      rowSpan: first.rowSpan,
    });
    expect(warnings.some((w) => w.code === 'overlap')).toBe(true);
    expect(doc.widgets.length).toBeGreaterThan(0);
  });
});

describe('updateWidget / move / resize', () => {
  it('patches label and typography sizes (warnings-only rule: no floor enforced)', () => {
    const doc = freshDoc();
    const target = doc.widgets.find((w) => w.type === 'button') ?? doc.widgets[0];
    const { widget } = updateWidget(doc, target.id, { label: 'Renamed', fontSize: 8 });
    expect(widget.label).toBe('Renamed');
    // 8 px is below the 12 px accessibility minimum — allowed, only warned.
    expect(widget.fontSize).toBe(8);
  });

  it('rejects changing the id and unknown fields', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    expect(() => updateWidget(doc, target.id, { id: 'other' })).toThrow(/cannot be changed/);
    expect(() => updateWidget(doc, target.id, { nope: 1 })).toThrow(/Unknown widget field/);
  });

  it('patches a structured data binding (Phase 6, §5.1)', () => {
    const doc = freshDoc();
    const target = doc.widgets.find((w) => w.type === 'readout') ?? doc.widgets[0];
    const { widget } = updateWidget(doc, target.id, {
      binding: { source: 'opensolarpi', path: 'totals.pv_power_w' },
    });
    expect(widget.binding).toEqual({ source: 'opensolarpi', path: 'totals.pv_power_w' });
  });

  it('patches flow-line endpoints and settings (mini-plan Phase 2)', () => {
    const doc = freshDoc();
    const { widget: line } = addWidget(doc, {
      type: 'flow-line',
      props: {
        flowLineFrom: doc.widgets[0].id,
        flowLineTo: doc.widgets[1].id,
        flowLineFromFace: 'right',
        flowLineToFace: 'left',
        flowLineWidthExtra: 2,
        flowLineDuration: 1.5,
        flowLineColor: 'info',
        flowLineAltColor: 'ice',
        flowLineAlternateColors: false,
        animated: true,
      },
    });
    expect(line.flowLineFrom).toBe(doc.widgets[0].id);
    expect(line.flowLineTo).toBe(doc.widgets[1].id);
    expect(line.flowLineFromFace).toBe('right');
    expect(line.flowLineWidthExtra).toBe(2);
    expect(line.flowLineDuration).toBe(1.5);
    expect(line.flowLineColor).toBe('info');
    expect(line.flowLineAltColor).toBe('ice');
    expect(line.flowLineAlternateColors).toBe(false);
    const { widget: moved } = updateWidget(doc, line.id, {
      flowLineToFace: 'top',
      flowLineWidthExtra: 0,
    });
    expect(moved.flowLineToFace).toBe('top');
    expect(moved.flowLineWidthExtra).toBe(0);
    expect(moved.flowLineFrom).toBe(doc.widgets[0].id);
  });

  it('refuses to edit a locked widget', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    target.locked = true;
    expect(() => updateWidget(doc, target.id, { label: 'x' })).toThrow(/locked/);
    expect(() => moveWidget(doc, target.id, 1, 1)).toThrow(/locked/);
  });

  it('clamps moves and reports the clamp', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const { widget, warnings } = moveWidget(doc, target.id, 999, 1);
    expect(widget.col).toBeLessThanOrEqual(doc.config.columns);
    expect(warnings.some((w) => w.code === 'clamped')).toBe(true);
  });

  it('resizes within the canvas', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const { widget } = resizeWidget(doc, target.id, 3, 2);
    expect(widget.colSpan).toBe(3);
    expect(widget.rowSpan).toBe(2);
  });

  it('patches sub-grid offsets, and a whole-cell move/resize keeps them', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const { widget } = updateWidget(doc, target.id, { colOff: 3, colSpanOff: 1 });
    expect(widget.colOff).toBe(3);
    expect(widget.colSpanOff).toBe(1);
    const moved = moveWidget(doc, target.id, 2, 1);
    expect(moved.widget.col).toBe(2);
    expect(moved.widget.colOff).toBe(3);
    const resized = resizeWidget(doc, target.id, 4, 2);
    expect(resized.widget.colSpan).toBe(4);
    expect(resized.widget.colSpanOff).toBe(1);
  });

  it('clamps a sub-grid offset patch to 0–7 eighths', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const { widget } = updateWidget(doc, target.id, { colOff: 9 });
    expect(widget.colOff).toBe(7);
  });
});

describe('removeWidget / duplicateWidget', () => {
  it('removes by id', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const before = doc.widgets.length;
    removeWidget(doc, target.id);
    expect(doc.widgets.length).toBe(before - 1);
    expect(doc.widgets.some((w) => w.id === target.id)).toBe(false);
  });

  it('duplicates with a new id and an offset slot', () => {
    const doc = freshDoc();
    const target = doc.widgets[0];
    const { widget } = duplicateWidget(doc, target.id);
    expect(widget.id).not.toBe(target.id);
    expect(widget.label).toBe(target.label);
    expect(widget.col !== target.col || widget.row !== target.row).toBe(true);
  });

  it('duplicating a power-flow widget regenerates nested node ids and remaps edges', () => {
    const doc = freshDoc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    if (!pf?.nodes || !pf.edges) {
      // The seed template has no power-flow widget; build one instead.
      const { widget } = addWidget(doc, { type: 'power-flow' });
      const copy = duplicateWidget(doc, widget.id).widget;
      expect(copy.nodes?.map((n) => n.id)).not.toEqual(
        widget.nodes?.map((n) => n.id),
      );
      return;
    }
    const { widget } = duplicateWidget(doc, pf.id);
    const oldIds = new Set(pf.nodes.map((n) => n.id));
    expect(widget.nodes?.every((n) => !oldIds.has(n.id))).toBe(true);
    for (const edge of widget.edges ?? []) {
      expect(widget.nodes?.some((n) => n.id === edge.from)).toBe(true);
      expect(widget.nodes?.some((n) => n.id === edge.to)).toBe(true);
    }
  });
});

describe('setTheme / setCanvas', () => {
  it('sets a built-in theme and clears a custom theme', () => {
    const doc = freshDoc();
    doc.config.themeId = 'custom';
    doc.config.customTheme = JSON.parse(
      JSON.stringify({
        id: 'custom-x',
        name: 'X',
        era: 'Custom theme',
        background: '#000000',
        textOnDark: '#FFFFFF',
        textOnBlock: '#000000',
        defaultSound: 'beep1',
        colors: {
          primary: '#FF9900',
          secondary: '#FFCC66',
          accent: '#FF6753',
          info: '#3399FF',
          highlight: '#FFCC00',
          muted: '#886622',
          ice: '#99CCFF',
          alert: '#FF0000',
        },
        colorLabels: {
          primary: 'Primary',
          secondary: 'Secondary',
          accent: 'Accent',
          info: 'Info',
          highlight: 'Highlight',
          muted: 'Muted',
          ice: 'Ice',
          alert: 'Alert',
        },
      }),
    );
    const result = setTheme(doc, { themeId: 'voyager' });
    expect(result.themeId).toBe('voyager');
    expect(doc.config.customTheme).toBeUndefined();
  });

  it('rejects an unknown theme id', () => {
    const doc = freshDoc();
    expect(() => setTheme(doc, { themeId: 'not-a-theme' })).toThrow(/Unknown theme/);
  });

  it('applies a custom theme object through the Studio parser', () => {
    const doc = freshDoc();
    const result = setTheme(doc, {
      customTheme: {
        id: 'custom-mcp',
        name: 'MCP Custom',
        era: 'Custom theme',
        background: '#000000',
        textOnDark: '#FFFFFF',
        textOnBlock: '#000000',
        defaultSound: 'beep1',
        colors: {
          primary: '#FF9900',
          secondary: '#FFCC66',
          accent: '#FF6753',
          info: '#3399FF',
          highlight: '#FFCC00',
          muted: '#886622',
          ice: '#99CCFF',
          alert: '#FF0000',
        },
        colorLabels: {
          primary: 'Primary',
          secondary: 'Secondary',
          accent: 'Accent',
          info: 'Info',
          highlight: 'Highlight',
          muted: 'Muted',
          ice: 'Ice',
          alert: 'Alert',
        },
      },
    });
    expect(result.themeId).toBe('custom');
    expect(doc.config.customTheme?.name).toBe('MCP Custom');
  });

  it('applies a canvas preset and direct canvas fields', () => {
    const doc = freshDoc();
    const { config } = setCanvas(doc, { preset: 'pi-10' });
    expect(config.targetWidth).toBe(1024);
    expect(config.targetHeight).toBe(600);
    setCanvas(doc, { title: 'MCP Canvas', gap: 4 });
    expect(doc.config.title).toBe('MCP Canvas');
    expect(doc.config.gap).toBe(4);
    expect(() => setCanvas(doc, { preset: 'nope' })).toThrow(/Unknown canvas preset/);
  });
});

describe('validateLayout / exportLayout / templates / themes', () => {
  it('validates the seed layout clean of schema issues', () => {
    const result = validateLayout(freshDoc());
    expect(result.valid).toBe(true);
    expect(result.schemaIssues).toEqual([]);
    expect(result.widgetCount).toBeGreaterThan(0);
  });

  it('flags a below-minimum font size as a readability issue, not a schema error', () => {
    const doc = freshDoc();
    const target = doc.widgets.find((w) => w.type === 'button') ?? doc.widgets[0];
    // A button renders label/sublabel roles; fontSize is the *value* role,
    // which buttons don't render — so shrink the label to trigger the flag.
    target.labelSize = 8;
    const result = validateLayout(doc);
    expect(result.valid).toBe(true);
    expect(
      result.readabilityIssues.some(
        (i) =>
          i.widgetId === target.id &&
          i.role === 'label' &&
          i.severity === 'below-minimum',
      ),
    ).toBe(true);
  });

  it('exports JSON, HTML, and YAML without silent drops', () => {
    const doc = freshDoc();
    const json = exportLayout(doc, 'json');
    expect(JSON.parse(json).config.title).toBe(doc.config.title);
    const html = exportLayout(doc, 'html');
    expect(html).toContain('<!DOCTYPE html>');
    expect(html).not.toContain('undefined');
    const yaml = exportLayout(doc, 'yaml');
    // The YAML export is an HA-LCARS dashboard: views/cards, not widgets.
    expect(yaml).toContain('views:');
    expect(yaml).toContain('cards:');
  });

  it('applies a template by id and rejects unknown ids', () => {
    const applied = applyTemplate('power-flow-dashboard');
    expect(applied.config.title).toBeTruthy();
    expect(applied.widgets.some((w) => w.type === 'power-flow')).toBe(true);
    expect(() => applyTemplate('nope')).toThrow(/Unknown template/);
  });

  it('lists templates, themes, and widget types', () => {
    expect(listTemplates().length).toBe(LAYOUT_TEMPLATES.length);
    expect(listThemes().some((t) => t.id === 'picard')).toBe(true);
    const types = listWidgetTypes();
    expect(types.some((t) => t.type === 'power-flow')).toBe(true);
    expect(types.some((t) => t.type === 'hero-readout')).toBe(true);
  });
});
