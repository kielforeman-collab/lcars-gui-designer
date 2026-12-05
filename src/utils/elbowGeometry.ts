import type { ElbowCorner, ElbowStyle } from '../types/lcars';

/**
 * True two-arc elbow geometry (Phase 2, §3.2).
 *
 * Pure functions: given a widget box in px and the elbow's bar sizes, they
 * produce SVG path data for the LCARdS elbow model. No React, no DOM, so
 * the canvas renderer, the standalone HTML export and the tests all share
 * the same geometry.
 *
 * Geometry source (never invented — see docs/improvement-plan.md §1.3):
 * LCARdS `elbow.segment` / `elbow.segments` (lcards.unimatrix01.ca,
 * "Bars and Curves") and the elbow path generators in the LCARdS component
 * registry (`snootched/lcards`, `src/core/packs/components/elbows/`).
 * The classic rule is outer radius = half the side (pillar) bar, inner
 * radius = half the outer. The inner arc is the cutout-style arc of the
 * classic thelcars.com elbow: it hugs the inner corner (its centre is
 * pillar+inner / bar+inner), which is why the inner arc's sweep flag is 0
 * for a top-left corner while the outer arc's is 1.
 *
 * Coordinate model (canonical top-left corner, pillar on the left, bar on
 * top; every other corner is the same path under a mirror transform):
 * - `pillarW` (`horizontal` in LCARdS) is the vertical bar's width,
 *   `barH` (`vertical`) the horizontal bar's thickness.
 * - Outer arc: centre (Ro, Ro), from (0, Ro) to (Ro, 0), sweep 1.
 * - Inner arc: from (pillarW + Ri, barH) to (pillarW, barH + Ri),
 *   sweep 0 — the arc bulges toward the inner corner, matching the
 *   border-radius cutout of the classic thelcars.com elbow.
 * - Diagonal caps replace both arcs with straight cuts. The cut is as long
 *   as the radius it replaces: at angle θ the outer cut runs
 *   Ro·cos θ along the bar and Ro·sin θ down the side (45° cuts evenly,
 *   a smaller angle runs further along the bar).
 * - Segmented (double) elbows: the inner elbow sits inside the outer one,
 *   `gap` px in from its bars. Its outer radius is the outer elbow's inner
 *   radius less the gap, so the two curves stay concentric; its own bar
 *   sizes follow the LCARdS segmented example proportions (pillar / 3,
 *   bar / 2). Segmented applies to the four corners and the four diagonal
 *   caps only — contained and open variants always draw simple, per LCARdS.
 */

export type ElbowVariant = ElbowCorner;

export interface ElbowGeometryInput {
  variant: ElbowVariant;
  /** Rendered widget box, px (measured 1:1, never a stretched viewBox). */
  width: number;
  height: number;
  /** px thickness of the horizontal arm. */
  barH: number;
  /** px width of the vertical arm. */
  pillarW: number;
  /** px outer corner radius; unset = classic rule (half the pillar width). */
  outerCurve?: number;
  /** px inner corner radius; unset = classic rule (see resolveElbowRadii). */
  innerCurve?: number;
  /** Cut angle in degrees for diagonal-cap variants; default 45. */
  diagonalAngle?: number;
  /** 'simple' (default) or 'segmented' (double elbow). */
  style?: ElbowStyle;
  /** px gap between the two elbows when segmented; default 4. */
  gap?: number;
}

export interface ElbowRadii {
  outer: number;
  inner: number;
}

/**
 * Classic LCARS curve rule (LCARdS `elbow.segment`):
 * outer = half the side bar; inner = half the outer — except when the user
 * sets an outer curve bigger than the horizontal bar, in which case the
 * inner curve follows at outer − bar so the bend keeps the bar's width all
 * the way round. The inner radius never exceeds the outer.
 */
