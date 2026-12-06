import type { DpadSegment, DpadSegmentId, LcarsColorToken } from '../types/lcars';

/**
 * D-pad geometry + defaults (borrowed from LCARdS — MIT, see below).
 *
 * The nine segment paths, label zones and decorative lines are adapted
 * from LCARdS (`snootched/lcards`,
 * `src/core/packs/components/dpad/index.js`, MIT © 2026 Jason Weyermars),
 * whose D-pad was itself migrated from the shapes registry — the
 * circular graphic ultimately adapted from `joernweissenborn/lcars`
 * (`lcars/img/lcars_xy_circle_widget_semi_optimized_id.svg`,
 * MIT © 2014 Garrett / © 2020 Jörn Weißenborn). The paths are
 * reproduced verbatim (geometry, not code); the Studio's colours,
 * labels, bindings and Inspector are its own. Credit both sources in
 * README Credits + THIRD_PARTY_LICENSES when that file lands.
 *
 * The Studio's D-pad is display + binding-driven state, like a
 * status-list row: each segment lights up from its binding (or its
 * static `active` demo flag when unbound). The Studio has no runtime
 * actions — a segment's `action` is a stored tap-action name, carried
 * into the YAML export for Home Assistant and never executed here.
 */

export const DPAD_VIEWBOX = 80;

/** The nine segments, in pad order (3×3: corners, arms, centre). */
export const DPAD_SEGMENT_IDS: DpadSegmentId[] = [
  'up-left',
  'up',
  'up-right',
  'left',
  'center',
  'right',
  'down-left',
  'down',
  'down-right',
];

/** Which LCARdS segment group a segment belongs to (drives the
 *  default colours: the three groups had their own theme fills). */
export type DpadSegmentGroup = 'directional' | 'diagonal' | 'center';

export const DPAD_SEGMENT_GROUPS: Record<DpadSegmentId, DpadSegmentGroup> = {
  up: 'directional',
  down: 'directional',
  left: 'directional',
  right: 'directional',
  'up-left': 'diagonal',
  'up-right': 'diagonal',
  'down-left': 'diagonal',
  'down-right': 'diagonal',
  center: 'center',
};

/** Human-readable segment names, for the Inspector rows. */
export const DPAD_SEGMENT_NAMES: Record<DpadSegmentId, string> = {
  'up-left': 'Up Left',
  up: 'Up',
  'up-right': 'Up Right',
  left: 'Left',
  center: 'Center',
  right: 'Right',
  'down-left': 'Down Left',
  down: 'Down',
  'down-right': 'Down Right',
};

/**
 * The nine segment paths (LCARdS `dpadSvg`, viewBox `0 0 80 80`).
 * Four diagonal corners, four directional arrows, one plus-shaped
 * centre — they tile the 80×80 square. Draw in this order (corners,
 * arrows, centre) so shared edges paint the same way LCARdS does.
 */
export const DPAD_SEGMENT_PATHS: Record<DpadSegmentId, string> = {
  'up-left':
    'm33 33v-32.35c-15.992 2.4474-29.977 16.417-32.424 32.35z',
  'up-right':
    'm47 33v-32.35c15.992 2.4474 29.977 16.417 32.424 32.35z',
  'down-left':
    'm33 47v32.35c-15.992-2.4474-29.977-16.417-32.424-32.35z',
  'down-right':
    'm47 47v32.35c15.992-2.4474 29.977-16.417-32.424-32.35z',
  up: 'm34 10h12v-9.5c-3.8785-0.47437-8.044-0.4824-12 0z',
  down: 'm46 70h-12v9.5c3.8785 0.47437 8.044 0.4824 12 0z',
  left: 'm10 46v-12h-9.5c-0.47437 3.8785-0.4824 8.044 0 12z',
  right: 'm70 34v12h9.5c0.47437-3.8785 0.4824-8.044 0-12z',
  center: 'm11 34v12h23v23h12v-23h23v-12h-23v-23h-12v23z',
};

/**
 * Label zones in viewBox units (LCARdS `zones`, tightened for text:
 * the directional zones are the arrow bounding boxes; the centre zone
 * is the inner 14×14 intersection of the plus; the corners use their
 * full 33×33 quadrants). Labels are centred in these boxes.
 */
