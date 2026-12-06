import { describe, expect, it } from 'vitest';
import type { LayoutDocument, LcarsWidget } from '../types/lcars';
import {
  ALERT_BAND_DASH_W,
  ALERT_BAND_GAP,
  ALERT_BAND_GROW_DEFAULT,
  ALERT_BAND_PITCH,
  alertBandGrow,
  alertBandStyle,
  bandCycleMs,
  bandDashDelayMs,
  bandDashHeight,
  bandDashHeightForWidget,
  bandEffectiveGrow,
  bandEmblemSize,
  bandLayout,
  bandSingleRowHeight,
} from './alertBand';
import { ALERT_VIEWBOX_H, ALERT_VIEWBOX_W } from './alertSymbol';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';

/**
 * Alert-band checks (borrowed from LCARdS — see src/utils/alertBand.ts):
 * the dash geometry (8 px dashes on a 20 px pitch, outward from the
 * emblem gap), the outward sweep timing, the grow clamp, the schema
 * round trip, and the HTML/YAML exports carrying the band.
 */

function bandDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Band test',
      columns: 12,
      rows: 10,
      rowHeight: 44,
      gap: 6,
      themeId: 'picard',
    },
    widgets: [
      {
        id: 'w-band',
        type: 'alert-symbol',
        col: 1,
        row: 1,
        colSpan: 12,
        rowSpan: 1,
        label: 'ALERT',
        color: 'alert',
        alertCondition: 'red',
        alertText: 'ALERT',
        subText: 'CONDITION: RED',
        alertDisplay: 'band',
        alertBandGrow: 2,
      } as LcarsWidget,
    ],
  };
}

/** Same band widget with the crawl style (fixed-height dashes). */
function crawlDoc(): LayoutDocument {
  const doc = bandDoc();
  (doc.widgets[0] as LcarsWidget).alertBandStyle = 'crawl';
  return doc;
}