export function resolveElbowRadii(
  pillarW: number,
  barH: number,
  outerCurve?: number,
  innerCurve?: number,
): ElbowRadii {
  const outer = Math.max(0, outerCurve ?? pillarW / 2);
  const inner =
    innerCurve ??
    (outerCurve != null && outerCurve > barH ? outerCurve - barH : outer / 2);
  return { outer, inner: Math.min(Math.max(0, inner), outer) };
}

/** Segmented applies to the four corners and the four diagonal caps (LCARdS). */
export function elbowSupportsSegmented(variant: ElbowVariant): boolean {
  return (
    variant === 'top-left' ||
    variant === 'top-right' ||
    variant === 'bottom-left' ||
    variant === 'bottom-right' ||
    variant === 'diagonal-cap-left' ||
    variant === 'diagonal-cap-right' ||
    variant === 'diagonal-cap-footer-left' ||
    variant === 'diagonal-cap-footer-right'
  );
}

export function elbowIsDiagonalCap(variant: ElbowVariant): boolean {
  return variant.startsWith('diagonal-cap');
}

/** Which side the vertical pillar sits on; null for contained/open (bar label). */
export function elbowPillarSide(variant: ElbowVariant): 'left' | 'right' | null {
  if (variant === 'header-contained' || variant === 'footer-contained') return null;
  if (variant === 'header-open' || variant === 'footer-open') return null;
  return variant.endsWith('right') ? 'right' : 'left';
}

/** Which edge the horizontal bar sits on. */
export function elbowBarSide(variant: ElbowVariant): 'top' | 'bottom' {
  return variant.startsWith('footer') ||
    variant.startsWith('bottom') ||
    variant.startsWith('diagonal-cap-footer')
    ? 'bottom'
    : 'top';
}

/** Mirror transform mapping the canonical top-left path onto `variant`. */
export function elbowMirrorTransform(variant: ElbowVariant, width: number, height: number): string | undefined {
  const r = round2;
  switch (variant) {
    case 'top-left':
    case 'header-contained':
    case 'header-open':
    case 'diagonal-cap-left':
      return undefined;
    case 'top-right':
    case 'diagonal-cap-right':
      return `translate(${r(width)} 0) scale(-1 1)`;
    case 'bottom-left':
    case 'diagonal-cap-footer-left':
      return `translate(0 ${r(height)}) scale(1 -1)`;
    case 'bottom-right':
    case 'footer-contained':
    case 'footer-open':
    case 'diagonal-cap-footer-right':
      return `translate(${r(width)} ${r(height)}) scale(-1 -1)`;
  }
}

/** Round to 2 dp for stable, compact path data (0.01 px is invisible). */
function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/** Format a coordinate pair. */
function pt(x: number, y: number): string {
  return `${round2(x)} ${round2(y)}`;
}

function arc(r: number, x: number, y: number, sweep: 0 | 1): string {
  return r <= 0 ? `L ${pt(x, y)}` : `A ${round2(r)} ${round2(r)} 0 0 ${sweep} ${pt(x, y)}`;
}

interface ResolvedBox {
  /** Clamped pillar width and bar height that fit the box. */
  pw: number;
  bh: number;
  /** Clamped radii that fit the box (outer capped at the smaller side). */
  ro: number;
  ri: number;
}

function resolveBox(
  width: number,
  height: number,
  pillarW: number,
  barH: number,
  radii: ElbowRadii,
): ResolvedBox {
  const w = Math.max(1, width);
  const h = Math.max(1, height);
  const pw = Math.max(4, Math.min(pillarW, w - 4));
  const bh = Math.max(4, Math.min(barH, h - 4));
  const ro = Math.max(0, Math.min(radii.outer, w, h));
  const ri = Math.max(0, Math.min(radii.inner, ro, w - pw, h - bh));
  return { pw, bh, ro, ri };
}

/**
 * Canonical top-left corner path (curved): pillar left, bar top.
 * Traversal matches LCARdS `header-left`: start where the outer arc meets
 * the top edge, clockwise round the box, outer arc last.
 */
