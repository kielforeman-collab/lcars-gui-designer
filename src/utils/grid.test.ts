import { describe, expect, it } from 'vitest';
import type { LcarsWidget } from '../types/lcars';
import {
  alignRects,
  clampRect,
  clampSubOffset,
  describeSubGridOffset,
  distributeRects,
  duplicateOffsetSlot,
  findOpenSlot,
  isOffMainGrid,
  mergeRect,
  rectFromEighths,
  rectToEighths,
  rectsOverlapEighths,
  shiftRectEighths,
  stripZeroSubOffsets,
  subGridPxOffsets,
  SUB_GRID_DIVISIONS,
  widgetRect,
} from './grid';

function widget(
  id: string,
  col: number,
  row: number,
  colSpan = 2,
  rowSpan = 2,
): LcarsWidget {
  return {
    id,
    type: 'bar',
    col,
    row,
    colSpan,
    rowSpan,
    label: id,
    color: 'primary',
  };
}

const config = {
  title: 'Test',
  columns: 12,
  rows: 10,
  rowHeight: 50,
  gap: 6,
  themeId: 'classic' as const,
};

describe('alignRects', () => {
  it('aligns left / right / top / bottom to the selection bounding box', () => {
    const widgets = [widget('a', 2, 2), widget('b', 6, 5), widget('c', 9, 3)];
    const ids = ['a', 'b', 'c'];
    expect(alignRects(widgets, ids, 'left', config).get('b')).toMatchObject({ col: 2 });
    expect(alignRects(widgets, ids, 'right', config).get('a')).toMatchObject({ col: 9 });
    expect(alignRects(widgets, ids, 'top', config).get('b')).toMatchObject({ row: 2 });
    expect(alignRects(widgets, ids, 'bottom', config).get('a')).toMatchObject({ row: 5 });
  });

  it('centres on the selection bounding box', () => {
    const widgets = [widget('a', 2, 2), widget('b', 10, 2)];
    const rects = alignRects(widgets, ['a', 'b'], 'center-x', config);
    // Bounding box cols 2..11 (span 2 each): centre col 6.5, so both land on col 6.
    expect(rects.get('a')).toMatchObject({ col: 6 });
    expect(rects.get('b')).toMatchObject({ col: 6 });
  });

  it('needs at least 2 widgets and ignores unselected ones', () => {
    const widgets = [widget('a', 2, 2), widget('b', 6, 5)];
    expect(alignRects(widgets, ['a'], 'left', config).size).toBe(0);
    expect(alignRects(widgets, ['a', 'b'], 'left', config).size).toBe(2);
  });

  it('clamps aligned rects to the canvas', () => {
    const widgets = [widget('a', 1, 1, 11), widget('b', 12, 1, 1)];
    const rects = alignRects(widgets, ['a', 'b'], 'right', config);
    // 'a' is 11 wide; right-aligning it would put it at col 2 (12-11+1).
    expect(rects.get('a')).toMatchObject({ col: 2 });
    expect(rects.get('b')).toMatchObject({ col: 12 });
  });
});

describe('distributeRects', () => {
  it('spaces three widgets evenly, keeping the ends put', () => {
    const widgets = [widget('a', 1, 1), widget('b', 5, 1), widget('c', 11, 1)];
    const rects = distributeRects(widgets, ['a', 'b', 'c'], 'horizontal', config);
    expect(rects.get('a')).toMatchObject({ col: 1 });
    expect(rects.get('b')).toMatchObject({ col: 6 });
    expect(rects.get('c')).toMatchObject({ col: 11 });
  });

  it('needs at least 3 widgets', () => {
    const widgets = [widget('a', 1, 1), widget('b', 5, 1)];
    expect(distributeRects(widgets, ['a', 'b'], 'horizontal', config).size).toBe(0);
  });

  it('distributes vertically too', () => {
    const widgets = [widget('a', 1, 1), widget('b', 1, 4), widget('c', 1, 9)];
    const rects = distributeRects(widgets, ['a', 'b', 'c'], 'vertical', config);
    expect(rects.get('b')).toMatchObject({ row: 5 });
  });
});

