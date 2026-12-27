import { useCallback, useEffect, useState, type RefObject } from 'react';
import { getCatalogItem } from '../../data/catalog';
import type { CanvasConfig, LcarsWidget, WidgetType } from '../../types/lcars';
import {
  SUB_GRID_DIVISIONS,
  clampRect,
  rectFromEighths,
  rectToEighths,
  shiftRectEighths,
  type GridRect,
} from '../../utils/grid';
import { groupFrameRect } from '../../utils/groups';
import { nearestFlowLineTarget } from '../../utils/powerFlow';
import type { LcarsTone } from '../../utils/sound';

export type InteractionState =
  | {
      kind: 'move';
      widgetId: string;
      /** Every widget that moves with the dragged one (the selection). */
      groupIds: string[];
      startX: number;
      startY: number;
      orig: GridRect;
      preview: GridRect;
      moved: boolean;
      /** Raw pointer offset in unscaled px (snap-off smooth drag, §4.3). */
      offsetX: number;
      offsetY: number;
      snap: boolean;
    }
  | {
      kind: 'resize';
      widgetId: string;
      edge: 'e' | 's' | 'se';
      startX: number;
      startY: number;
      orig: GridRect;
      preview: GridRect;
    }
  | {
      kind: 'line-end';
      widgetId: string;
      end: 'from' | 'to';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      moved: boolean;
    }
  | {
      kind: 'marquee';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      additive: boolean;
      moved: boolean;
    };

export interface CellMetrics {
  rect: DOMRect;
  colStep: number;
  rowStep: number;
  zoom: number;
}