describe('Alert band geometry (LCARdS)', () => {
  it('dash defaults are 8 px wide on a 20 px pitch', () => {
    expect(ALERT_BAND_DASH_W).toBe(8);
    expect(ALERT_BAND_GAP).toBe(12);
    expect(ALERT_BAND_PITCH).toBe(20);
  });

  it('lays dashes symmetrically, outward from the emblem gap', () => {
    // A 1024 px cell with a 100 px emblem: 8 px pad each side leaves
    // 454 px per side, i.e. 23 full dashes per side (446 − 20i ≥ 0
    // through i = 22).
    const { dashes, emblemX, dashesPerSide } = bandLayout(1024, 100);
    expect(emblemX).toBe(462);
    expect(dashesPerSide).toBe(23);
    expect(dashes).toHaveLength(46);
    const left = dashes.filter((d) => d.side === 'left');
    const right = dashes.filter((d) => d.side === 'right');
    expect(left).toHaveLength(23);
    expect(right).toHaveLength(23);
    // Nearest dash on each side sits one pad from the emblem.
    const nearestLeft = left.reduce((a, b) => (a.x > b.x ? a : b));
    const nearestRight = right.reduce((a, b) => (a.x < b.x ? a : b));
    expect(nearestLeft.x + ALERT_BAND_DASH_W).toBe(emblemX - 8);
    expect(nearestRight.x).toBe(emblemX + 100 + 8);
    // Every dash is 8 px wide on the 20 px pitch, in cell bounds.
    for (const d of dashes) {
      expect(d.x).toBeGreaterThanOrEqual(0);
      expect(d.x + ALERT_BAND_DASH_W).toBeLessThanOrEqual(1024);
    }
    const leftXs = left.map((d) => d.x).sort((a, b) => a - b);
    for (let i = 1; i < leftXs.length; i += 1) {
      expect(leftXs[i] - leftXs[i - 1]).toBe(ALERT_BAND_PITCH);
    }
    // No dash overlaps the emblem gap.
    for (const d of dashes) {
      expect(d.x + ALERT_BAND_DASH_W <= emblemX - 8 || d.x >= emblemX + 100 + 8).toBe(
        true,
      );
    }
    // indexFromEmblem is 0 at the emblem and grows outward.
    expect(left.find((d) => d.indexFromEmblem === 0)?.x).toBe(
      nearestLeft.x,
    );
    expect(right.find((d) => d.indexFromEmblem === 0)?.x).toBe(
      nearestRight.x,
    );
  });

  it('a cell too narrow for dashes shows the emblem alone', () => {
    const { dashes, dashesPerSide } = bandLayout(120, 100);
    expect(dashes).toHaveLength(0);
    expect(dashesPerSide).toBe(0);
    const tooNarrow = bandLayout(90, 100);
    expect(tooNarrow.dashes).toHaveLength(0);
    expect(tooNarrow.emblemX).toBe(0);
  });

  it('dash height is ~4× the old rule for one grid row (max 64 px)', () => {
    // The parameter is ONE row, not the band widget's height.
    // Tall rows: exactly 4× the old 16 px cap.
    expect(bandDashHeight(100)).toBe(64);
    expect(bandDashHeight(200)).toBe(64);
    // Short rows: the dash fills the row.
    expect(bandDashHeight(44)).toBe(44);
    expect(bandDashHeight(50)).toBe(50);
    expect(bandDashHeight(52)).toBe(52);
    expect(bandDashHeight(20)).toBe(20);
  });

  it('dash for a widget is one row tall, clamped to the drawing area', () => {
    // Kiel's 3-row band widget at rowHeight 44: the dash is 44 px —
    // exactly a 1-row pill button — not the 64 px the old
    // widget-height rule gave it.
    expect(bandDashHeightForWidget(44, 144)).toBe(44);
    expect(bandDashHeightForWidget(44, 118)).toBe(44);
    expect(bandDashHeightForWidget(50, 200)).toBe(50);
    expect(bandDashHeightForWidget(52, 200)).toBe(52);
    // A captioned 1-row band has less drawing area than a row: the
    // dash fills what is there instead of clipping out of its SVG.
    expect(bandDashHeightForWidget(44, 18)).toBe(18);
    // A tall row caps at 64 px, still clamped to the drawing area.
    expect(bandDashHeightForWidget(100, 50)).toBe(50);
  });

  it('single-row fallback divides the widget height by its span', () => {
    expect(bandSingleRowHeight(132, 3)).toBe(44);
    expect(bandSingleRowHeight(44, 1)).toBe(44);
    expect(bandSingleRowHeight(100, 0)).toBe(100);
  });

  it('new dash height is ~4× the old height', () => {
    const old = (rowH: number) => Math.min(16, Math.max(8, rowH * 0.3));
    for (const rowH of [100, 200]) {
      expect(bandDashHeight(rowH) / old(rowH)).toBeCloseTo(4, 5);
    }
    // In a 1-row band the row cap binds: 44 / 13.2 ≈ 3.33×.
    expect(bandDashHeight(44) / old(44)).toBeCloseTo(3.33, 1);
  });

  it('dash height never exceeds its row', () => {
    for (const rowH of [8, 12, 20, 30, 44, 50, 52, 60, 100, 200, 400]) {
      expect(bandDashHeight(rowH)).toBeLessThanOrEqual(rowH);
    }
  });

  it('effective grow caps the swell so the swollen dash fits the band widget', () => {
    // 1-row band: the dash already fills the widget, so no swell.
    expect(bandEffectiveGrow(2, 44, 44)).toBe(1);
    expect(bandEffectiveGrow(4, 44, 44)).toBe(1);
    // 3-row band at rowHeight 44: the dash rests at one row (44 px)
    // and the swell may use the widget's height, so grow 2 fits.
    expect(bandEffectiveGrow(2, 44, 118)).toBe(2);
    // Tall row: grow 2 fits under the cap.
    expect(bandEffectiveGrow(2, 64, 200)).toBe(2);
    // Tall row, grow 4: capped at 200/64.
    expect(bandEffectiveGrow(4, 64, 200)).toBeCloseTo(3.125, 5);
    // Unset grow defaults to 2, then caps.
    expect(bandEffectiveGrow(undefined, 64, 100)).toBeCloseTo(1.5625, 5);
    // Degenerate rows fall back to the plain grow.
    expect(bandEffectiveGrow(2, 0, 44)).toBe(2);
  });

  it('emblem keeps the 100:73.49 aspect and never exceeds the cell', () => {
    const { width, height } = bandEmblemSize(1024, 100, 0);
    expect(width / height).toBeCloseTo(
      ALERT_VIEWBOX_W / ALERT_VIEWBOX_H,
      5,
    );
    expect(height).toBe(100);
    const narrow = bandEmblemSize(50, 100, 0);
    expect(narrow.width).toBe(50);
    expect(narrow.height).toBeCloseTo(50 * (ALERT_VIEWBOX_H / ALERT_VIEWBOX_W), 5);
    const captioned = bandEmblemSize(1024, 100, 20);
    expect(captioned.height).toBe(80);
  });
});