export const DPAD_LABEL_ZONES: Record<
  DpadSegmentId,
  { x: number; y: number; width: number; height: number }
> = {
  up: { x: 34, y: 0.5, width: 12, height: 9.5 },
  down: { x: 34, y: 70, width: 12, height: 9.5 },
  left: { x: 0.5, y: 34, width: 9.5, height: 12 },
  right: { x: 70, y: 34, width: 9.5, height: 12 },
  center: { x: 33, y: 33, width: 14, height: 14 },
  'up-left': { x: 0, y: 0, width: 33, height: 33 },
  'up-right': { x: 47, y: 0, width: 33, height: 33 },
  'down-left': { x: 0, y: 47, width: 33, height: 33 },
  'down-right': { x: 47, y: 47, width: 33, height: 33 },
};

/** Centre of a label zone (where the <text> anchor goes). */
export function dpadLabelCentre(id: DpadSegmentId): { x: number; y: number } {
  const z = DPAD_LABEL_ZONES[id];
  return { x: z.x + z.width / 2, y: z.y + z.height / 2 };
}

/** Decorative lines (LCARdS `decorative-lines`, opacity 0.3): thin
 *  black ticks across the arms and at the four card edges. Pure
 *  ornament — they carry no state and are never interactive. */
export const DPAD_DECORATIVE_LINES: { d: string; strokeWidth: number }[] = [
  { d: 'm34 13.49h12', strokeWidth: 0.75 },
  { d: 'm34 16.2h12', strokeWidth: 0.75 },
  { d: 'm34 19.48h12', strokeWidth: 0.75 },
  { d: 'm34 27.9h12', strokeWidth: 0.75 },
  { d: 'm34 59h12', strokeWidth: 0.75 },
  { d: 'm44.2 2.199v5.0271', strokeWidth: 1.2 },
  { d: 'm2.199 35.8h5.0271', strokeWidth: 1.2 },
  { d: 'm77.801 44.2h-5.0271', strokeWidth: 1.2 },
  { d: 'm35.8 77.801v-5.0271', strokeWidth: 1.2 },
];

/** Default segment labels: arrow glyphs for the arms and corners,
 *  "OK" for the centre — the LCARS way (arrows, not words). The
 *  glyphs fall back to the system sans font where Antonio lacks them,
 *  and every label is editable in the Inspector. */
export const DPAD_DEFAULT_LABELS: Record<DpadSegmentId, string> = {
  up: '▲',
  down: '▼',
  left: '◀',
  right: '▶',
  'up-left': '↖',
  'up-right': '↗',
  'down-left': '↙',
  'down-right': '↘',
  center: 'OK',
};

/** Default active colours per LCARdS segment group (Studio tokens).
 *  Arms and corners share the primary colour; the centre pops with
 *  the accent. Inactive is muted for every segment. */
export const DPAD_DEFAULT_COLORS: Record<DpadSegmentGroup, LcarsColorToken> = {
  directional: 'primary',
  diagonal: 'primary',
  center: 'accent',
};

export const DPAD_DEFAULT_INACTIVE_COLOR: LcarsColorToken = 'muted';

/** The nine default segments for a fresh D-pad: a navigation pad
 *  with the centre lit (the "select" key reads as the ready state)
 *  and the arms/corners idle. Demo state only — bindings override it. */
export function defaultDpadSegments(): DpadSegment[] {
  return DPAD_SEGMENT_IDS.map((id) => ({
    id,
    label: DPAD_DEFAULT_LABELS[id],
    active: id === 'center',
    color: DPAD_DEFAULT_COLORS[DPAD_SEGMENT_GROUPS[id]],
    inactiveColor: DPAD_DEFAULT_INACTIVE_COLOR,
  }));
}

/**
 * Fill in any missing segments with their defaults, in pad order.
 * A document that stores only some segments (or none) still renders
 * a complete pad — the nine segments are fixed, never added/removed.
 */
