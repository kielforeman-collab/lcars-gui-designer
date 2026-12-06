import { describe, expect, it } from 'vitest';
import type { LayoutDocument, LcarsWidget } from '../types/lcars';
import {
  ALERT_BARS,
  ALERT_CONDITIONS,
  ALERT_CONDITION_PRESETS,
  ALERT_LEAD_PCT,
  ALERT_SHIELD_PATH,
  ALERT_SWEEP_MS,
  ALERT_TEXT_ZONES,
  ALERT_TRAIL_OPACITY,
  ALERT_VIEWBOX_H,
  ALERT_VIEWBOX_W,
  alertBarDelayMs,
  alertCycleMs,
  alertSvgInner,
  alertSvgSize,
  alertTextCentre,
  alertTextFontUnits,
  alertTrailColor,
} from './alertSymbol';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';
import { LCARS_THEMES } from '../data/themes';

/**
 * Alert-symbol checks (borrowed from LCARdS — see src/utils/alertSymbol.ts):
 * the shield geometry, the 12 bars, the condition presets, the sweep
 * stagger, the text fit, the schema round trip, and the HTML/YAML
 * exports carrying the symbol.
 */

function alertDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Alert test',
      columns: 12,
      rows: 10,
      rowHeight: 44,
      gap: 6,
      themeId: 'picard',
    },
    widgets: [
      {
        id: 'w-alert',
        type: 'alert-symbol',
        col: 1,
        row: 1,
        colSpan: 3,
        rowSpan: 3,
        label: 'ALERT',
        color: 'alert',
        alertCondition: 'red',
        alertText: 'ALERT',
        subText: 'CONDITION: RED',
      } as LcarsWidget,
    ],
  };
}

describe('Alert shield geometry (LCARdS)', () => {
  it('viewBox is 100 x 73.49', () => {
    expect(ALERT_VIEWBOX_W).toBe(100);
    expect(ALERT_VIEWBOX_H).toBe(73.49);
  });

  it('shield path is four evenodd subpaths inside the viewBox', () => {
    expect(ALERT_SHIELD_PATH).toContain('M30.40 0');
    expect(ALERT_SHIELD_PATH).toContain('M1.08 28.36');
    expect(ALERT_SHIELD_PATH).toContain('M9.29 60.03');
    expect(ALERT_SHIELD_PATH).toContain('M98.67 44.90');
  });

  it('has exactly twelve bars, six per cap, in order', () => {
    expect(ALERT_BARS).toHaveLength(12);
    expect(ALERT_BARS.map((b) => b.id)).toEqual(
      Array.from({ length: 12 }, (_, i) => `bar-${i + 1}`),
    );
    for (const bar of ALERT_BARS) {
      expect(bar.y2).toBeGreaterThan(bar.y1);
      expect(bar.y1).toBeGreaterThanOrEqual(0);
      expect(bar.y2).toBeLessThanOrEqual(ALERT_VIEWBOX_H);
    }
    // Top cap bars sit above the cavity, bottom cap bars below it.
    for (let i = 0; i < 6; i++) {
      expect(ALERT_BARS[i].y2).toBeLessThan(ALERT_TEXT_ZONES.alertLine.y);
    }
    for (let i = 6; i < 12; i++) {
      expect(ALERT_BARS[i].y1).toBeGreaterThan(
        ALERT_TEXT_ZONES.subLine.y + ALERT_TEXT_ZONES.subLine.height,
      );
    }
  });

  it('text zones sit inside the centre cavity, in order', () => {
    const { alertLine, subLine } = ALERT_TEXT_ZONES;
    expect(alertLine.y + alertLine.height).toBeCloseTo(subLine.y, 5);
    expect(alertLine.x).toBe(15.1);
    expect(subLine.x).toBe(15.1);
    expect(alertLine.width).toBe(69.67);
    const alertCentre = alertTextCentre('alertLine');
    // Zone x 15.10–84.77: centre 49.94, not quite 50 — the LCARdS
    // cavity is 0.13 off-centre (the right slab is wider).
    expect(alertCentre.x).toBeCloseTo(49.94, 1);
    expect(alertCentre.y).toBeCloseTo(31.76, 1);
  });
});

describe('Alert condition presets (LCARdS)', () => {
  it('has all six conditions', () => {
    expect([...ALERT_CONDITIONS].sort()).toEqual(
      ['black', 'blue', 'gray', 'green', 'red', 'yellow'].sort(),
    );
    for (const c of ALERT_CONDITIONS) {
      expect(ALERT_CONDITION_PRESETS[c]).toBeTruthy();
    }
  });

  it('red defaults to ALERT / CONDITION: RED with the LCARdS colours', () => {
    const red = ALERT_CONDITION_PRESETS.red;
    expect(red.alertText).toBe('ALERT');
    expect(red.subText).toBe('CONDITION: RED');
    expect(red.trail).toBe('#cc0000');
    expect(red.lead).toBe('#ffb399');
  });

  it('every condition has distinct trail colours and matching sub text', () => {
    const trails = new Set(
      ALERT_CONDITIONS.map((c) => ALERT_CONDITION_PRESETS[c].trail),
    );
    expect(trails.size).toBe(ALERT_CONDITIONS.length);
    for (const c of ALERT_CONDITIONS) {
      expect(ALERT_CONDITION_PRESETS[c].subText).toBe(
        `CONDITION: ${c.toUpperCase()}`,
      );
    }
  });

  it('red follows the theme alert token; other conditions are fixed LCARS hexes', () => {
    const picard = LCARS_THEMES.picard;
    expect(alertTrailColor('red', picard)).toBe(picard.colors.alert);
    expect(alertTrailColor('yellow', picard)).toBe('#ffcc00');
    expect(alertTrailColor('blue', picard)).toBe('#0000ff');
    expect(alertTrailColor(undefined, picard)).toBe(picard.colors.alert);
  });
});