describe('Alert band sweep timing', () => {
  it('cycle is the 2000 ms symbol base divided by speed', () => {
    expect(bandCycleMs(undefined)).toBe(2000);
    expect(bandCycleMs(1)).toBe(2000);
    expect(bandCycleMs(2)).toBe(1000);
    expect(bandCycleMs(0.25)).toBe(8000);
  });

  it('the flash starts at the emblem and crosses the side in one cycle', () => {
    const cycle = 2000;
    expect(bandDashDelayMs(0, 23, cycle)).toBe(0);
    const step = cycle / 23;
    expect(bandDashDelayMs(1, 23, cycle)).toBeCloseTo(step, 5);
    expect(bandDashDelayMs(22, 23, cycle)).toBeCloseTo(22 * step, 5);
    // The last dash always fires strictly before the loop restarts.
    expect(bandDashDelayMs(22, 23, cycle)).toBeLessThan(cycle);
    // Delays strictly increase outward.
    const delays = Array.from({ length: 23 }, (_, i) =>
      bandDashDelayMs(i, 23, cycle),
    );
    for (let i = 1; i < delays.length; i += 1) {
      expect(delays[i]).toBeGreaterThan(delays[i - 1]);
    }
  });

  it('grow defaults to 2 and clamps to 1–4', () => {
    expect(alertBandGrow(undefined)).toBe(ALERT_BAND_GROW_DEFAULT);
    expect(alertBandGrow(2)).toBe(2);
    expect(alertBandGrow(0.5)).toBe(1);
    expect(alertBandGrow(9)).toBe(4);
  });

  it('style defaults to sweep; only crawl is crawl', () => {
    expect(alertBandStyle(undefined)).toBe('sweep');
    expect(alertBandStyle('sweep')).toBe('sweep');
    expect(alertBandStyle('crawl')).toBe('crawl');
    expect(alertBandStyle('overlay')).toBe('sweep');
  });
});

describe('Alert band schema', () => {
  it('a band widget parses and round-trips its display fields', () => {
    const parsed = parseLayoutJson(JSON.stringify(bandDoc()));
    expect(parsed.widgets[0].alertDisplay).toBe('band');
    expect(parsed.widgets[0].alertBandGrow).toBe(2);
    expect(parsed.widgets[0].alertCondition).toBe('red');
  });

  it('a crawl widget parses and round-trips its style', () => {
    const parsed = parseLayoutJson(JSON.stringify(crawlDoc()));
    expect(parsed.widgets[0].alertBandStyle).toBe('crawl');
    expect(parsed.widgets[0].alertDisplay).toBe('band');
  });

  it('rejects an unknown display mode and an out-of-range grow', () => {
    const badDisplay = bandDoc();
    (badDisplay.widgets[0] as unknown as Record<string, unknown>).alertDisplay =
      'overlay';
    expect(() => parseLayoutJson(JSON.stringify(badDisplay))).toThrow();
    const badGrow = bandDoc();
    (badGrow.widgets[0] as unknown as Record<string, unknown>).alertBandGrow = 9;
    expect(() => parseLayoutJson(JSON.stringify(badGrow))).toThrow();
    const badStyle = bandDoc();
    (badStyle.widgets[0] as unknown as Record<string, unknown>).alertBandStyle =
      'pulse';
    expect(() => parseLayoutJson(JSON.stringify(badStyle))).toThrow();
  });

  it('a symbol widget without display fields still parses as symbol', () => {
    const doc = bandDoc();
    delete (doc.widgets[0] as Partial<LcarsWidget>).alertDisplay;
    delete (doc.widgets[0] as Partial<LcarsWidget>).alertBandGrow;
    const parsed = parseLayoutJson(JSON.stringify(doc));
    expect(parsed.widgets[0].alertDisplay).toBeUndefined();
  });
});

