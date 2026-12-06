import type { LcarsThemePalette } from '../types/lcars';
import { resolveColor } from '../data/themes';
import type { AlertCondition } from '../types/lcars';

/**
 * Alert symbol geometry + condition presets (borrowed from LCARdS —
 * MIT, see below).
 *
 * The shield outline path, the 12 bar coordinates, the text zones and
 * the per-condition colours/texts are adapted from LCARdS
 * (`snootched/lcards`, `src/core/packs/components/alert/index.js`,
 * MIT © 2026 Jason Weyermars). The geometry is reproduced verbatim;
 * the Studio's animation mechanism (CSS keyframes, not LCARdS's WAAPI
 * stagger-flash), colours for the red condition (the theme's `alert`
 * token, not LCARdS's fixed #cc0000), Inspector and exporters are its
 * own. Credit LCARdS in README Credits + THIRD_PARTY_LICENSES when
 * that file lands.
 *
 * The Studio's alert symbol is display-only: a shield with 12 bars
 * that sweep in from the top and bottom caps and converge on the
 * centre, over two lines of text in the middle cavity. The layout-
 * level overlay that raises it from a live condition is Phase B of
 * the Condition Red rebuild — this widget is Phase A, the symbol.
 */

export const ALERT_VIEWBOX_W = 100;
export const ALERT_VIEWBOX_H = 73.49;

/** Sweep cycle at speed 1× (LCARdS `duration: 2000`, looping). */
export const ALERT_SWEEP_MS = 2000;
/** Where the lead flash hands over to the trail colour (LCARdS `lead_pct: 20`). */
export const ALERT_LEAD_PCT = 20;
/** Opacity the bars settle at after the flash (LCARdS `trail_opacity: 0.25`). */
export const ALERT_TRAIL_OPACITY = 0.25;

/**
 * The shield outline path (LCARdS `alertSvg`, `#alert-shape`).
 * Four subpaths with fill-rule evenodd, which cuts the centre open:
 * the top cap, the left slab, the bottom cap, the right slab.
 */
export const ALERT_SHIELD_PATH =
  'M30.40 0 V21.00 C30.40 21.84 31.06 22.50 31.89 22.50 H68.08 C68.91 22.50 69.57 21.84 69.57 21.00 V0 ' +
  'C77.94 2.90 85.08 7.63 90.35 13.59 L75.92 25.26 H24.08 L9.29 13.59 C14.62 7.63 22.01 2.90 30.40 0Z ' +
  'M1.08 28.36 C0.37 31.07 0 33.84 0 36.63 C0 39.42 0.37 42.19 1.08 44.90 H15.10 V28.36 H1.08Z ' +
  'M9.29 60.03 C14.62 65.90 22.01 70.62 30.40 73.56 V52.54 C30.40 51.70 31.06 51.04 31.89 51.04 ' +
  'H68.08 C68.91 51.04 69.57 51.70 69.57 52.54 V73.56 C77.94 70.62 85.08 65.90 90.35 60.03 ' +
  'L75.92 48.37 H24.08 L9.29 60.03Z ' +
  'M98.67 44.90 C99.38 42.19 99.76 39.42 99.76 36.63 C99.76 33.84 99.38 31.07 98.67 28.36 H84.77 V44.90 H98.67Z';

/**
 * The 12 bar lines (LCARdS `bar-1`…`bar-12`). Each is a short
 * vertical segment centred at x=50 with stroke-width 33.33, which
 * renders as a wide horizontal band filling the cap. bar-1…bar-6 fill
 * the top cap top-to-bottom; bar-7…bar-12 fill the bottom cap
 * top-to-bottom.
 */
export interface AlertBar {
  id: string;
  y1: number;
  y2: number;
}

export const ALERT_BARS: AlertBar[] = [
  { id: 'bar-1', y1: 0.0, y2: 1.882 },
  { id: 'bar-2', y1: 3.473, y2: 5.355 },
  { id: 'bar-3', y1: 6.946, y2: 8.828 },
  { id: 'bar-4', y1: 10.42, y2: 12.301 },
  { id: 'bar-5', y1: 13.884, y2: 15.765 },
  { id: 'bar-6', y1: 17.357, y2: 19.239 },
  { id: 'bar-7', y1: 54.234, y2: 56.116 },
  { id: 'bar-8', y1: 57.713, y2: 59.595 },
  { id: 'bar-9', y1: 61.187, y2: 63.068 },
  { id: 'bar-10', y1: 64.66, y2: 66.541 },
  { id: 'bar-11', y1: 68.133, y2: 70.015 },
  { id: 'bar-12', y1: 71.608, y2: 73.489 },
];

