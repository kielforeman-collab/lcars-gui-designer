import { describe, expect, it } from 'vitest';
import {
  CANVAS_PRESETS,
  applyCanvasPreset,
  computeCanvasPixelSize,
  contrastRatio,
  detectCanvasPreset,
  fitsViewport,
  getLayoutReadabilityIssues,
  getThemeContrastIssues,
  getTypeScale,
  getTypeSteps,
  getWidgetReadabilityIssues,
  resolveTypography,
  zoneFillFontSize,
} from './typography';
import { LCARS_THEMES } from '../data/themes';
import { WIDGET_CATALOG } from '../data/catalog';
import type { CanvasConfig, LcarsWidget } from '../types/lcars';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';

function widget(overrides: Partial<LcarsWidget>): LcarsWidget {
  return {
    id: 'w1',
    type: 'readout',
    col: 1,
    row: 1,
    colSpan: 2,
    rowSpan: 1,
    label: 'TEST',
    color: 'primary',
    ...overrides,
  } as LcarsWidget;
}

const baseConfig: CanvasConfig = {
  title: 'Test',
  columns: 10,
  rows: 6,
  rowHeight: 56,
  gap: 8,
  themeId: 'classic',
};

describe('type scale (§4.1)', () => {
  it('defaults reproduce the plan table at ratio 1.25', () => {
    const steps = getTypeSteps(getTypeScale(baseConfig));
    expect(steps).toEqual({
      caption: 12,
      label: 14,
      body: 16,
      title: 20,
      heading: 25,
      display: 31,
      hero: 39,
    });
  });

  it('ratio 1.2 gives the denser steps with role minimums clamped', () => {
    const steps = getTypeSteps({ base: 16, ratio: 1.2 });
    expect(steps).toEqual({
      caption: 12,
      label: 14,
      body: 16,
      title: 19,
      heading: 23,
      display: 28,
      hero: 33,
    });
  });

  it('getTypeScale falls back to the 1.25 default when unset', () => {
    expect(getTypeScale({} as CanvasConfig)).toEqual({ base: 16, ratio: 1.25 });
  });
});

describe('resolveTypography', () => {
  it('bare widgets keep today\'s per-type sizes (existing layouts unchanged)', () => {
    // Readout today: value 30, label 12, sublabel 10.
    const t = resolveTypography(widget({}));
    expect(t.value).toBe(30);
    expect(t.label).toBe(12);
    expect(t.sublabel).toBe(10);
  });

  it('uses the per-type value default (readout 30px, clock 30px)', () => {
    expect(resolveTypography(widget({ type: 'readout' })).value).toBe(30);
    expect(resolveTypography(widget({ type: 'clock' })).value).toBe(30);
  });

  it('explicit per-widget sizes win over defaults', () => {
    const t = resolveTypography(widget({ fontSize: 48, labelSize: 20, sublabelSize: 11 }));
    expect(t.value).toBe(48);
    expect(t.label).toBe(20);
    expect(t.sublabel).toBe(11);
  });

  it('passes line height / weight / letter spacing through', () => {
    const t = resolveTypography(
      widget({ lineHeight: 1.4, fontWeight: 600, letterSpacing: 2 })
    );
    expect(t.lineHeight).toBe(1.4);
    expect(t.fontWeight).toBe(600);
    expect(t.letterSpacing).toBe(2);
  });

  it('new widgets from the catalog get the 16px label default (Kiel decision)', () => {
    const readout = WIDGET_CATALOG.find((c) => c.type === 'readout')!;
    const w = readout.createDefault('new-1', 1, 1);
    expect(w.labelSize).toBe(16);
    expect(w.sublabelSize).toBe(14);
    expect(resolveTypography(w).label).toBe(16);
    // Every catalog type ships new widgets at or above the floors.
    for (const item of WIDGET_CATALOG) {
      const created = item.createDefault(`new-${item.type}`, 1, 1);
      const t = resolveTypography(created);
      expect(t.value, `${item.type} value`).toBeGreaterThanOrEqual(16);
      expect(t.label, `${item.type} label`).toBeGreaterThanOrEqual(16);
      expect(t.sublabel, `${item.type} sublabel`).toBeGreaterThanOrEqual(14);
      expect(getWidgetReadabilityIssues(created), `${item.type} issues`).toEqual([]);
    }
  });
});