describe('duplicateOffsetSlot', () => {
  it('tries one widget-size down-right first (adjacent, not stacked)', () => {
    const widgets = [widget('a', 2, 2)];
    expect(duplicateOffsetSlot(widgets, widgets[0], config)).toEqual({ col: 4, row: 4 });
  });

  it('falls back to the first open slot when down-right is taken', () => {
    const widgets = [widget('a', 2, 2), widget('b', 4, 4)];
    const slot = duplicateOffsetSlot(widgets, widgets[0], config);
    expect(slot).not.toEqual({ col: 4, row: 4 });
    // The slot must not collide with either widget.
    const placed = { col: slot.col, row: slot.row, colSpan: 2, rowSpan: 2 };
    for (const w of widgets) {
      expect(
        placed.col < w.col + w.colSpan &&
          w.col < placed.col + placed.colSpan &&
          placed.row < w.row + w.rowSpan &&
          w.row < placed.row + placed.rowSpan,
      ).toBe(false);
    }
  });

  it('still finds a slot when the source is at the bottom-right corner', () => {
    const widgets = [widget('a', 11, 9)];
    const slot = duplicateOffsetSlot(widgets, widgets[0], config);
    expect(clampRect({ ...slot, colSpan: 2, rowSpan: 2 }, config)).toMatchObject(slot);
  });
});

describe('findOpenSlot (existing behaviour)', () => {
  it('finds the first free cell', () => {
    expect(findOpenSlot([], 2, 2, config)).toEqual({ col: 1, row: 1 });
  });
});