describe('Alert band exports', () => {
  it('HTML export renders dashes with the band keyframe class', () => {
    const html = exportToStandaloneHtml(bandDoc());
    expect(html).toContain('lcars-alert-band-dash');
    expect(html).toContain('@keyframes lcars-alert-band-sweep');
    // The 1-row labelled band's dash fills its drawing area (the
    // caption takes the rest of the row), so the grow caps to 1 (the
    // widget still asks for 2×).
    expect(html).toContain('--band-grow:1;');
    // The emblem is nested in the middle of the band.
    expect(html).toContain('lcars-alert-bar');
    // A symbol widget exports no band dash rects (the shared style
    // block still carries the band keyframes, like the symbol's).
    const symbolDoc = bandDoc();
    delete (symbolDoc.widgets[0] as Partial<LcarsWidget>).alertDisplay;
    const symbolHtml = exportToStandaloneHtml(symbolDoc);
    expect(symbolHtml).not.toContain('class="lcars-alert-band-dash"');
  });

  it('sweep keyframes swell (scaleY) and crawl keyframes do not', () => {
    const html = exportToStandaloneHtml(bandDoc());
    // The shared style block carries both keyframes either way.
    expect(html).toContain('@keyframes lcars-alert-band-crawl');
    const sweepBlock = html.slice(
      html.indexOf('@keyframes lcars-alert-band-sweep'),
      html.indexOf('.lcars-alert-band-dash'),
    );
    expect(sweepBlock).toContain('scaleY');
    expect(sweepBlock).toContain('color-mix');
    const crawlBlock = html.slice(
      html.indexOf('@keyframes lcars-alert-band-crawl'),
      html.indexOf('.lcars-alert-band-crawl'),
    );
    expect(crawlBlock).not.toContain('scaleY');
    expect(crawlBlock).not.toContain('transform');
    expect(crawlBlock).toContain('color-mix');
  });

  it('crawl export uses the crawl class, keeps the delay timing, drops grow', () => {
    const html = exportToStandaloneHtml(crawlDoc());
    expect(html).toContain('class="lcars-alert-band-crawl"');
    expect(html).not.toContain('class="lcars-alert-band-dash"');
    // No dash rect carries a grow value (the shared style block
    // still defines the sweep keyframes, so only the inline
    // `--band-grow:` form is checked here).
    expect(html).not.toContain('--band-grow:');
    // Same travelling flash: per-dash delays and the 2000 ms cycle.
    expect(html).toContain('--band-delay:0ms;');
    expect(html).toContain('--band-cycle:2000ms;');
    // The default (no style field) is sweep, with grow — capped to 1
    // here because the 1-row band's dash already fills its drawing
    // area.
    const sweepHtml = exportToStandaloneHtml(bandDoc());
    expect(sweepHtml).toContain('class="lcars-alert-band-dash"');
    expect(sweepHtml).toContain('--band-grow:1;');
  });

  it('HTML export gives a 3-row band widget one-row dashes', () => {
    const doc = bandDoc();
    (doc.widgets[0] as LcarsWidget).rowSpan = 3;
    const html = exportToStandaloneHtml(doc);
    // Dashes are 8 px wide; a 44 px dash is one grid row at this
    // layout's rowHeight — the old widget-height rule gave 64 px.
    expect(html).toContain('width="8" height="44"');
    expect(html).not.toContain('width="8" height="64"');
  });

  it('YAML export carries display and grow explicitly', () => {
    const yaml = exportToLcardsYaml(bandDoc());
    expect(yaml).toContain('display: band');
    expect(yaml).toContain('band_grow: 2');
    const symbolDoc = bandDoc();
    delete (symbolDoc.widgets[0] as Partial<LcarsWidget>).alertDisplay;
    delete (symbolDoc.widgets[0] as Partial<LcarsWidget>).alertBandGrow;
    const symbolYaml = exportToLcardsYaml(symbolDoc);
    expect(symbolYaml).not.toContain('display: band');
    expect(symbolYaml).not.toContain('band_grow');
  });

  it('YAML export carries the crawl style only when set', () => {
    const yaml = exportToLcardsYaml(crawlDoc());
    expect(yaml).toContain('display: band');
    expect(yaml).toContain('band_style: crawl');
    const sweepYaml = exportToLcardsYaml(bandDoc());
    expect(sweepYaml).not.toContain('band_style');
  });
});