export function resolveDpadSegments(
  stored: DpadSegment[] | undefined,
): DpadSegment[] {
  const defaults = defaultDpadSegments();
  if (!stored || stored.length === 0) return defaults;
  const byId = new Map(stored.map((s) => [s.id, s]));
  return defaults.map((d) => {
    const s = byId.get(d.id);
    return s ? { ...d, ...s } : d;
  });
}

/**
 * Is a resolved binding value an "on" state? Word bindings read
 * ON/OFF (booleans format that way); numbers are on when non-zero.
 * Anything else (a mode word, a missing value) is off — never guess.
 */
export function dpadValueIsActive(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return Number.isFinite(value) && value !== 0;
  if (typeof value === 'string') {
    const v = value.trim().toLowerCase();
    return v === 'on' || v === 'true' || v === 'yes' || v === '1' || v === 'active';
  }
  return false;
}

/**
 * Segment label font size in viewBox units, for a pad rendered at
 * `svgPx` px. The label renders at `labelPx` on screen (the
 * typography label size) unless its zone is too small, in which case
 * it shrinks to fit — a render-time fit, never a schema floor
 * (Phase 1: warnings only, no hard minimum anywhere).
 */
export function dpadLabelFontUnits(
  label: string,
  id: DpadSegmentId,
  labelPx: number,
  svgPx: number,
): number {
  const zone = DPAD_LABEL_ZONES[id];
  const unitsPerPx = DPAD_VIEWBOX / Math.max(1, svgPx);
  const targetUnits = labelPx * unitsPerPx;
  // Antonio caps run ~0.55–0.62 of the font size wide (truncateText
  // uses 0.55); 0.62 leaves margin for the arrow glyphs.
  const maxByWidth =
    (zone.width * 0.9) / Math.max(1, label.length) / 0.62;
  const maxByHeight = zone.height * 0.85;
  return Math.max(1, Math.min(targetUnits, maxByWidth, maxByHeight));
}

/**
 * Square pixel size of the pad inside a cell: the smaller cell side,
 * less the caption line when the widget has a label. The pad is
 * always square (LCARdS orientation: square) and centred.
 */
export function dpadSvgPx(
  cellW: number,
  cellH: number,
  captionH: number,
): number {
  return Math.max(0, Math.min(cellW, cellH - captionH));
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
 * Inner SVG markup for a static export: the nine segment paths with
 * their fills, the decorative lines, and the segment labels as
 * <text>. One entry per segment, in pad order, with the fill + label
 * text + font size (viewBox units) already resolved by the caller —
 * the exporter resolves demo state here; the canvas renderer has its
 * own JSX path and does not use this. `bindingAttr` (a
 * `data-binding="..."` string, or '') rides on each bound segment so
 * live bindings survive the export like the power-flow nodes'.
 */
export interface DpadSvgSegmentRender {
  id: DpadSegmentId;
  fill: string;
  label: string;
  fontUnits: number;
  opacity: number;
  bindingAttr?: string;
}

export function dpadSvgInner(
  rendered: DpadSvgSegmentRender[],
  opts: { showLabels: boolean; textOnBlock: string; background: string },
): string {
  const paths = rendered
    .map(
      (s) =>
        `<path d="${DPAD_SEGMENT_PATHS[s.id]}" fill="${s.fill}" stroke="${opts.background}" stroke-width="0.5" opacity="${s.opacity}"${s.bindingAttr ?? ''}/>`,
    )
    .join('');
  const decor = `<g opacity="0.3">${DPAD_DECORATIVE_LINES.map(
    (l) =>
      `<path d="${l.d}" stroke="#000" stroke-width="${l.strokeWidth}" fill="none"/>`,
  ).join('')}</g>`;
  const labels = opts.showLabels
    ? rendered
        .map((s) => {
          const c = dpadLabelCentre(s.id);
          return `<text x="${c.x}" y="${c.y}" text-anchor="middle" dominant-baseline="central" fill="${opts.textOnBlock}" font-size="${s.fontUnits}" font-weight="700" font-family="Antonio, sans-serif" opacity="${s.opacity}">${escapeXml(s.label)}</text>`;
        })
        .join('')
    : '';
  return `${paths}${decor}${labels}`;
}
