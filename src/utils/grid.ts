import { CanvasConfig, LcarsWidget } from '../types/lcars';

export interface GridRect {
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
}

export function rectsOverlap(a: GridRect, b: GridRect): boolean {
  const aRight = a.col + a.colSpan - 1;
  const aBottom = a.row + a.rowSpan - 1;
  const bRight = b.col + b.colSpan - 1;
  const bBottom = b.row + b.rowSpan - 1;
  return a.col <= bRight && aRight >= b.col && a.row <= bBottom && aBottom >= b.row;
}

export function clampRect(rect: GridRect, config: CanvasConfig): GridRect {
  const colSpan = Math.max(1, Math.min(rect.colSpan, config.columns));
  const rowSpan = Math.max(1, Math.min(rect.rowSpan, 20));
  const col = Math.max(1, Math.min(rect.col, config.columns - colSpan + 1));
  const row = Math.max(1, Math.min(rect.row, Math.max(config.rows, 20)));
  return { col, row, colSpan, rowSpan };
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