describe('readability warnings (Kiel decision: warnings only, no hard minimum)', () => {
  it('no warning when every role is at its floor', () => {
    expect(
      getWidgetReadabilityIssues(widget({ fontSize: 16, labelSize: 16, sublabelSize: 14 }))
    ).toEqual([]);
  });

  it('warns below 16px (below-recommended)', () => {
    const issues = getWidgetReadabilityIssues(
      widget({ fontSize: 16, labelSize: 14, sublabelSize: 14 })
    );
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe('below-recommended');
    expect(issues[0].role).toBe('label');
    expect(issues[0].size).toBe(14);
  });

  it('warns more strongly below 12px (below-minimum)', () => {
    const issues = getWidgetReadabilityIssues(
      widget({ fontSize: 16, labelSize: 8, sublabelSize: 14 })
    );
    expect(issues).toHaveLength(1);
    expect(issues[0].severity).toBe('below-minimum');
  });

  it('does not block or clamp sizes below 12px — the value stays as set', () => {
    const t = resolveTypography(widget({ fontSize: 6, labelSize: 16, sublabelSize: 14 }));
    expect(t.value).toBe(6);
    const issues = getWidgetReadabilityIssues(
      widget({ fontSize: 6, labelSize: 16, sublabelSize: 14 })
    );
    expect(issues[0].severity).toBe('below-minimum');
  });

  it('sublabel floor is 14px, value floor is 16px', () => {
    expect(
      getWidgetReadabilityIssues(widget({ fontSize: 16, labelSize: 16, sublabelSize: 12 }))[0]
        .severity
    ).toBe('below-recommended');
    expect(
      getWidgetReadabilityIssues(widget({ fontSize: 15, labelSize: 16, sublabelSize: 14 }))[0]
        .role
    ).toBe('value');
  });

  it('layout report aggregates widget issues', () => {
    const issues = getLayoutReadabilityIssues([
      widget({ id: 'a', fontSize: 16, labelSize: 10, sublabelSize: 14, label: 'ALPHA' }),
      widget({ id: 'b', fontSize: 16, labelSize: 20, sublabelSize: 14, label: 'BRAVO' }),
    ]);
    expect(issues).toHaveLength(1);
    expect(issues[0].widgetLabel).toContain('ALPHA');
  });
});

describe('zone-fill sizing', () => {
  it('34px bar at 70% gives ~27.7px (cap-height ratio 0.86 for Antonio)', () => {
    expect(zoneFillFontSize(34, 70)).toBeCloseTo(27.7, 1);
  });

  it('clamps percent to 1–100', () => {
    expect(zoneFillFontSize(100, 200)).toBeCloseTo(116.3, 1);
    expect(zoneFillFontSize(100, 0)).toBeCloseTo(1.2, 1);
  });
});

describe('canvas presets (§4.2)', () => {
  it('Pi 10" preset fits 1024x600 at 12x10', () => {
    const preset = CANVAS_PRESETS.find((p) => p.id === 'pi-10')!;
    expect(preset.targetWidth).toBe(1024);
    expect(preset.targetHeight).toBe(600);
    const config = { ...baseConfig, ...applyCanvasPreset(preset) };
    expect(config.columns).toBe(12);
    expect(config.rows).toBe(10);
    expect(config.gap).toBe(6);
    expect(config.rowHeight).toBe(54);
    // 10 rows x 54px + 9 gaps x 6px = 594px, 6px short of 600 (integer rows).
    expect(computeCanvasPixelSize(config)).toEqual({ width: 1024, height: 594 });
    expect(fitsViewport(config).fits).toBe(true);
  });

  it('Pi 10.1" preset is 1280x800', () => {
    const preset = CANVAS_PRESETS.find((p) => p.id === 'pi-101')!;
    expect(preset.targetWidth).toBe(1280);
    expect(preset.targetHeight).toBe(800);
    const config = { ...baseConfig, ...applyCanvasPreset(preset) };
    expect(computeCanvasPixelSize(config)).toEqual({ width: 1280, height: 794 });
    expect(fitsViewport(config).fits).toBe(false); // wider than 1024x600
  });

  it('applyCanvasPreset round-trips through detectCanvasPreset', () => {
    for (const preset of CANVAS_PRESETS) {
      const config = { ...baseConfig, ...applyCanvasPreset(preset) };
      expect(detectCanvasPreset(config)).toBe(preset.id);
    }
  });

  it('editing the grid after a preset makes it Custom', () => {
    const config = { ...baseConfig, ...applyCanvasPreset(CANVAS_PRESETS[0]) };
    expect(detectCanvasPreset({ ...config, gap: 4 })).toBe('custom');
  });

  it('no target size means fluid width and Custom', () => {
    expect(detectCanvasPreset(baseConfig)).toBe('custom');
    expect(computeCanvasPixelSize(baseConfig).width).toBeNull();
  });
});

