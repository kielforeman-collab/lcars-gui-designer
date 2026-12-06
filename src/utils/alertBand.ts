import {
  ALERT_SWEEP_MS,
  ALERT_VIEWBOX_H,
  ALERT_VIEWBOX_W,
} from './alertSymbol';

/**
 * Alert band display mode (borrowed from LCARdS — MIT, see below).
 *
 * LCARdS's `display: band` (`snootched/lcards`,
 * `src/cards/lcards-alert-band.js` + `src/cards/alert-band-layout.js`,
 * MIT © 2026 Jason Weyermars) shows the same alert content as the
 * symbol, but as a row of short dashes in the condition colour
 * running across the whole screen with the alert emblem in the
 * middle — the Titan.DS look. A flash travels along the dashes, one
 * dash after another, so the band reads as a moving sweep rather
 * than a static line. The Studio renders it the same way, in CSS:
 * one keyframe per style (`lcars-alert-band-sweep` and
 * `lcars-alert-band-crawl`, in src/index.css and the standalone
 * export) with a per-dash `animation-delay`, so the flash travels
 * outward from the emblem.
 *
 * This is a display mode on the existing `alert-symbol` widget, not
 * a new widget type and not the layout-level overlay (Phase B of the
 * Condition Red rebuild, still to come): the band shares the
 * symbol's condition presets, colours, texts, speed and animation
 * switch, and a wide short cell is exactly the full-width band.
 * The backdrop canvas effects (static/scanlines/glitch) are a later
 * step and are deliberately not part of this mode.
 *
 * Geometry (LCARdS `bandDashes` defaults): dash 8 px wide, gap 12 px
 * (pitch 20 px), running outward from the emblem gap to both edges
 * of the cell. The sweep is outward — the dash next to the emblem
 * flashes first — and the flash crosses the whole side in one cycle.
 *
 * Two animation styles share that timing. `sweep` (the default) is
 * what the Studio shipped first: each dash flashes toward white AND
 * swells in height as the flash passes (`band.grow`, 1–4×). `crawl`
 * is the original LCARdS look Kiel asked for: the dashes stay a
 * fixed height and only the colour crawls along the band — in
 * LCARdS `grow` is an opt-in setting (the docs show it set
 * explicitly, `grow: 1.6`), so the default band has no swell. The
 * emblem in the middle keeps its own bar sweep on the same cycle;
 * the WAAPI phase-lock LCARdS uses to carry the sweep out of the
 * symbol is not reproduced (the Studio has no WAAPI).
 */

export const ALERT_BAND_DASH_W = 8;
/** Gap between dashes (LCARdS default 12 px). */
export const ALERT_BAND_GAP = 12;
/** Dash pitch: width + gap. */
export const ALERT_BAND_PITCH = ALERT_BAND_DASH_W + ALERT_BAND_GAP;
/** Breathing room between the emblem and the nearest dash. */
export const ALERT_BAND_EMBLEM_PAD = 8;
/** Default dash swell as the flash passes (LCARdS `band.grow`, 1–4). */
export const ALERT_BAND_GROW_DEFAULT = 2;

/** One dash in the band, positioned in cell pixels. */
export interface AlertBandDash {
  /** x of the dash's left edge, in cell px. */
  x: number;
  /** Which side of the emblem this dash is on. */
  side: 'left' | 'right';
  /** 0 = the dash nearest the emblem; grows outward. */
  indexFromEmblem: number;
}

export interface AlertBandLayout {
  /** Dashes across the cell, left run then right run. */
  dashes: AlertBandDash[];
  /** x of the emblem's left edge, in cell px (centred). */
  emblemX: number;
  /** Dashes on each side (both sides have the same count). */
  dashesPerSide: number;
}

/**
 * Lay out the dash row for a cell `widthPx` wide with an emblem
 * `emblemWidthPx` wide centred in it. Dashes run outward from the
 * emblem gap to both cell edges, 8 px wide on a 20 px pitch. A cell
 * too narrow for even one dash per side gets no dashes — the emblem
 * alone — never a clipped or overlapping dash.
 */
export function bandLayout(
  widthPx: number,
  emblemWidthPx: number,
): AlertBandLayout {
  const emblemX = Math.max(0, (widthPx - emblemWidthPx) / 2);
  const dashes: AlertBandDash[] = [];
  // Left run: dash 0's right edge sits one pad left of the emblem;
  // each next dash is one pitch further left.
  let i = 0;
  for (;;) {
    const x =
      emblemX - ALERT_BAND_EMBLEM_PAD - ALERT_BAND_DASH_W - i * ALERT_BAND_PITCH;
    if (x < 0) break;
    dashes.push({ x, side: 'left', indexFromEmblem: i });
    i += 1;
  }
  const dashesPerSide = i;
  // Right run mirrors it: dash 0's left edge sits one pad right of
  // the emblem; each next dash is one pitch further right.
  for (let j = 0; j < dashesPerSide; j += 1) {
    const x =
      emblemX + emblemWidthPx + ALERT_BAND_EMBLEM_PAD + j * ALERT_BAND_PITCH;
    if (x + ALERT_BAND_DASH_W > widthPx) break;
    dashes.push({ x, side: 'right', indexFromEmblem: j });
  }
  return { dashes, emblemX, dashesPerSide };
}

