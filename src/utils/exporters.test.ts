import { describe, expect, it } from 'vitest';
import type { LayoutDocument } from '../types/lcars';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';

function makeDoc(overrides: Partial<LayoutDocument> = {}): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Bridge "Alpha"\nDeck 1',
      columns: 12,
      rows: 8,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [
      {
        id: 'w-1',
        type: 'hero-readout',
        col: 1,
        row: 1,
        colSpan: 4,
        rowSpan: 2,
        label: 'Battery "Main"\\Bank',
        unit: '%\nSoC',
        sublabel: 'CHARGING "FAST"',
        value: 84,
        color: 'primary',
      },
      {
        id: 'w-2',
        type: 'emblem',
        col: 5,
        row: 1,
        colSpan: 3,
        rowSpan: 2,
        label: 'STARFLEET',
        color: 'secondary',
      },
    ],
    ...overrides,
  };
}

describe('exporters quick-win regressions', () => {
  it('escapes quotes, backslashes, and newlines in exportToLcardsYaml', () => {
    const yaml = exportToLcardsYaml(makeDoc());
    expect(yaml).toContain('title: "Bridge \\"Alpha\\"\\nDeck 1"');
    expect(yaml).toContain('name: "Battery \\"Main\\"\\\\Bank"');
    expect(yaml).toContain('unit: "%\\nSoC"');
    expect(yaml).toContain('direction: "CHARGING \\"FAST\\""');
  });

  it('uses assetUrl/starfleetEmblemUrl for emblem fallback in HTML export', () => {
    const html = exportToStandaloneHtml(makeDoc());
    expect(html).toContain('data:image/svg+xml');
    expect(html).not.toContain('aistudio');
  });
});