function cornerPathTopLeft(w: number, h: number, pw: number, bh: number, ro: number, ri: number): string {
  return [
    `M ${pt(ro, 0)}`,
    `L ${pt(w, 0)}`,
    `L ${pt(w, bh)}`,
    `L ${pt(pw + ri, bh)}`,
    arc(ri, pw, bh + ri, 0),
    `L ${pt(pw, h)}`,
    `L ${pt(0, h)}`,
    `L ${pt(0, ro)}`,
    arc(ro, ro, 0, 1),
    'Z',
  ].join(' ');
}

/**
 * Canonical top-left diagonal-cap path: both corners cut straight instead
 * of curved. Cut length = the radius it replaces; angle θ runs
 * Ro·cos θ along the bar and Ro·sin θ down the side.
 */
function diagonalCapPathTopLeft(
  w: number,
  h: number,
  pw: number,
  bh: number,
  ro: number,
  ri: number,
  angleDeg: number,
): string {
  const a = (Math.max(0, Math.min(90, angleDeg)) * Math.PI) / 180;
  const ocH = ro * Math.cos(a);
  const ocV = ro * Math.sin(a);
  const icH = ri * Math.cos(a);
  const icV = ri * Math.sin(a);
  return [
    `M ${pt(ocH, 0)}`,
    `L ${pt(w, 0)}`,
    `L ${pt(w, bh)}`,
    `L ${pt(pw + icH, bh)}`,
    `L ${pt(pw, bh + icV)}`,
    `L ${pt(pw, h)}`,
    `L ${pt(0, h)}`,
    `L ${pt(0, ocV)}`,
    `L ${pt(ocH, 0)}`,
    'Z',
  ].join(' ');
}

/**
 * Canonical header-contained path: horizontal bar on top with mirrored
 * elbows at both ends, each pillar running the full height.
 */
function containedPathTop(w: number, h: number, pw: number, bh: number, ro: number, ri: number): string {
  const pwC = Math.min(pw, Math.max(4, (w - 8) / 2));
  const riC = Math.max(0, Math.min(ri, (w - 2 * pwC) / 2));
  return [
    `M ${pt(ro, 0)}`,
    arc(ro, 0, ro, 0),
    `L ${pt(0, h)}`,
    `L ${pt(pwC, h)}`,
    `L ${pt(pwC, bh + riC)}`,
    arc(riC, pwC + riC, bh, 1),
    `L ${pt(w - (pwC + riC), bh)}`,
    arc(riC, w - pwC, bh + riC, 1),
    `L ${pt(w - pwC, h)}`,
    `L ${pt(w, h)}`,
    `L ${pt(w, ro)}`,
    arc(ro, w - ro, 0, 0),
    `L ${pt(ro, 0)}`,
    'Z',
  ].join(' ');
}

/** Canonical header-open path: a plain horizontal bar, no vertical arms. */
function openPathTop(w: number, h: number, bh: number): string {
  return [`M ${pt(0, 0)}`, `L ${pt(w, 0)}`, `L ${pt(w, bh)}`, `L ${pt(0, bh)}`, 'Z'].join(' ');
}

function canonicalPath(
  variant: ElbowVariant,
  w: number,
  h: number,
  pw: number,
  bh: number,
  ro: number,
  ri: number,
  diagonalAngle: number,
): string {
  // Footer variants reuse the header canonical shape; elbowMirrorTransform
  // supplies the flip/rotation that moves the bar to the bottom.
  if (variant === 'header-contained' || variant === 'footer-contained')
    return containedPathTop(w, h, pw, bh, ro, ri);
  if (variant === 'header-open' || variant === 'footer-open') return openPathTop(w, h, bh);
  if (
    variant === 'diagonal-cap-left' ||
    variant === 'diagonal-cap-right' ||
    variant === 'diagonal-cap-footer-left' ||
    variant === 'diagonal-cap-footer-right'
  )
    return diagonalCapPathTopLeft(w, h, pw, bh, ro, ri, diagonalAngle);
  return cornerPathTopLeft(w, h, pw, bh, ro, ri);
}