describe('Alert sweep timing', () => {
  it('cycle is 2000 ms at speed 1 and scales inversely with speed', () => {
    expect(ALERT_SWEEP_MS).toBe(2000);
    expect(alertCycleMs(undefined)).toBe(2000);
    expect(alertCycleMs(1)).toBe(2000);
    expect(alertCycleMs(2)).toBe(1000);
    expect(alertCycleMs(0.25)).toBe(8000);
  });

  it('top cap sweeps down from bar-1, bottom cap sweeps up from bar-12', () => {
    const cycle = 2000;
    expect(alertBarDelayMs(0, cycle)).toBe(0);
    expect(alertBarDelayMs(11, cycle)).toBe(0);
    // Delays grow toward the centre from both ends.
    for (let i = 1; i < 6; i++) {
      expect(alertBarDelayMs(i, cycle)).toBeGreaterThan(
        alertBarDelayMs(i - 1, cycle),
      );
    }
    for (let i = 10; i >= 6; i--) {
      expect(alertBarDelayMs(i, cycle)).toBeGreaterThan(
        alertBarDelayMs(i + 1, cycle),
      );
    }
    // The sweep spans just under half the loop.
    expect(alertBarDelayMs(5, cycle)).toBeLessThan(cycle / 2);
    expect(alertBarDelayMs(6, cycle)).toBeLessThan(cycle / 2);
  });

  it('delays scale with the cycle', () => {
    expect(alertBarDelayMs(5, 1000)).toBe(alertBarDelayMs(5, 2000) / 2);
  });

  it('keyframe constants match the LCARdS stagger-flash', () => {
    expect(ALERT_LEAD_PCT).toBe(20);
    expect(ALERT_TRAIL_OPACITY).toBe(0.25);
  });
});

describe('Alert text fit', () => {
  it('fits the zone: short text at the requested size, long text shrunk', () => {
    const full = alertTextFontUnits('ALERT', 'alertLine', 16, 300);
    expect(full).toBeGreaterThan(0);
    expect(full).toBeLessThanOrEqual(13 * 0.85);
    const long = alertTextFontUnits(
      'CONDITION: YELLOW',
      'subLine',
      14,
      300,
    );
    expect(long).toBeLessThan(full);
    expect(long).toBeGreaterThanOrEqual(1);
  });

  it('symbol keeps its 100:73.49 aspect inside the cell', () => {
    const { width, height } = alertSvgSize(300, 300, 0);
    expect(width).toBe(300);
    expect(height).toBeCloseTo(300 * (73.49 / 100), 1);
    const tall = alertSvgSize(300, 100, 0);
    expect(tall.height).toBeLessThanOrEqual(100);
    expect(tall.width).toBeCloseTo(tall.height * (100 / 73.49), 1);
  });
});

describe('Alert symbol schema + exports', () => {
  it('parses as a v2 widget and rejects a bad speed', () => {
    const parsed = parseLayoutJson(JSON.stringify(alertDoc()));
    expect(parsed.widgets[0].type).toBe('alert-symbol');
    expect(parsed.widgets[0].alertCondition).toBe('red');
    const bad = alertDoc();
    (bad.widgets[0] as LcarsWidget).alertSpeed = 5;
    expect(() => parseLayoutJson(JSON.stringify(bad))).toThrow();
  });

  it('HTML export carries the shield, the sweep keyframes and the texts', () => {
    const html = exportToStandaloneHtml(alertDoc());
    expect(html).toContain('lcars-alert-bar-sweep');
    expect(html).toContain('M30.40 0');
    expect(html).toContain('CONDITION: RED');
    expect(html).toContain('class="lcars-alert-bar"');
    // All twelve bars, with the per-bar CSS variables.
    expect((html.match(/lcars-alert-bar/g) ?? []).length).toBeGreaterThanOrEqual(12);
    expect(html).toContain('--alert-lead:#ffb399');
  });

  it('static HTML export (animated off) has no sweep class', () => {
    const doc = alertDoc();
    (doc.widgets[0] as LcarsWidget).animated = false;
    const html = exportToStandaloneHtml(doc);
    expect(html).not.toContain('class="lcars-alert-bar"');
    expect(html).toContain('CONDITION: RED');
  });

  it('alertSvgInner renders twelve lines plus two text elements', () => {
    const inner = alertSvgInner({
      trail: '#cc0000',
      lead: '#ffb399',
      cycleMs: 2000,
      animated: true,
      alertText: 'ALERT',
      subText: 'CONDITION: RED',
      alertFontUnits: 10,
      subFontUnits: 7,
    });
    expect((inner.match(/<line /g) ?? []).length).toBe(12);
    expect((inner.match(/<text /g) ?? []).length).toBe(2);
    expect(inner).toContain('--alert-delay:0ms');
  });

  it('YAML export maps onto the LCARdS alert component', () => {
    const yaml = exportToLcardsYaml(alertDoc());
    expect(yaml).toContain('component: alert');
    expect(yaml).toContain('condition: condition_red');
    expect(yaml).toContain('alert_text: "ALERT"');
    expect(yaml).toContain('sub_text: "CONDITION: RED"');
  });
});
