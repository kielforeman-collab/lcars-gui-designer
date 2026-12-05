import { describe, expect, it } from 'vitest';
import { createCustomTheme, LCARS_THEMES } from '../data/themes';
import type { LayoutDocument } from '../types/lcars';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';

/**
 * Phase 4 schema + export checks (§4.3–§4.5): the new widget editing
 * fields, the custom theme on the document, and the hidden-widget rule
 * (JSON keeps them, HTML/YAML omit them).
 */

function baseDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Phase 4 Test',
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [
      {
        id: 'w1',
        type: 'bar',
        col: 1,
        row: 1,
        colSpan: 4,
        rowSpan: 1,
        label: 'VISIBLE',
        color: 'primary',
      },
      {
        id: 'w2',
        type: 'bar',
        col: 1,
        row: 2,
        colSpan: 4,
        rowSpan: 1,
        label: 'HIDDEN ONE',
        color: 'secondary',
        hidden: true,
      },
    ],
  };
}

describe('Phase 4 widget fields', () => {
  it('accepts locked / hidden / padding / opacity', () => {
    const doc = baseDoc();
    doc.widgets[0].locked = true;
    doc.widgets[0].padding = 8;
    doc.widgets[0].opacity = 0.5;
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.widgets[0].locked).toBe(true);
    expect(parsed.widgets[0].padding).toBe(8);
    expect(parsed.widgets[0].opacity).toBe(0.5);
  });

  it('rejects out-of-range padding and opacity', () => {
    const tooMuchPadding = baseDoc();
    tooMuchPadding.widgets[0].padding = 65;
    expect(() => parseLayoutJson(JSON.stringify(tooMuchPadding))).toThrow(LayoutImportError);

    const invisible = baseDoc();
    invisible.widgets[0].opacity = 0;
    expect(() => parseLayoutJson(JSON.stringify(invisible))).toThrow(LayoutImportError);
  });

  it('accepts snapToGrid on the canvas config', () => {
    const doc = baseDoc();
    doc.config.snapToGrid = false;
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.config.snapToGrid).toBe(false);
  });
});

describe('Phase 4 custom theme (§4.5)', () => {
  it('accepts a custom theme on the document with themeId "custom"', () => {
    const doc = baseDoc();
    doc.config.customTheme = createCustomTheme(LCARS_THEMES.picard, 'My Picard');
    doc.config.themeId = 'custom';
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.config.themeId).toBe('custom');
    expect(parsed.config.customTheme?.name).toBe('My Picard');
    expect(parsed.config.customTheme?.colors.primary).toBe(
      LCARS_THEMES.picard.colors.primary,
    );
  });

  it('rejects a custom theme with a non-hex token', () => {
    const doc = baseDoc();
    doc.config.customTheme = createCustomTheme(LCARS_THEMES.classic, 'Bad');
    doc.config.customTheme.colors.primary = 'orange';
    doc.config.themeId = 'custom';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });

  it('rejects a custom theme missing a token', () => {
    const doc = baseDoc();
    const custom = createCustomTheme(LCARS_THEMES.classic, 'Missing');
    delete (custom.colors as Record<string, string>).ice;
    doc.config.customTheme = custom;
    doc.config.themeId = 'custom';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });
});

describe('Phase 4 hidden-widget export rule (§4.3)', () => {
  it('HTML and YAML omit hidden widgets', () => {
    const doc = baseDoc();
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('VISIBLE');
    expect(html).not.toContain('HIDDEN ONE');
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('VISIBLE');
    expect(yaml).not.toContain('HIDDEN ONE');
  });

  it('the JSON document keeps hidden widgets', () => {
    const doc = baseDoc();
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.widgets).toHaveLength(2);
    expect(parsed.widgets[1].hidden).toBe(true);
  });

  it('padding and opacity land in the HTML export', () => {
    const doc = baseDoc();
    doc.widgets[0].padding = 8;
    doc.widgets[0].opacity = 0.5;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('padding:8px');
    expect(html).toContain('opacity:0.5');
  });
});