/**
 * Sweep cycle in ms for a speed multiplier (0.25–4×, unset = 1×).
 * Same 2000 ms base as the symbol sweep, so the band flash and the
 * emblem sweep run on the same loop.
 */
export function bandCycleMs(speed: number | undefined): number {
  return ALERT_SWEEP_MS / (speed ?? 1);
}

/**
 * Per-dash animation delay in ms. Outward sweep: the dash nearest
 * the emblem flashes first and the flash crosses the whole side in
 * one cycle, so the step is the cycle divided by the dash count.
 * The last dash fires just before the loop restarts — the delay is
 * always strictly less than the cycle.
 */
export function bandDashDelayMs(
  indexFromEmblem: number,
  dashesPerSide: number,
  cycleMs: number,
): number {
  const step = cycleMs / Math.max(1, dashesPerSide);
  return indexFromEmblem * step;
}

/**
 * Band animation style: 'sweep' flashes each dash toward white AND
 * swells it in height; 'crawl' keeps every dash at a fixed height
 * and only the colour travels. Unset (or anything unknown) is the
 * sweep, so layouts saved before the style existed are unchanged.
 */
export type AlertBandStyle = 'sweep' | 'crawl';

export function alertBandStyle(style: string | undefined): AlertBandStyle {
  return style === 'crawl' ? 'crawl' : 'sweep';
}

/**
 * Dash swell as the flash passes (LCARdS `band.grow`, 1–4×, unset =
 * 2×). Out-of-range values clamp rather than breaking the layout.
 * Only the `sweep` style reads this — `crawl` never swells.
 */
export function alertBandGrow(grow: number | undefined): number {
  return Math.min(4, Math.max(1, grow ?? ALERT_BAND_GROW_DEFAULT));
}

/**
 * Dash height in px for a single grid row `singleRowHeightPx` tall:
 * roughly four times the old rule (30% of the row, clamped to 8–16
 * px) — 120% of one row, capped at 64 px (4× the old 16 px cap) and
 * at the row itself. The parameter is ONE row, not the band widget's
 * height: at the dashboard's 44 px rowHeight the dash is 44 px —
 * exactly a 1-row pill button — however tall the band widget is.
 * Callers clamp the result to the band's drawing area with
 * `bandDashHeightForWidget` when the widget carries a caption.
 */
export function bandDashHeight(singleRowHeightPx: number): number {
  return Math.min(singleRowHeightPx, Math.min(64, singleRowHeightPx * 1.2));
}

/**
 * Dash height in px for a band widget whose single grid row is
 * `singleRowHeightPx` tall and whose drawing area (widget height
 * less the caption line) is `drawingHeightPx` tall: one row tall,
 * but never taller than the room there is to draw in — a captioned
 * 1-row band has less drawing area than a row, so the dash fills
 * what is there instead of clipping out of its own SVG.
 */
export function bandDashHeightForWidget(
  singleRowHeightPx: number,
  drawingHeightPx: number,
): number {
  return Math.min(bandDashHeight(singleRowHeightPx), drawingHeightPx);
}

/**
 * One grid row in px from a widget `widgetHeightPx` tall spanning
 * `rowSpan` rows: the measured height divided by the span.
 * Approximate — it ignores the grid gap, so it reads a few px tall
 * on multi-row widgets — and only a fallback for callers that do not
 * know the layout's rowHeight; pass the real rowHeight whenever it
 * is available (CanvasStage does).
 */
export function bandSingleRowHeight(
  widgetHeightPx: number,
  rowSpan: number,
): number {
  return rowSpan > 0 ? widgetHeightPx / rowSpan : widgetHeightPx;
}

/**
 * Effective swell for a dash `dashHeightPx` tall in a band whose
 * drawing area (widget height less the caption line) is
 * `bandHeightPx` tall: the widget's grow, capped so the swollen dash
 * (dash × grow, about its own centre — see the `scaleY` keyframes)
 * still fits the band widget. The cap is deliberately against the
 * whole widget, not one row: the dash rests at one row tall (it
 * matches a 1-row pill button), but the momentary swell may use the
 * widget's spare vertical space — capping it at one row would make
 * the grow slider dead everywhere the dash fills its row, which is
 * every realistic rowHeight (44/50/52). In a 1-row band the widget
 * is one row, so the effective grow is 1 (no visible swell). Only
 * the `sweep` style reads this — `crawl` never swells.
 */
export function bandEffectiveGrow(
  grow: number | undefined,
  dashHeightPx: number,
  bandHeightPx: number,
): number {
  const base = alertBandGrow(grow);
  if (dashHeightPx <= 0 || bandHeightPx <= 0) return base;
  return Math.min(base, bandHeightPx / dashHeightPx);
}

/**
 * Emblem size inside a band cell: as tall as the row allows (less
 * the caption line when the widget has a label), keeping the
 * 100:73.49 aspect, and never wider than the cell.
 */
export function bandEmblemSize(
  cellW: number,
  cellH: number,
  captionH: number,
): { width: number; height: number } {
  const height = Math.max(0, cellH - captionH);
  const width = Math.min(
    cellW,
    height * (ALERT_VIEWBOX_W / ALERT_VIEWBOX_H),
  );
  return { width, height: width * (ALERT_VIEWBOX_H / ALERT_VIEWBOX_W) };
}