/** Width of every bar's stroke (LCARdS: 33.33). */
export const ALERT_BAR_STROKE_WIDTH = 33.33;

/**
 * Text zones in viewBox units (LCARdS `zones`): the centre cavity
 * between the caps, split into an upper line (the alert word) and a
 * lower line (the condition). The cavity runs x 15.10–84.77,
 * y 25.26–48.37.
 */
export const ALERT_TEXT_ZONES = {
  alertLine: { x: 15.1, y: 25.26, width: 69.67, height: 13.0 },
  subLine: { x: 15.1, y: 38.26, width: 69.67, height: 10.11 },
} as const;

/** Centre of a text zone (where the <text> anchor goes). */
export function alertTextCentre(
  zone: keyof typeof ALERT_TEXT_ZONES,
): { x: number; y: number } {
  const z = ALERT_TEXT_ZONES[zone];
  return { x: z.x + z.width / 2, y: z.y + z.height / 2 };
}

/** The six LCARdS condition presets (plus the Studio's red rule below). */
export const ALERT_CONDITIONS: AlertCondition[] = [
  'red',
  'yellow',
  'blue',
  'green',
  'gray',
  'black',
];

/** Human-readable condition names, for the Inspector picker. */
export const ALERT_CONDITION_NAMES: Record<AlertCondition, string> = {
  red: 'Condition Red',
  yellow: 'Condition Yellow',
  blue: 'Condition Blue',
  green: 'Condition Green',
  gray: 'Condition Gray',
  black: 'Condition Black',
};

export interface AlertConditionPreset {
  /** Lead (flash) colour — the bright colour the sweep starts in. */
  lead: string;
  /** Trail colour — the condition colour the bars settle in. For red
   *  this is LCARdS's fixed #cc0000; the Studio renders red with the
   *  theme's `alert` token instead (see alertTrailColor). */
  trail: string;
  /** Default texts (LCARdS preset `text` fields). */
  alertText: string;
  subText: string;
}

/**
 * Per-condition presets (LCARdS `presets`). Lead colours are the
 * LCARdS light variants; trails are the LCARdS alert colours.
 * Black is a Studio adaptation: LCARdS flashes black-on-black, which
 * is invisible on the Studio's dark canvas, so the lead is a mid grey
 * that reads as a sweep while the trail stays true black.
 */
export const ALERT_CONDITION_PRESETS: Record<
  AlertCondition,
  AlertConditionPreset
> = {
  red: {
    lead: '#ffb399',
    trail: '#cc0000',
    alertText: 'ALERT',
    subText: 'CONDITION: RED',
  },
  yellow: {
    lead: '#f5f5dc',
    trail: '#ffcc00',
    alertText: 'ALERT',
    subText: 'CONDITION: YELLOW',
  },
  blue: {
    lead: '#93e1ff',
    trail: '#0000ff',
    alertText: 'ALERT',
    subText: 'CONDITION: BLUE',
  },
  green: {
    lead: '#b8e0c1',
    trail: '#33cc99',
    alertText: 'ALERT',
    subText: 'CONDITION: GREEN',
  },
  gray: {
    lead: '#dfe1e8',
    trail: '#6d748c',
    alertText: 'ALERT',
    subText: 'CONDITION: GRAY',
  },
  black: {
    lead: '#737373',
    trail: '#000000',
    alertText: 'ALERT',
    subText: 'CONDITION: BLACK',
  },
};

/**
 * The colour the shield, bars and text render in. Red follows the
 * theme's `alert` token (the Studio rule for alert colouring — the
 * red-alert theme's token is a true red, Picard's is orange-red, and
 * the symbol follows the theme like every other alert-coloured
 * widget). The other five conditions are LCARS-standard constants,
 * the same in every theme, exactly as LCARdS defines them.
 */
export function alertTrailColor(
  condition: AlertCondition | undefined,
  theme: LcarsThemePalette,
): string {
  const resolved = condition ?? 'red';
  if (resolved === 'red') return resolveColor(theme, 'alert');
  return ALERT_CONDITION_PRESETS[resolved].trail;
}

/** Sweep cycle in ms for a speed multiplier (0.25–4×, unset = 1×). */
export function alertCycleMs(speed: number | undefined): number {
  return ALERT_SWEEP_MS / (speed ?? 1);
}

