import { CanvasConfig, LcarsWidget } from '../types/lcars';

export interface GridRect {
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
  /**
   * Sub-grid offsets (eighth-increments, 0–7). The main grid is whole
   * cells; each main cell is divided into 8 sub-cells so a widget can
   * be nudged or sized in 1/8 steps — e.g. to sit a pill button flush
   * along an elbow sweep, which the coarse main grid cannot do.
   * Absent (or 0) = exactly on the main grid; old documents without
   * these fields load unchanged.
   */
  colOff?: number;
  rowOff?: number;
  colSpanOff?: number;
  rowSpanOff?: number;
}

/** One main grid cell divides into this many sub-grid steps. */
export const SUB_GRID_DIVISIONS = 8;

/** Eighths of a cell: `colOff`/`rowOff`/`colSpanOff`/`rowSpanOff` in 0–7. */
export function clampSubOffset(value: number | undefined): number | undefined {
  if (value == null) return undefined;
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(SUB_GRID_DIVISIONS - 1, Math.round(value)));
}

/**
 * True when any edge of the rect sits off the main grid lines — i.e.
 * the widget was placed or sized in sub-grid (eighth) steps. This is
 * information, not an error: elbow-aligned buttons are off the main
 * grid by design.
 */
export function isOffMainGrid(rect: GridRect): boolean {
  return (
    (rect.colOff ?? 0) !== 0 ||
    (rect.rowOff ?? 0) !== 0 ||
    (rect.colSpanOff ?? 0) !== 0 ||
    (rect.rowSpanOff ?? 0) !== 0
  );
}

/** Rect expressed in absolute eighth-steps (0-based, like pixel coords). */
export interface EighthsRect {
  col8: number;
  row8: number;
  colSpan8: number;
  rowSpan8: number;
}

export function rectToEighths(rect: GridRect): EighthsRect {
  return {
    col8: (rect.col - 1) * SUB_GRID_DIVISIONS + (rect.colOff ?? 0),
    row8: (rect.row - 1) * SUB_GRID_DIVISIONS + (rect.rowOff ?? 0),
    colSpan8: rect.colSpan * SUB_GRID_DIVISIONS + (rect.colSpanOff ?? 0),
    rowSpan8: rect.rowSpan * SUB_GRID_DIVISIONS + (rect.rowSpanOff ?? 0),
  };
}

/**
 * Back from eighth-steps, normalising carries (8 eighths = 1 cell) and
 * enforcing the 1-cell minimum span. Fractional parts that would push
 * a span below one cell are dropped.
 */
export function rectFromEighths(e: EighthsRect): GridRect {
  const col8 = Math.max(0, Math.round(e.col8));
  const row8 = Math.max(0, Math.round(e.row8));
  const colSpan8 = Math.max(SUB_GRID_DIVISIONS, Math.round(e.colSpan8));
  const rowSpan8 = Math.max(SUB_GRID_DIVISIONS, Math.round(e.rowSpan8));
  const rect: GridRect = {
    col: Math.floor(col8 / SUB_GRID_DIVISIONS) + 1,
    row: Math.floor(row8 / SUB_GRID_DIVISIONS) + 1,
    colSpan: Math.floor(colSpan8 / SUB_GRID_DIVISIONS),
    rowSpan: Math.floor(rowSpan8 / SUB_GRID_DIVISIONS),
  };
  const colOff = col8 % SUB_GRID_DIVISIONS;
  const rowOff = row8 % SUB_GRID_DIVISIONS;
  const colSpanOff = colSpan8 % SUB_GRID_DIVISIONS;
  const rowSpanOff = rowSpan8 % SUB_GRID_DIVISIONS;
  if (colOff) rect.colOff = colOff;
  if (rowOff) rect.rowOff = rowOff;
  if (colSpanOff) rect.colSpanOff = colSpanOff;
  if (rowSpanOff) rect.rowSpanOff = rowSpanOff;
  return rect;
}