export interface ElbowSvgPaths {
  /** Outer elbow path `d`, in canonical top-left space. */
  outer: string;
  /**
   * Inner (segmented) elbow path `d`, in canonical top-left space for the
   * inset box. Render inside a translate(pillarW + gap, barH + gap) group.
   * Absent when the style is simple or the variant doesn't support it.
   */
  inner?: string;
  /** Inset offset of the inner elbow's frame origin. */
  innerOffset?: { x: number; y: number };
  /** Mirror transform mapping canonical space onto the variant. */
  mirror?: string;
  /** The radii actually used (after defaults + clamping). */
  radii: ElbowRadii;
}

/**
 * Build the SVG path(s) for an elbow at 1:1 pixel coordinates.
 * The caller renders `outer` (and `inner`, when present) inside a
 * `<g transform={mirror}>`; the inner path goes in a nested group
 * translated by `innerOffset`.
 */
export function buildElbowPaths(input: ElbowGeometryInput): ElbowSvgPaths {
  const {
    variant,
    width,
    height,
    barH,
    pillarW,
    outerCurve,
    innerCurve,
    diagonalAngle = 45,
    style = 'simple',
    gap = 4,
  } = input;
  const radii = resolveElbowRadii(pillarW, barH, outerCurve, innerCurve);
  const box = resolveBox(width, height, pillarW, barH, radii);
  const outer = canonicalPath(variant, width, height, box.pw, box.bh, box.ro, box.ri, diagonalAngle);
  const mirror = elbowMirrorTransform(variant, width, height);

  let inner: string | undefined;
  let innerOffset: { x: number; y: number } | undefined;
  if (style === 'segmented' && elbowSupportsSegmented(variant)) {
    // Inner elbow frame: inset by the outer bars + gap on the top/left.
    const ix = box.pw + gap;
    const iy = box.bh + gap;
    const iw = width - ix;
    const ih = height - iy;
    // Inner segment bars follow the LCARdS segmented example proportions
    // (outer 90/20, inner 30/10): pillar / 3, bar / 2.
    const pw2 = Math.max(8, Math.round(box.pw / 3));
    const bh2 = Math.max(6, Math.round(box.bh / 2));
    // Inner outer curve follows the outer elbow's inner curve less the gap,
    // so the two curves stay concentric (LCARdS `elbow.segments`).
    const ro2 = Math.max(0, box.ri - gap);
    const ri2 = ro2 > bh2 ? ro2 - bh2 : ro2 / 2;
    if (iw > pw2 + 8 && ih > bh2 + 8) {
      const box2 = resolveBox(iw, ih, pw2, bh2, { outer: ro2, inner: ri2 });
      inner = canonicalPath(variant, iw, ih, box2.pw, box2.bh, box2.ro, box2.ri, diagonalAngle);
      innerOffset = { x: round2(ix), y: round2(iy) };
    }
  }

  return { outer, inner, innerOffset, mirror, radii: { outer: box.ro, inner: box.ri } };
}

/**
 * Pixel size of an elbow widget cell in the standalone HTML export grid,
 * derived from the canvas preset (the export grid is fixed-width when a
 * target width is set, so these are the exact rendered px).
 */
export function exportElbowCellSize(
  colSpan: number,
  rowSpan: number,
  columns: number,
  rowHeight: number,
  gap: number,
  targetWidth?: number,
): { width: number; height: number } {
  const gridWidth = targetWidth ?? 1400;
  const colW = (gridWidth - (columns - 1) * gap) / columns;
  return {
    width: Math.max(1, Math.round(colSpan * colW + (colSpan - 1) * gap)),
    height: rowSpan * rowHeight + (rowSpan - 1) * gap,
  };
}
