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