/** Shift a rect by eighth-steps, preserving its sub-grid placement. */
export function shiftRectEighths(rect: GridRect, dCol8: number, dRow8: number): GridRect {
  const e = rectToEighths(rect);
  return rectFromEighths({
    ...e,
    col8: e.col8 + Math.round(dCol8),
    row8: e.row8 + Math.round(dRow8),
  });
}

/**
 * Human-readable sub-grid offset, e.g. `+3/8 col, +1/8 row`, or null
 * when the rect sits exactly on the main grid.
 */
export function describeSubGridOffset(rect: GridRect): string | null {
  const parts: string[] = [];
  const colOff = rect.colOff ?? 0;
  const rowOff = rect.rowOff ?? 0;
  const colSpanOff = rect.colSpanOff ?? 0;
  const rowSpanOff = rect.rowSpanOff ?? 0;
  if (colOff) parts.push(`+${colOff}/8 col`);
  if (rowOff) parts.push(`+${rowOff}/8 row`);
  if (colSpanOff) parts.push(`+${colSpanOff}/8 wide`);
  if (rowSpanOff) parts.push(`+${rowSpanOff}/8 tall`);
  return parts.length > 0 ? parts.join(', ') : null;
}

/**
 * Drop zero-valued sub-grid offsets so stored documents only carry the
 * fields that actually place a widget off the main grid (absent = 0).
 */
export function stripZeroSubOffsets(rect: GridRect): GridRect {
  const next: GridRect = { ...rect };
  if (!next.colOff) delete next.colOff;
  if (!next.rowOff) delete next.rowOff;
  if (!next.colSpanOff) delete next.colSpanOff;
  if (!next.rowSpanOff) delete next.rowSpanOff;
  return next;
}

/**
 * Merge a rect onto a widget, dropping stale sub-grid offsets the rect
 * no longer carries. A plain `{ ...widget, ...rect }` spread cannot do
 * this: a rect without `colOff` would leave the widget's old `colOff`
 * in place after a move back onto the main grid.
 */
export function mergeRect<T extends GridRect>(widget: T, rect: GridRect): T {
  const clean = stripZeroSubOffsets(rect);
  const next: T = { ...widget, ...clean };
  if (!('colOff' in clean)) delete next.colOff;
  if (!('rowOff' in clean)) delete next.rowOff;
  if (!('colSpanOff' in clean)) delete next.colSpanOff;
  if (!('rowSpanOff' in clean)) delete next.rowSpanOff;
  return next;
}

export function rectsOverlap(a: GridRect, b: GridRect): boolean {
  const aRight = a.col + a.colSpan - 1;
  const aBottom = a.row + a.rowSpan - 1;
  const bRight = b.col + b.colSpan - 1;
  const bBottom = b.row + b.rowSpan - 1;
  return a.col <= bRight && aRight >= b.col && a.row <= bBottom && aBottom >= b.row;
}

/**
 * Whole-cell `rectsOverlap`, but in eighth-steps, so fractional rects
 * report overlap exactly: a ghost 3/8 of a cell into its neighbour
 * overlaps it, while two rects merely touching at an eighth edge do not.
 */
export function rectsOverlapEighths(a: GridRect, b: GridRect): boolean {
  const ea = rectToEighths(a);
  const eb = rectToEighths(b);
  return (
    ea.col8 < eb.col8 + eb.colSpan8 &&
    ea.col8 + ea.colSpan8 > eb.col8 &&
    ea.row8 < eb.row8 + eb.rowSpan8 &&
    ea.row8 + ea.rowSpan8 > eb.row8
  );
}

/**
 * The widget's full placement rect, including any sub-grid offsets.
 * Drag/resize interactions must start from this — not from the
 * whole-cell fields alone — or a widget placed in eighth steps jumps
 * back onto the main grid the moment a drag starts, and the ghost
 * (preview) and the widget diverge by exactly the dropped offset.
 */