describe('WCAG contrast (§4.1)', () => {
  it('contrastRatio is 21:1 for black on white and 1:1 for identical colours', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21, 1);
    expect(contrastRatio('#FF9900', '#FF9900')).toBeCloseTo(1, 1);
  });

  it('reports the real failures per theme (Classic clean, Picard/Nemesis fail)', () => {
    // Classic passes WCAG AA for every text-on-block token.
    expect(getThemeContrastIssues(LCARS_THEMES.classic)).toEqual([]);
    // Picard: muted (#52596e) is 3.01:1 against black text.
    const picard = getThemeContrastIssues(LCARS_THEMES.picard);
    expect(picard.map((i) => i.token)).toEqual(['muted']);
    expect(picard[0].ratio).toBeCloseTo(3.01, 2);
    // Nemesis Blue: primary 4.41, muted 2.77, alert 4.30 — all below 4.5:1.
    const nemesis = getThemeContrastIssues(LCARS_THEMES['nemesis-blue']);
    expect(nemesis.map((i) => i.token).sort()).toEqual(['alert', 'muted', 'primary']);
  });
});

describe('v2 schema keeps accepting typography fields', () => {
  it('validates a widget with all typography fields', () => {
    const doc = {
      version: 2,
      config: { ...baseConfig, typeScale: { base: 16, ratio: 1.2 }, targetWidth: 1024, targetHeight: 600 },
      widgets: [
        {
          id: 'w1',
          type: 'readout',
          col: 1,
          row: 1,
          colSpan: 2,
          rowSpan: 1,
          label: 'TEST',
          color: 'primary',
          fontSize: 32,
          labelSize: 18,
          sublabelSize: 14,
          fontSizePercent: 70,
          stretch: 90,
          lineHeight: 1.2,
          fontWeight: 700,
          letterSpacing: 1,
        },
      ],
    };
    const result = parseLayoutJson(JSON.stringify(doc));
    expect(result.widgets[0].fontSize).toBe(32);
    expect(result.config.typeScale?.ratio).toBe(1.2);
    expect(result.config.targetWidth).toBe(1024);
  });

  it('rejects invalid typography values instead of silently accepting them', () => {
    const doc = {
      version: 2,
      config: baseConfig,
      widgets: [
        {
          id: 'w1',
          type: 'readout',
          col: 1,
          row: 1,
          colSpan: 2,
          rowSpan: 1,
          label: 'TEST',
          color: 'primary',
          fontSize: -4,
        },
      ],
    };
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });

  it('v1 layouts still migrate (Phase 0 path intact)', () => {
    const doc = {
      version: 1,
      config: { title: 'Old', columns: 12, rows: 10, rowHeight: 56, gap: 8, themeId: 'classic' },
      widgets: [
        {
          id: 'w1',
          type: 'readout',
          col: 1,
          row: 1,
          colSpan: 2,
          rowSpan: 1,
          label: 'OLD',
          color: 'primary',
        },
      ],
    };
    const result = parseLayoutJson(JSON.stringify(doc));
    expect(result.version).toBe(2);
    // Today's 12px readout label is preserved, not silently bumped to 16.
    expect(resolveTypography(result.widgets[0]).label).toBe(12);
  });
});