/**
 * Per-bar animation delay in ms, for a bar index 0–11 (bar-1…bar-12)
 * and a cycle length. The sweep converges on the centre: the top cap
 * starts at bar-1 and sweeps down, the bottom cap starts at bar-12
 * and sweeps up. The spacing (cycle / 12) is a Studio choice — LCARdS
 * staggers inside its WAAPI preset, which the Studio does not use —
 * so the sweep spans just under half the loop and the flash visibly
 * travels bar to bar.
 */
export function alertBarDelayMs(barIndex: number, cycleMs: number): number {
  const step = cycleMs / 12;
  if (barIndex < 6) return barIndex * step;
  return (11 - barIndex) * step;
}

/**
 * Text font size in viewBox units, for text rendered in a zone at
 * `svgWidthPx` px wide. The text renders at `sizePx` on screen (the
 * typography label/sublabel size) unless its zone is too small, in
 * which case it shrinks to fit — a render-time fit, never a schema
 * floor (Phase 1: warnings only, no hard minimum anywhere).
 */
export function alertTextFontUnits(
  text: string,
  zone: keyof typeof ALERT_TEXT_ZONES,
  sizePx: number,
  svgWidthPx: number,
): number {
  const z = ALERT_TEXT_ZONES[zone];
  const unitsPerPx = ALERT_VIEWBOX_W / Math.max(1, svgWidthPx);
  const targetUnits = sizePx * unitsPerPx;
  // Antonio caps run ~0.55–0.62 of the font size wide (truncateText
  // uses 0.55); 0.62 leaves margin for wide words like "CONDITION:".
  const maxByWidth =
    (z.width * 0.9) / Math.max(1, text.length) / 0.62;
  const maxByHeight = z.height * 0.85;
  return Math.max(1, Math.min(targetUnits, maxByWidth, maxByHeight));
}

/**
 * Pixel size of the symbol inside a cell: as wide as the cell allows,
 * keeping the 100:73.49 aspect, less the caption line when the widget
 * has a label. The symbol is always centred.
 */
export function alertSvgSize(
  cellW: number,
  cellH: number,
  captionH: number,
): { width: number; height: number } {
  const width = Math.max(
    0,
    Math.min(cellW, (cellH - captionH) * (ALERT_VIEWBOX_W / ALERT_VIEWBOX_H)),
  );
  return { width, height: width * (ALERT_VIEWBOX_H / ALERT_VIEWBOX_W) };
}

/** Escape text for an SVG/HTML attribute or element body. */
function escapeXml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Inner SVG markup for a static export: the shield path, the 12 bars
 * (each with the sweep class + CSS variables when animated), and the
 * two text lines. The canvas renderer has its own JSX path and does
 * not use this. The exporter must include the
 * `lcars-alert-bar-sweep` keyframes + `.lcars-alert-bar` class in its
 * style block for the sweep to run in the exported page.
 */
export function alertSvgInner(opts: {
  trail: string;
  lead: string;
  cycleMs: number;
  animated: boolean;
  alertText: string;
  subText: string;
  alertFontUnits: number;
  subFontUnits: number;
}): string {
  const shape = `<path fill-rule="evenodd" clip-rule="evenodd" d="${ALERT_SHIELD_PATH}" fill="${opts.trail}"/>`;
  const bars = ALERT_BARS.map((bar, i) => {
    const anim = opts.animated
      ? ` class="lcars-alert-bar" style="--alert-lead:${opts.lead};--alert-trail:${opts.trail};--alert-cycle:${opts.cycleMs}ms;--alert-delay:${alertBarDelayMs(i, opts.cycleMs)}ms;"`
      : '';
    return `<line x1="50" y1="${bar.y1}" x2="50" y2="${bar.y2}" stroke-width="${ALERT_BAR_STROKE_WIDTH}" stroke="${opts.trail}"${anim}/>`;
  }).join('');
  const alertCentre = alertTextCentre('alertLine');
  const subCentre = alertTextCentre('subLine');
  const texts =
    `<text x="${alertCentre.x}" y="${alertCentre.y}" text-anchor="middle" dominant-baseline="central" fill="${opts.trail}" font-size="${opts.alertFontUnits}" font-weight="700" font-family="Antonio, sans-serif">${escapeXml(opts.alertText)}</text>` +
    `<text x="${subCentre.x}" y="${subCentre.y}" text-anchor="middle" dominant-baseline="central" fill="${opts.trail}" font-size="${opts.subFontUnits}" font-weight="700" font-family="Antonio, sans-serif">${escapeXml(opts.subText)}</text>`;
  return `${shape}${bars}${texts}`;
}