export function widgetRect(w: GridRect): GridRect {
  const rect: GridRect = {
    col: w.col,
    row: w.row,
    colSpan: w.colSpan,
    rowSpan: w.rowSpan,
  };
  if (w.colOff) rect.colOff = w.colOff;
  if (w.rowOff) rect.rowOff = w.rowOff;
  if (w.colSpanOff) rect.colSpanOff = w.colSpanOff;
  if (w.rowSpanOff) rect.rowSpanOff = w.rowSpanOff;
  return rect;
}

/**
 * Pixel offsets that place a fractional (sub-grid) rect, in unscaled
 * layout px: the widget div stays a grid item on its whole-cell rect,
 * and the fractional part shifts/extends it relatively. Shared by the
 * widget and the drag ghost, so the two always coincide.
 */
export interface SubGridPxOffsets {
  left: number;
  top: number;
  widthExtra: number;
  heightExtra: number;
}

export function subGridPxOffsets(
  rect: GridRect,
  colStep: number,
  rowStep: number,
): SubGridPxOffsets {
  return {
    left: ((rect.colOff ?? 0) / SUB_GRID_DIVISIONS) * colStep,
    top: ((rect.rowOff ?? 0) / SUB_GRID_DIVISIONS) * rowStep,
    widthExtra: ((rect.colSpanOff ?? 0) / SUB_GRID_DIVISIONS) * colStep,
    heightExtra: ((rect.rowSpanOff ?? 0) / SUB_GRID_DIVISIONS) * rowStep,
  };
}

export function clampRect(rect: GridRect, config: CanvasConfig): GridRect {
  const colSpan = Math.max(1, Math.min(rect.colSpan, config.columns));
  const rowSpan = Math.max(1, Math.min(rect.rowSpan, 20));
  const col = Math.max(1, Math.min(rect.col, config.columns - colSpan + 1));
  const row = Math.max(1, Math.min(rect.row, Math.max(config.rows, 20)));
  const clamped: GridRect = { col, row, colSpan, rowSpan };
  // Sub-grid offsets ride along, clamped to 0–7 eighths. Callers that
  // build a whole-cell rect (align, MCP move/resize) keep a widget's
  // existing offsets only when they pass them in — see shiftRectEighths
  // and the MCP ops, which carry the widget's own offsets through.
  const colOff = clampSubOffset(rect.colOff);
  const rowOff = clampSubOffset(rect.rowOff);
  const colSpanOff = clampSubOffset(rect.colSpanOff);
  const rowSpanOff = clampSubOffset(rect.rowSpanOff);
  if (colOff) clamped.colOff = colOff;
  if (rowOff) clamped.rowOff = rowOff;
  if (colSpanOff) clamped.colSpanOff = colSpanOff;
  if (rowSpanOff) clamped.rowSpanOff = rowSpanOff;
  return clamped;
}

export function findOpenSlot(
  widgets: LcarsWidget[],
  colSpan: number,
  rowSpan: number,
  config: CanvasConfig
): { col: number; row: number } {
  const safeColSpan = Math.min(colSpan, config.columns);
  const maxSearchRows = Math.max(config.rows + 6, 18);

  for (let row = 1; row <= maxSearchRows; row++) {
    for (let col = 1; col <= config.columns - safeColSpan + 1; col++) {
      const candidate: GridRect = { col, row, colSpan: safeColSpan, rowSpan };
      const collides = widgets.some((w) => rectsOverlap(candidate, w));
      if (!collides) {
        return { col, row };
      }
    }
  }

  return { col: 1, row: config.rows + 1 };
}

export function computeRequiredRows(widgets: LcarsWidget[], minRows: number): number {
  let maxRow = minRows;
  for (const w of widgets) {
    const bottom = w.row + w.rowSpan - 1;
    if (bottom > maxRow) {
      maxRow = bottom;
    }
  }
  return maxRow;
}

export function createWidgetId(prefix = 'w'): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

// ---------------------------------------------------------------------------
// Align & distribute (Phase 4, §4.3) — multi-select editing
// ---------------------------------------------------------------------------

export type AlignMode =
  | 'left'
  | 'center-x'
  | 'right'
  | 'top'
  | 'middle'
  | 'bottom';