describe('sub-grid (eighth increments)', () => {
  it('divides each main cell into 8', () => {
    expect(SUB_GRID_DIVISIONS).toBe(8);
  });

  it('round-trips whole-cell and fractional rects through eighths', () => {
    expect(rectFromEighths(rectToEighths({ col: 2, row: 1, colSpan: 3, rowSpan: 2 }))).toEqual({
      col: 2,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
    });
    const fractional = { col: 2, row: 1, colSpan: 3, rowSpan: 2, colOff: 3, rowOff: 5, colSpanOff: 1, rowSpanOff: 7 };
    expect(rectFromEighths(rectToEighths(fractional))).toEqual(fractional);
  });

  it('carries 8 eighths into the next whole cell', () => {
    expect(rectFromEighths({ col8: 19, row8: 8, colSpan8: 16, rowSpan8: 9 })).toEqual({
      col: 3,
      row: 2,
      colSpan: 2,
      rowSpan: 1,
      colOff: 3,
      rowSpanOff: 1,
    });
  });

  it('never lets a span drop below one whole cell', () => {
    expect(rectFromEighths({ col8: 0, row8: 0, colSpan8: 4, rowSpan8: 1 })).toEqual({
      col: 1,
      row: 1,
      colSpan: 1,
      rowSpan: 1,
    });
  });

  it('shifts by eighth steps, carrying across cell boundaries both ways', () => {
    expect(
      shiftRectEighths({ col: 2, row: 1, colSpan: 2, rowSpan: 1 }, 5, 0),
    ).toEqual({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 5 });
    expect(
      shiftRectEighths({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 5 }, 3, 0),
    ).toEqual({ col: 3, row: 1, colSpan: 2, rowSpan: 1 });
    expect(
      shiftRectEighths({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 3 }, -5, 0),
    ).toEqual({ col: 1, row: 1, colSpan: 2, rowSpan: 1, colOff: 6 });
  });

  it('detects off-main-grid rects, and only those', () => {
    expect(isOffMainGrid({ col: 2, row: 1, colSpan: 2, rowSpan: 1 })).toBe(false);
    expect(isOffMainGrid({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 0 })).toBe(false);
    expect(isOffMainGrid({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 3 })).toBe(true);
    expect(isOffMainGrid({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colSpanOff: 1 })).toBe(true);
  });

  it('describes the offset in plain words, or null on the main grid', () => {
    expect(describeSubGridOffset({ col: 2, row: 1, colSpan: 2, rowSpan: 1 })).toBeNull();
    expect(
      describeSubGridOffset({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 3, rowSpanOff: 2 }),
    ).toBe('+3/8 col, +2/8 tall');
  });

  it('clampRect preserves offsets and clamps them to 0–7', () => {
    expect(
      clampRect({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 3, rowSpanOff: 7 }, config),
    ).toEqual({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 3, rowSpanOff: 7 });
    expect(
      clampRect({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 8 }, config),
    ).toEqual({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 7 });
    expect(clampSubOffset(undefined)).toBeUndefined();
    expect(clampSubOffset(-2)).toBe(0);
  });

  it('stripZeroSubOffsets and mergeRect drop stale offsets when a widget returns to the main grid', () => {
    expect(
      stripZeroSubOffsets({ col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 0, rowOff: 3 }),
    ).toEqual({ col: 2, row: 1, colSpan: 2, rowSpan: 1, rowOff: 3 });
    const widget = { col: 3, row: 1, colSpan: 2, rowSpan: 1, colOff: 3 };
    const moved = mergeRect(widget, { col: 3, row: 1, colSpan: 2, rowSpan: 1 });
    expect(moved).toEqual({ col: 3, row: 1, colSpan: 2, rowSpan: 1 });
    expect('colOff' in moved).toBe(false);
  });

  it('widgetRect keeps every sub-grid offset for drag/resize starts', () => {
    const fractional = { col: 2, row: 1, colSpan: 3, rowSpan: 2, colOff: 3, rowOff: 5, colSpanOff: 1, rowSpanOff: 7 };
    expect(widgetRect(fractional)).toEqual(fractional);
    expect(widgetRect({ col: 2, row: 1, colSpan: 3, rowSpan: 2 })).toEqual({
      col: 2,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
    });
  });

  it('subGridPxOffsets converts eighths to layout px, zero on the main grid', () => {
    expect(subGridPxOffsets({ col: 2, row: 1, colSpan: 2, rowSpan: 1 }, 80, 56)).toEqual({
      left: 0,
      top: 0,
      widthExtra: 0,
      heightExtra: 0,
    });
    expect(
      subGridPxOffsets(
        { col: 2, row: 1, colSpan: 2, rowSpan: 1, colOff: 2, rowOff: 4, colSpanOff: 1, rowSpanOff: 7 },
        80,
        56,
      ),
    ).toEqual({ left: 20, top: 28, widthExtra: 10, heightExtra: 49 });
  });

  it('rectsOverlapEighths catches fractional overlap and ignores touching edges', () => {
    const a = { col: 2, row: 1, colSpan: 2, rowSpan: 1 };
    // 3/8 of a cell into a's right edge.
    expect(rectsOverlapEighths(a, { col: 3, row: 1, colSpan: 2, rowSpan: 1, colOff: 5 })).toBe(true);
    // Starts exactly where a ends.
    expect(rectsOverlapEighths(a, { col: 4, row: 1, colSpan: 2, rowSpan: 1 })).toBe(false);
    // Whole-cell overlap still counts.
    expect(rectsOverlapEighths(a, { col: 3, row: 1, colSpan: 2, rowSpan: 1 })).toBe(true);
  });

  it('dragging an off-grid widget keeps ghost and widget coincident, and the drop lands on the preview', () => {
    // A pill button nudged 3/8 right and 5/8 down to sit flush on an
    // elbow sweep. The drag starts from its full rect (offsets kept),
    // the pointer moves +10 eighths right and -3 up, and the preview
    // must be exactly the widget shifted by that delta — that is the
    // ghost the user aims at and the rect the drop writes.
    const widget = { col: 2, row: 2, colSpan: 2, rowSpan: 1, colOff: 3, rowOff: 5 };
    const orig = widgetRect(widget);
    const preview = clampRect(shiftRectEighths(orig, 10, -3), config);
    const displayed = shiftRectEighths(widget, 10, -3);
    expect(preview).toEqual(displayed);
    // The drop delta (preview minus orig, in eighths) is the visual delta.
    const preview8 = rectToEighths(preview);
    const orig8 = rectToEighths(orig);
    expect(preview8.col8 - orig8.col8).toBe(10);
    expect(preview8.row8 - orig8.row8).toBe(-3);
    // The old whole-cell-only start diverges by exactly the offsets:
    // the ghost sat 3/8 left and 5/8 up of the widget, and the drop
    // landed there instead of where the widget was shown.
    const wholeCellOrig = { col: 2, row: 2, colSpan: 2, rowSpan: 1 };
    const wholeCellPreview = clampRect(shiftRectEighths(wholeCellOrig, 10, -3), config);
    expect(wholeCellPreview).not.toEqual(displayed);
    expect(rectToEighths(wholeCellPreview).col8).toBe(rectToEighths(displayed).col8 - 3);
    expect(rectToEighths(wholeCellPreview).row8).toBe(rectToEighths(displayed).row8 - 5);
  });
});