interface UseCanvasInteractionArgs {
  gridRef: RefObject<HTMLDivElement | null>;
  config: CanvasConfig;
  widgets: LcarsWidget[];
  selectedIds: string[];
  isPreview: boolean;
  activeZoom: number;
  draggingCatalogType: WidgetType | null;
  onSelectWidgets: (ids: string[]) => void;
  onDropNewWidget: (type: WidgetType, col: number, row: number) => void;
  onUpdateWidget: (id: string, patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onMoveWidgets: (ids: string[], dCol8: number, dRow8: number) => void;
  onPlayTone: (tone: LcarsTone) => void;
  onClearCatalogDrag: () => void;
}

export function useCanvasInteraction({
  gridRef,
  config,
  widgets,
  selectedIds,
  isPreview,
  activeZoom,
  draggingCatalogType,
  onSelectWidgets,
  onDropNewWidget,
  onUpdateWidget,
  onMoveWidgets,
  onPlayTone,
  onClearCatalogDrag,
}: UseCanvasInteractionArgs) {
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [catalogGhost, setCatalogGhost] = useState<GridRect | null>(null);

  // Cell metrics in unscaled layout px. Pointer deltas are screen px, so
  // callers divide them by `zoom` before using these metrics (§4.2).
  const getCellMetrics = useCallback((): CellMetrics | null => {
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const totalGapX = config.gap * (config.columns - 1);
    // offsetWidth is the layout (unscaled) width; rect is the scaled box.
    const colWidth = (el.offsetWidth - totalGapX) / config.columns;
    return {
      rect,
      colStep: colWidth + config.gap,
      rowStep: config.rowHeight + config.gap,
      zoom: activeZoom,
    };
  }, [gridRef, config.columns, config.gap, config.rowHeight, activeZoom]);

  // Pointer move/up handling for drag-to-move, drag-to-resize and marquee
  useEffect(() => {
    if (!interaction) return;

    const handlePointerMove = (e: PointerEvent) => {
      const metrics = getCellMetrics();
      if (!metrics) return;

      const dx = (e.clientX - interaction.startX) / metrics.zoom;
      const dy = (e.clientY - interaction.startY) / metrics.zoom;

      if (interaction.kind === 'move') {
        if (!interaction.moved && Math.hypot(dx, dy) < 5) return;
        if (interaction.snap) {
          // Sub-grid: snap to 1/8-cell steps, so a widget can be nudged
          // between main grid lines (e.g. flush to an elbow sweep).
          // Whole-cell drags still land exactly on main grid lines.
          const dCols8 = Math.round(dx / (metrics.colStep / SUB_GRID_DIVISIONS));
          const dRows8 = Math.round(dy / (metrics.rowStep / SUB_GRID_DIVISIONS));
          const next = clampRect(
            shiftRectEighths(interaction.orig, dCols8, dRows8),
            config
          );
          setInteraction((prev) =>
            prev && prev.kind === 'move'
              ? { ...prev, preview: next, moved: true, offsetX: 0, offsetY: 0 }
              : prev
          );
        } else {
          // Snap off: the widget follows the pointer smoothly; the cell
          // is computed once, on release.
          setInteraction((prev) =>
            prev && prev.kind === 'move'
              ? { ...prev, moved: true, offsetX: dx, offsetY: dy }
              : prev
          );
        }
      } else if (interaction.kind === 'resize') {
        // Resize in 1/8-cell steps on each active edge.
        const dCols8 =
          interaction.edge === 'e' || interaction.edge === 'se'
            ? Math.round(dx / (metrics.colStep / SUB_GRID_DIVISIONS))
            : 0;
        const dRows8 =
          interaction.edge === 's' || interaction.edge === 'se'
            ? Math.round(dy / (metrics.rowStep / SUB_GRID_DIVISIONS))
            : 0;

        const orig8 = rectToEighths(interaction.orig);
        const maxColSpan8 =
          (config.columns - interaction.orig.col + 1) * SUB_GRID_DIVISIONS -
          (interaction.orig.colOff ?? 0);
        const nextColSpan8 = Math.max(
          SUB_GRID_DIVISIONS,
          Math.min(maxColSpan8, orig8.colSpan8 + dCols8)
        );
        const nextRowSpan8 = Math.max(
          SUB_GRID_DIVISIONS,
          Math.min(14 * SUB_GRID_DIVISIONS, orig8.rowSpan8 + dRows8)
        );
        const nextSpan = rectFromEighths({
          ...orig8,
          colSpan8: nextColSpan8,
          rowSpan8: nextRowSpan8,
        });

        setInteraction((prev) =>
          prev && prev.kind === 'resize'
            ? {
                ...prev,
                preview: {
                  ...interaction.orig,
                  colSpan: nextSpan.colSpan,
                  rowSpan: nextSpan.rowSpan,
                  colSpanOff: nextSpan.colSpanOff ?? 0,
                  rowSpanOff: nextSpan.rowSpanOff ?? 0,
                },
              }
            : prev
        );
      } else if (interaction.kind === 'line-end') {
        setInteraction((prev) =>
          prev && prev.kind === 'line-end'
            ? { ...prev, curX: e.clientX, curY: e.clientY, moved: prev.moved || Math.hypot(dx, dy) >= 3 }
            : prev
        );
      } else {
        // Marquee drag-select (§4.3)
        if (!interaction.moved && Math.hypot(dx, dy) < 5) return;
        setInteraction((prev) =>
          prev && prev.kind === 'marquee'
            ? { ...prev, curX: e.clientX, curY: e.clientY, moved: true }
            : prev
        );
      }
    };

    const handlePointerUp = () => {
      if (interaction.kind === 'move') {
        if (interaction.moved) {
          const metrics = getCellMetrics();
          // Deltas in eighth-steps; onMoveWidgets shifts each widget by
          // the same eighth delta, preserving its sub-grid placement.
          const preview8 = rectToEighths(interaction.preview);
          const orig8 = rectToEighths(interaction.orig);
          let dCol8 = preview8.col8 - orig8.col8;
          let dRow8 = preview8.row8 - orig8.row8;
          if (!interaction.snap && metrics) {
            dCol8 = Math.round(interaction.offsetX / (metrics.colStep / SUB_GRID_DIVISIONS));
            dRow8 = Math.round(interaction.offsetY / (metrics.rowStep / SUB_GRID_DIVISIONS));
          }
          if (dCol8 !== 0 || dRow8 !== 0) {
            onMoveWidgets(interaction.groupIds, dCol8, dRow8);
            onPlayTone('drop');
          }
        }
      } else if (interaction.kind === 'resize') {
        const preview8 = rectToEighths(interaction.preview);
        const orig8 = rectToEighths(interaction.orig);
        if (preview8.colSpan8 !== orig8.colSpan8 || preview8.rowSpan8 !== orig8.rowSpan8) {
          onUpdateWidget(
            interaction.widgetId,
            {
              colSpan: interaction.preview.colSpan,
              rowSpan: interaction.preview.rowSpan,
              colSpanOff: interaction.preview.colSpanOff ?? 0,
              rowSpanOff: interaction.preview.rowSpanOff ?? 0,
            },
            true
          );
          onPlayTone('tick');
        }
      } else if (interaction.kind === 'line-end') {
        if (interaction.moved) {
          const metrics = getCellMetrics();
          const line = widgets.find((w) => w.id === interaction.widgetId);
          if (metrics && line) {
            const px = {
              x: (interaction.curX - metrics.rect.left) / metrics.zoom,
              y: (interaction.curY - metrics.rect.top) / metrics.zoom,
            };
            const otherId =
              interaction.end === 'from' ? line.flowLineTo : line.flowLineFrom;
            const candidates = widgets
              .filter(
                (w) =>
                  w.type !== 'flow-line' &&
                  w.id !== line.id &&
                  w.id !== otherId &&
                  !w.hidden,
              )
              .map((w) => {
                const x0 = (w.col - 1 + (w.colOff ?? 0) / 8) * metrics.colStep;
                const y0 = (w.row - 1 + (w.rowOff ?? 0) / 8) * metrics.rowStep;
                return {
                  id: w.id,
                  box: {
                    x0,
                    y0,
                    x1: x0 + (w.colSpan + (w.colSpanOff ?? 0) / 8) * metrics.colStep - config.gap,
                    y1: y0 + (w.rowSpan + (w.rowSpanOff ?? 0) / 8) * metrics.rowStep - config.gap,
                  },
                };
              });
            const snap = nearestFlowLineTarget(px, candidates);
            if (snap) {
              // AutoConnect: attach to the snapped node's face.
              onUpdateWidget(
                line.id,
                interaction.end === 'from'
                  ? { flowLineFrom: snap.id, flowLineFromFace: snap.face, flowLineFromFree: undefined }
                  : { flowLineTo: snap.id, flowLineToFace: snap.face, flowLineToFree: undefined },
                true,
              );
              onPlayTone('drop');
            } else {
              // Dropped on empty canvas: disconnect, but keep the end
              // exactly there — visible and clickable, never lost.
              const free = { x: px.x / metrics.colStep, y: px.y / metrics.rowStep };
              onUpdateWidget(
                line.id,
                interaction.end === 'from'
                  ? { flowLineFrom: undefined, flowLineFromFree: free }
                  : { flowLineTo: undefined, flowLineToFree: free },
                true,
              );
              onPlayTone('tick');
            }
          }
        }
      } else {
        // Marquee: select every widget the box intersects.
        if (interaction.moved) {
          const metrics = getCellMetrics();
          if (metrics) {
            const x0 = (Math.min(interaction.startX, interaction.curX) - metrics.rect.left) / metrics.zoom;
            const y0 = (Math.min(interaction.startY, interaction.curY) - metrics.rect.top) / metrics.zoom;
            const x1 = (Math.max(interaction.startX, interaction.curX) - metrics.rect.left) / metrics.zoom;
            const y1 = (Math.max(interaction.startY, interaction.curY) - metrics.rect.top) / metrics.zoom;
            const hit = widgets
              .filter((w) => {
                // Pixel box of the widget, including any sub-grid offset.
                // A group is measured by its derived frame (Phase 3),
                // not its stored rect, so the marquee follows the frame
                // the children actually sit in.
                const eff =
                  w.type === 'group' ? groupFrameRect(w, widgets, config) : w;
                const colOff8 = (eff.colOff ?? 0) / SUB_GRID_DIVISIONS;
                const rowOff8 = (eff.rowOff ?? 0) / SUB_GRID_DIVISIONS;
                const colSpan8 = eff.colSpan + (eff.colSpanOff ?? 0) / SUB_GRID_DIVISIONS;
                const rowSpan8 = eff.rowSpan + (eff.rowSpanOff ?? 0) / SUB_GRID_DIVISIONS;
                const wx0 = (eff.col - 1 + colOff8) * metrics.colStep;
                const wy0 = (eff.row - 1 + rowOff8) * metrics.rowStep;
                const wx1 = wx0 + colSpan8 * metrics.colStep - config.gap;
                const wy1 = wy0 + rowSpan8 * metrics.rowStep - config.gap;
                return wx0 < x1 && wx1 > x0 && wy0 < y1 && wy1 > y0;
              })
              .map((w) => w.id);
            if (interaction.additive) {
              onSelectWidgets([...new Set([...selectedIds, ...hit])]);
            } else {
              onSelectWidgets(hit);
            }
          }
        } else {
          if (!interaction.additive) onSelectWidgets([]);
        }
      }
      setInteraction(null);
    };

    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);
    return () => {
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [interaction, getCellMetrics, config, onUpdateWidget, onMoveWidgets, onSelectWidgets, onPlayTone, selectedIds, widgets]);

  // HTML5 Drag & Drop from Component Palette
  const handleGridDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    if (isPreview) return;
    e.preventDefault();
    e.dataTransfer.dropEffect = 'copy';

    const type =
      draggingCatalogType ||
      (e.dataTransfer.getData('application/x-lcars-widget') as WidgetType | '');
    if (!type) return;

    const metrics = getCellMetrics();
    if (!metrics) return;

    const catalogItem = getCatalogItem(type);
    const relX = (e.clientX - metrics.rect.left) / metrics.zoom;
    const relY = (e.clientY - metrics.rect.top) / metrics.zoom;

    const rawCol = Math.floor(relX / metrics.colStep) + 1;
    const rawRow = Math.floor(relY / metrics.rowStep) + 1;

    const snapped = clampRect(
      {
        col: rawCol,
        row: rawRow,
        colSpan: catalogItem.defaultColSpan,
        rowSpan: catalogItem.defaultRowSpan,
      },
      config
    );
    setCatalogGhost(snapped);
  };

  const handleGridDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
      setCatalogGhost(null);
    }
  };

  const handleGridDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    const type =
      (e.dataTransfer.getData('application/x-lcars-widget') as WidgetType | '') ||
      draggingCatalogType;
    if (!type) {
      setCatalogGhost(null);
      return;
    }

    const metrics = getCellMetrics();
    if (metrics) {
      const catalogItem = getCatalogItem(type);
      const relX = (e.clientX - metrics.rect.left) / metrics.zoom;
      const relY = (e.clientY - metrics.rect.top) / metrics.zoom;
      const rawCol = Math.floor(relX / metrics.colStep) + 1;
      const rawRow = Math.floor(relY / metrics.rowStep) + 1;
      const snapped = clampRect(
        {
          col: rawCol,
          row: rawRow,
          colSpan: catalogItem.defaultColSpan,
          rowSpan: catalogItem.defaultRowSpan,
        },
        config
      );
      onDropNewWidget(type, snapped.col, snapped.row);
    }
    setCatalogGhost(null);
    onClearCatalogDrag();
  };

  return {
    interaction,
    setInteraction,
    catalogGhost,
    getCellMetrics,
    handleGridDragOver,
    handleGridDragLeave,
    handleGridDrop,
  };
}