export type DistributeAxis = 'horizontal' | 'vertical';

/**
 * New rects for the selected widgets after an align operation. The
 * bounding box is the selection's own extent (not the whole canvas):
 * left/right/top/bottom pin to its edges, centre/middle to its centre.
 * Results are clamped to the canvas.
 */
export function alignRects(
  widgets: LcarsWidget[],
  ids: string[],
  mode: AlignMode,
  config: CanvasConfig,
): Map<string, GridRect> {
  const selected = widgets.filter((w) => ids.includes(w.id));
  const result = new Map<string, GridRect>();
  if (selected.length < 2) return result;
  const minCol = Math.min(...selected.map((w) => w.col));
  const maxRight = Math.max(...selected.map((w) => w.col + w.colSpan - 1));
  const minRow = Math.min(...selected.map((w) => w.row));
  const maxBottom = Math.max(...selected.map((w) => w.row + w.rowSpan - 1));
  // Centre in half-cell units so odd spans round consistently.
  const centreCol2 = minCol * 2 + (maxRight - minCol + 1);
  const centreRow2 = minRow * 2 + (maxBottom - minRow + 1);
  for (const w of selected) {
    let next: GridRect = { col: w.col, row: w.row, colSpan: w.colSpan, rowSpan: w.rowSpan };
    switch (mode) {
      case 'left':
        next.col = minCol;
        break;
      case 'center-x':
        next.col = Math.round(centreCol2 / 2 - w.colSpan / 2);
        break;
      case 'right':
        next.col = maxRight - w.colSpan + 1;
        break;
      case 'top':
        next.row = minRow;
        break;
      case 'middle':
        next.row = Math.round(centreRow2 / 2 - w.rowSpan / 2);
        break;
      case 'bottom':
        next.row = maxBottom - w.rowSpan + 1;
        break;
    }
    result.set(w.id, clampRect(next, config));
  }
  return result;
}

/**
 * New rects after distributing the selection with equal spacing between
 * widget start positions along one axis. The first and last widgets
 * (in that axis) stay put; the ones between are spaced evenly. Needs at
 * least 3 widgets — with 2 there is nothing to space.
 */
export function distributeRects(
  widgets: LcarsWidget[],
  ids: string[],
  axis: DistributeAxis,
  config: CanvasConfig,
): Map<string, GridRect> {
  const selected = widgets.filter((w) => ids.includes(w.id));
  const result = new Map<string, GridRect>();
  if (selected.length < 3) return result;
  const key = axis === 'horizontal' ? 'col' : 'row';
  const ordered = [...selected].sort((a, b) => a[key] - b[key]);
  const first = ordered[0][key];
  const last = ordered[ordered.length - 1][key];
  const step = (last - first) / (ordered.length - 1);
  ordered.forEach((w, i) => {
    const next: GridRect = {
      col: w.col,
      row: w.row,
      colSpan: w.colSpan,
      rowSpan: w.rowSpan,
    };
    if (axis === 'horizontal') next.col = Math.round(first + step * i);
    else next.row = Math.round(first + step * i);
    result.set(w.id, clampRect(next, config));
  });
  return result;
}

/**
 * Duplicate-with-offset slot (§4.3): try one widget-size down-right of
 * the source first (the duplicate lands adjacent and visibly offset,
 * not stacked on the original), and fall back to the first open slot
 * when that spot is taken or runs off the canvas.
 */
export function duplicateOffsetSlot(
  widgets: LcarsWidget[],
  source: LcarsWidget,
  config: CanvasConfig,
): { col: number; row: number } {
  const offset = clampRect(
    {
      col: source.col + source.colSpan,
      row: source.row + source.rowSpan,
      colSpan: source.colSpan,
      rowSpan: source.rowSpan,
    },
    config,
  );
  const collides = widgets.some((w) => rectsOverlap(offset, w));
  if (!collides) return { col: offset.col, row: offset.row };
  return findOpenSlot(widgets, source.colSpan, source.rowSpan, config);
}
