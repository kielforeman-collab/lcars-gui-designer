import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Lock, Plus, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../../data/catalog';
import {
  CanvasConfig,
  LcarsThemePalette,
  LcarsWidget,
  WidgetType,
} from '../../types/lcars';
import {
  clampRect,
  computeRequiredRows,
  describeSubGridOffset,
  GridRect,
  isOffMainGrid,
  rectFromEighths,
  rectToEighths,
  rectsOverlap,
  shiftRectEighths,
  SUB_GRID_DIVISIONS,
} from '../../utils/grid';
import { LcarsTone } from '../../utils/sound';
import { LcarsWidgetRenderer } from '../lcars/LcarsWidgetRenderer';
import type { LiveData } from '../../utils/bindings';

interface CanvasStageProps {
  config: CanvasConfig;
  widgets: LcarsWidget[];
  theme: LcarsThemePalette;
  /** Selection, in selection order; the last id is the Inspector's widget. */
  selectedIds: string[];
  isPreview: boolean;
  showGrid: boolean;
  /** Editor-only zoom factor (0.5–1.5). Preview always renders at 1. */
  zoom: number;
  draggingCatalogType: WidgetType | null;
  onSelectWidgets: (ids: string[]) => void;
  onDropNewWidget: (type: WidgetType, col: number, row: number) => void;
  onUpdateWidget: (id: string, patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onUpdateWidgets: (ids: string[], patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  /** Move several widgets by the same delta, in sub-grid eighth-steps. */
  onMoveWidgets: (ids: string[], dColEighths: number, dRowEighths: number) => void;
  onDuplicateWidget: (id: string) => void;
  onDeleteWidgets: (ids: string[]) => void;
  onPlayTone: (tone: LcarsTone) => void;
  onTriggerRedAlert: () => void;
  onOpenTemplates: () => void;
  onClearCatalogDrag: () => void;
  /** Live data state (§5.2, Phase 6). Only set in Live Preview; the
   *  editor renders demo values (with a DEMO marker on bound widgets). */
  liveData?: LiveData;
}

type InteractionState =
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
      kind: 'marquee';
      startX: number;
      startY: number;
      curX: number;
      curY: number;
      additive: boolean;
      moved: boolean;
    };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  config,
  widgets,
  theme,
  selectedIds,
  isPreview,
  showGrid,
  zoom,
  draggingCatalogType,
  onSelectWidgets,
  onDropNewWidget,
  onUpdateWidget,
  onUpdateWidgets,
  onMoveWidgets,
  onDuplicateWidget,
  onDeleteWidgets,
  onPlayTone,
  onTriggerRedAlert,
  onOpenTemplates,
  onClearCatalogDrag,
  liveData,
}) => {
  const gridRef = useRef<HTMLDivElement | null>(null);
  const frameRef = useRef<HTMLDivElement | null>(null);
  const [interaction, setInteraction] = useState<InteractionState | null>(null);
  const [catalogGhost, setCatalogGhost] = useState<GridRect | null>(null);
  // A CSS scale transform does not change layout height, so the wrapper is
  // sized from the measured frame height times the zoom factor.
  const [frameHeight, setFrameHeight] = useState(0);
  const activeZoom = isPreview ? 1 : zoom;
  const snapOn = config.snapToGrid !== false;

  // Hidden widgets (§4.3) never render in Live Preview; in the editor
  // they render ghosted so they can be found and un-hidden.
  const visibleWidgets = isPreview ? widgets.filter((w) => !w.hidden) : widgets;

  useEffect(() => {
    const el = frameRef.current;
    if (!el) return;
    const update = () => setFrameHeight(el.offsetHeight);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [config, widgets, activeZoom]);

  // Measured cell step in unscaled px, for rendering sub-grid offsets.
  // The canvas width is fluid, so the px size of a cell (and of 1/8 of
  // one) is only known after layout; widgets with no sub-grid offset
  // never need it.
  const [cellPx, setCellPx] = useState<{ colStep: number; rowStep: number } | null>(null);
  useEffect(() => {
    const el = gridRef.current;
    if (!el) return;
    const update = () => {
      const totalGapX = config.gap * (config.columns - 1);
      const colWidth = (el.offsetWidth - totalGapX) / config.columns;
      setCellPx({
        colStep: colWidth + config.gap,
        rowStep: config.rowHeight + config.gap,
      });
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [config.columns, config.gap, config.rowHeight]);

  /**
   * Pixel offsets that place a fractional (sub-grid) rect: the widget
   * div stays a grid item on its whole-cell rect, and the fractional
   * part shifts/extends it relatively. No offsets → no overrides, so
   * on-grid widgets render exactly as before.
   */
  const subGridPxStyle = useCallback(
    (rect: GridRect): React.CSSProperties => {
      if (!cellPx || !isOffMainGrid(rect)) return {};
      const style: React.CSSProperties = {};
      if (rect.colOff) style.left = ((rect.colOff / SUB_GRID_DIVISIONS) * cellPx.colStep);
      if (rect.rowOff) style.top = ((rect.rowOff / SUB_GRID_DIVISIONS) * cellPx.rowStep);
      if (rect.colSpanOff) {
        style.width = `calc(100% + ${(rect.colSpanOff / SUB_GRID_DIVISIONS) * cellPx.colStep}px)`;
      }
      if (rect.rowSpanOff) {
        style.height = `calc(100% + ${(rect.rowSpanOff / SUB_GRID_DIVISIONS) * cellPx.rowStep}px)`;
      }
      return style;
    },
    [cellPx],
  );

  const totalRows = useMemo(() => {
    const base = computeRequiredRows(widgets, config.rows);
    if (interaction && interaction.kind !== 'marquee') {
      const bottom = interaction.preview.row + interaction.preview.rowSpan - 1;
      return Math.max(base, bottom + 1);
    }
    if (catalogGhost) {
      const bottom = catalogGhost.row + catalogGhost.rowSpan - 1;
      return Math.max(base, bottom + 1);
    }
    return isPreview ? base : base + 1;
  }, [widgets, config.rows, interaction, catalogGhost, isPreview]);

  // Cell metrics in unscaled layout px. Pointer deltas are screen px, so
  // callers divide them by `zoom` before using these metrics (§4.2).
  const getCellMetrics = useCallback(() => {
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
  }, [config.columns, config.gap, config.rowHeight, activeZoom]);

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
                const colOff8 = (w.colOff ?? 0) / SUB_GRID_DIVISIONS;
                const rowOff8 = (w.rowOff ?? 0) / SUB_GRID_DIVISIONS;
                const colSpan8 = w.colSpan + (w.colSpanOff ?? 0) / SUB_GRID_DIVISIONS;
                const rowSpan8 = w.rowSpan + (w.rowSpanOff ?? 0) / SUB_GRID_DIVISIONS;
                const wx0 = (w.col - 1 + colOff8) * metrics.colStep;
                const wy0 = (w.row - 1 + rowOff8) * metrics.rowStep;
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

  const moveInteraction = interaction?.kind === 'move' ? interaction : null;
  const activePreviewRect =
    moveInteraction && moveInteraction.snap ? moveInteraction.preview : catalogGhost;
  const hasOverlapWarning = useMemo(() => {
    if (!activePreviewRect) return false;
    const ignoreIds = moveInteraction?.groupIds ?? [];
    return widgets.some((w) => !ignoreIds.includes(w.id) && rectsOverlap(activePreviewRect, w));
  }, [activePreviewRect, moveInteraction, widgets]);

  const gridCells = useMemo(() => {
    if (!showGrid || isPreview) return [];
    const total = config.columns * totalRows;
    return Array.from({ length: total }, (_, idx) => idx);
  }, [showGrid, isPreview, config.columns, totalRows]);

  // Sub-grid line colour: the theme's ice token at low strength, so the
  // eighth-divisions read as a different (cooler) grid from the white
  // main lines, on every theme.
  const subGridLineColor = `color-mix(in srgb, ${theme.colors.ice} 16%, transparent)`;

  /** Ghost label, e.g. `C2+3/8:R1 · 2+1/8×2` — the +n/8 parts only show
   *  when the preview sits off the main grid, which is itself the cue. */
  const ghostLabel = activePreviewRect
    ? `C${activePreviewRect.col}${activePreviewRect.colOff ? `+${activePreviewRect.colOff}/8` : ''}:R${activePreviewRect.row}${activePreviewRect.rowOff ? `+${activePreviewRect.rowOff}/8` : ''} · ${activePreviewRect.colSpan}${activePreviewRect.colSpanOff ? `+${activePreviewRect.colSpanOff}/8` : ''}×${activePreviewRect.rowSpan}${activePreviewRect.rowSpanOff ? `+${activePreviewRect.rowSpanOff}/8` : ''}`
    : '';

  // Marquee box in unscaled grid px, for rendering.
  const marqueeBox = useMemo(() => {
    if (!interaction || interaction.kind !== 'marquee' || !interaction.moved) return null;
    const el = gridRef.current;
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const x0 = (Math.min(interaction.startX, interaction.curX) - rect.left) / activeZoom;
    const y0 = (Math.min(interaction.startY, interaction.curY) - rect.top) / activeZoom;
    const x1 = (Math.max(interaction.startX, interaction.curX) - rect.left) / activeZoom;
    const y1 = (Math.max(interaction.startY, interaction.curY) - rect.top) / activeZoom;
    return { left: x0, top: y0, width: x1 - x0, height: y1 - y0 };
  }, [interaction, activeZoom]);

  return (
    <div
      className="flex-1 overflow-auto bg-[#0D0F14] p-5 sm:p-7 flex flex-col items-center"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget && !isPreview) {
          onSelectWidgets([]);
        }
      }}
    >
      {/* LCARS Stage Frame — locked to the preset target width when set,
          scaled by the editor zoom (editor only; preview is always 100%). */}
      <div style={{ height: frameHeight > 0 ? frameHeight * activeZoom : undefined }}>
        <div
          ref={frameRef}
          className="rounded-xl p-4 sm:p-5 transition-colors duration-200 border border-[#222632] shadow-2xl"
          style={{
            backgroundColor: theme.background,
            width: config.targetWidth ? `${config.targetWidth}px` : '100%',
            maxWidth: config.targetWidth ? `${config.targetWidth}px` : '1280px',
            transform: activeZoom !== 1 ? `scale(${activeZoom})` : undefined,
            transformOrigin: 'top center',
          }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget && !isPreview) {
              onSelectWidgets([]);
            }
          }}
        >
        <div
          ref={gridRef}
          onDragOver={handleGridDragOver}
          onDragLeave={handleGridDragLeave}
          onDrop={handleGridDrop}
          onPointerDown={(e) => {
            // Drag-select (marquee) on empty canvas background (§4.3).
            // Widget pointer-downs stopPropagation, so this only fires
            // for background clicks.
            if (isPreview || widgets.length === 0) return;
            if ((e.target as HTMLElement).closest('button')) return;
            setInteraction({
              kind: 'marquee',
              startX: e.clientX,
              startY: e.clientY,
              curX: e.clientX,
              curY: e.clientY,
              additive: e.shiftKey,
              moved: false,
            });
          }}
          className="relative w-full grid"
          style={{
            gridTemplateColumns: `repeat(${config.columns}, minmax(0, 1fr))`,
            gridTemplateRows: `repeat(${totalRows}, ${config.rowHeight}px)`,
            gap: `${config.gap}px`,
            minHeight: `${config.rows * config.rowHeight + (config.rows - 1) * config.gap}px`,
          }}
        >
          {/* Alignment Grid Overlay — main grid plus its sub-grid.
              Main lines are white at a readable (not faint) opacity;
              each main cell is divided into 8 sub-cells whose lines use
              the theme's ice colour, so the two grids read as different
              things at a glance. */}
          {!isPreview && showGrid && (
            <div
              className="absolute inset-0 grid pointer-events-none z-0"
              style={{
                gridTemplateColumns: `repeat(${config.columns}, minmax(0, 1fr))`,
                gridTemplateRows: `repeat(${totalRows}, ${config.rowHeight}px)`,
                gap: `${config.gap}px`,
              }}
              aria-hidden="true"
            >
              {gridCells.map((idx) => (
                <div
                  key={idx}
                  className="border border-dashed border-white/[0.14] rounded-[3px]"
                  style={{
                    backgroundImage: `linear-gradient(to right, ${subGridLineColor} 1px, transparent 1px), linear-gradient(to bottom, ${subGridLineColor} 1px, transparent 1px)`,
                    backgroundSize: '12.5% 12.5%',
                  }}
                />
              ))}
            </div>
          )}

          {/* Empty Canvas Prompt */}
          {widgets.length === 0 && !catalogGhost && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center text-center p-6 pointer-events-auto">
              <div className="max-w-sm">
                <p className="font-lcars text-2xl tracking-wider mb-1.5" style={{ color: theme.colors.primary }}>
                  Empty LCARS Grid
                </p>
                <p className="text-sm text-neutral-400 mb-5 leading-relaxed">
                  Drag any elbow, bar, button, slider, or telemetry module from the left palette onto this grid, or load a starter layout.
                </p>
                <div className="flex items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onOpenTemplates}
                    className="px-4 py-2 text-xs font-semibold text-black rounded-md transition-opacity hover:opacity-90 whitespace-nowrap"
                    style={{ backgroundColor: theme.colors.primary }}
                  >
                    Load Starter Template
                  </button>
                  <button
                    type="button"
                    onClick={() => onDropNewWidget('elbow', 1, 1)}
                    className="px-4 py-2 text-xs font-medium text-neutral-200 bg-[#171A22] border border-[#2C3140] rounded-md hover:bg-[#1F2330] transition-colors inline-flex items-center gap-1.5 whitespace-nowrap"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Add Elbow Frame
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Snap Preview Ghost for Drag / Resize / Palette Drop */}
          {!isPreview && activePreviewRect && (
            <div
              className="pointer-events-none z-30 rounded-lg border-2 border-dashed flex items-center justify-center transition-all duration-75"
              style={{
                gridColumn: `${activePreviewRect.col} / span ${activePreviewRect.colSpan}`,
                gridRow: `${activePreviewRect.row} / span ${activePreviewRect.rowSpan}`,
                ...subGridPxStyle(activePreviewRect),
                borderColor: hasOverlapWarning ? '#F59E0B' : theme.colors.ice,
                backgroundColor: hasOverlapWarning
                  ? 'rgba(245, 158, 11, 0.14)'
                  : 'rgba(153, 204, 255, 0.12)',
              }}
            >
              <span className="font-code text-[11px] font-semibold px-2 py-0.5 rounded bg-black/85 text-white tabular-nums">
                {ghostLabel}
              </span>
            </div>
          )}

          {/* Marquee selection box (§4.3) */}
          {!isPreview && marqueeBox && (
            <div
              className="pointer-events-none z-30 absolute rounded-[3px] border border-dashed"
              style={{
                left: marqueeBox.left,
                top: marqueeBox.top,
                width: marqueeBox.width,
                height: marqueeBox.height,
                borderColor: theme.colors.ice,
                backgroundColor: 'rgba(153, 204, 255, 0.10)',
              }}
            />
          )}

          {/* Rendered LCARS Widgets */}
          {visibleWidgets.map((widget, arrayIndex) => {
            const isSelected = !isPreview && selectedIds.includes(widget.id);
            const isLastSelected =
              !isPreview && selectedIds[selectedIds.length - 1] === widget.id;
            const inMoveGroup =
              moveInteraction !== null &&
              moveInteraction.moved &&
              moveInteraction.groupIds.includes(widget.id);
            const isBeingResized =
              interaction?.kind === 'resize' && interaction.widgetId === widget.id;

            const dCol8 =
              moveInteraction && inMoveGroup
                ? rectToEighths(moveInteraction.preview).col8 -
                  rectToEighths(moveInteraction.orig).col8
                : 0;
            const dRow8 =
              moveInteraction && inMoveGroup
                ? rectToEighths(moveInteraction.preview).row8 -
                  rectToEighths(moveInteraction.orig).row8
                : 0;
            const displayRect =
              isBeingResized && interaction?.kind === 'resize'
                ? interaction.preview
                : inMoveGroup
                  ? shiftRectEighths(widget, dCol8, dRow8)
                  : widget;

            // Snap-off smooth drag: the widget translates with the pointer.
            const smoothOffset =
              moveInteraction && !moveInteraction.snap && inMoveGroup
                ? { x: moveInteraction.offsetX, y: moveInteraction.offsetY }
                : null;

            return (
              <div
                key={widget.id}
                onPointerDown={(e) => {
                  if (isPreview) return;
                  if ((e.target as HTMLElement).dataset.handle) return;
                  e.stopPropagation();
                  if (e.shiftKey) {
                    // Shift-click toggles membership in the selection.
                    onSelectWidgets(
                      selectedIds.includes(widget.id)
                        ? selectedIds.filter((id) => id !== widget.id)
                        : [...selectedIds, widget.id],
                    );
                    return;
                  }
                  // Clicking a selected widget keeps the group selected so
                  // a drag moves the whole group.
                  const groupIds = selectedIds.includes(widget.id)
                    ? selectedIds
                    : [widget.id];
                  if (!selectedIds.includes(widget.id)) onSelectWidgets([widget.id]);
                  if (widget.locked) return;
                  setInteraction({
                    kind: 'move',
                    widgetId: widget.id,
                    groupIds,
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: {
                      col: widget.col,
                      row: widget.row,
                      colSpan: widget.colSpan,
                      rowSpan: widget.rowSpan,
                    },
                    preview: {
                      col: widget.col,
                      row: widget.row,
                      colSpan: widget.colSpan,
                      rowSpan: widget.rowSpan,
                    },
                    moved: false,
                    offsetX: 0,
                    offsetY: 0,
                    snap: snapOn,
                  });
                }}
                className={`relative group min-w-0 min-h-0 ${
                  !isPreview ? 'select-none' : ''
                } ${widget.hidden && !isPreview ? 'opacity-40' : ''}`}
                style={{
                  gridColumn: `${displayRect.col} / span ${displayRect.colSpan}`,
                  gridRow: `${displayRect.row} / span ${displayRect.rowSpan}`,
                  ...subGridPxStyle(displayRect),
                  // Z-order (§4.3) is the widgets array order.
                  zIndex: arrayIndex + 10,
                  opacity:
                    inMoveGroup
                      ? (widget.opacity ?? 1) * 0.88
                      : (widget.opacity ?? 1),
                  padding: `${widget.padding ?? 0}px`,
                  transform: smoothOffset
                    ? `translate(${smoothOffset.x}px, ${smoothOffset.y}px)`
                    : undefined,
                }}
              >
                <LcarsWidgetRenderer
                  widget={widget}
                  theme={theme}
                  isPreview={isPreview}
                  widgetHeightPx={
                    (displayRect.rowSpan +
                      (displayRect.rowSpanOff ?? 0) / SUB_GRID_DIVISIONS) *
                      (config.rowHeight + config.gap) -
                    config.gap
                  }
                  onUpdateWidget={onUpdateWidget}
                  onPlayTone={onPlayTone}
                  onTriggerRedAlert={onTriggerRedAlert}
                  liveData={liveData}
                />

                {/* Edit-Mode Selection & Hover Frame */}
                {!isPreview && (
                  <div
                    className={`absolute inset-0 pointer-events-none rounded-[6px] transition-all duration-100 ${
                      isSelected
                        ? 'ring-2 ring-white ring-offset-1 ring-offset-black'
                        : 'group-hover:ring-1 group-hover:ring-white/45'
                    } ${widget.hidden ? 'ring-1 ring-dashed ring-white/50' : ''}`}
                  />
                )}

                {/* Locked badge (§4.3) */}
                {!isPreview && widget.locked && (
                  <div
                    className="absolute top-1 left-1 z-40 p-0.5 rounded bg-black/70 text-neutral-300 pointer-events-none"
                    title="Locked — unlock in the Inspector to move or edit"
                  >
                    <Lock className="w-3 h-3" />
                  </div>
                )}

                {/* Hidden badge (§4.3) */}
                {!isPreview && widget.hidden && (
                  <span className="absolute bottom-1 left-1 z-40 px-1 py-px rounded bg-black/70 text-[9px] font-semibold text-neutral-300 pointer-events-none">
                    HIDDEN
                  </span>
                )}

                {/* Sub-grid marker: informational, not an error. A widget
                    placed or sized in eighth steps sits off the main grid
                    by design — e.g. a pill button flush to an elbow sweep.
                    The chip names the offset; the Inspector has the
                    details and a snap-back-to-main-grid button. */}
                {!isPreview && isOffMainGrid(widget) && (
                  <span
                    className="absolute bottom-1 right-1 z-40 px-1 py-px rounded bg-black/70 text-[9px] font-semibold pointer-events-none"
                    style={{ color: theme.colors.ice }}
                    title={`Off the main grid (${describeSubGridOffset(widget) ?? ''}) — placed on sub-grid eighths, e.g. to sit flush on an elbow sweep`}
                  >
                    ⅛
                  </span>
                )}

                {/* Quick Actions & Resize Handles for the last-selected widget */}
                {isLastSelected && !widget.locked && (
                  <>
                    <div
                      data-handle="actions"
                      className="absolute -top-7 right-0 flex items-center gap-1 bg-[#141720] border border-[#2C3242] rounded-md p-0.5 shadow-lg z-40"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <span className="font-code text-[10px] text-neutral-400 px-1.5 tabular-nums">
                        {displayRect.colSpan}
                        {displayRect.colSpanOff ? `+${displayRect.colSpanOff}/8` : ''}×
                        {displayRect.rowSpan}
                        {displayRect.rowSpanOff ? `+${displayRect.rowSpanOff}/8` : ''}
                      </span>
                      <button
                        type="button"
                        title="Duplicate (Ctrl+D)"
                        onClick={() => onDuplicateWidget(widget.id)}
                        className="p-1 text-neutral-300 hover:text-white hover:bg-[#232836] rounded transition-colors"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        title="Delete (Del)"
                        onClick={() => onDeleteWidgets(selectedIds.length > 0 ? selectedIds : [widget.id])}
                        className="p-1 text-neutral-300 hover:text-red-400 hover:bg-[#232836] rounded transition-colors"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* Right Edge Resize Handle */}
                    <div
                      data-handle="resize-e"
                      title="Drag to resize width"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setInteraction({
                          kind: 'resize',
                          widgetId: widget.id,
                          edge: 'e',
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                          preview: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                        });
                      }}
                      className="absolute top-2 bottom-2 -right-1.5 w-3 cursor-ew-resize z-30 flex items-center justify-center"
                    >
                      <div className="w-1 h-5 rounded-full bg-white shadow" />
                    </div>

                    {/* Bottom Edge Resize Handle */}
                    <div
                      data-handle="resize-s"
                      title="Drag to resize height"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setInteraction({
                          kind: 'resize',
                          widgetId: widget.id,
                          edge: 's',
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                          preview: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                        });
                      }}
                      className="absolute left-2 right-2 -bottom-1.5 h-3 cursor-ns-resize z-30 flex items-center justify-center"
                    >
                      <div className="h-1 w-5 rounded-full bg-white shadow" />
                    </div>

                    {/* Bottom-Right Corner Resize Handle */}
                    <div
                      data-handle="resize-se"
                      title="Drag to resize width and height"
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        setInteraction({
                          kind: 'resize',
                          widgetId: widget.id,
                          edge: 'se',
                          startX: e.clientX,
                          startY: e.clientY,
                          orig: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                          preview: {
                            col: widget.col,
                            row: widget.row,
                            colSpan: widget.colSpan,
                            rowSpan: widget.rowSpan,
                          },
                        });
                      }}
                      className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-[3px] bg-white border border-black cursor-nwse-resize z-40 shadow"
                    />
                  </>
                )}
              </div>
            );
          })}
        </div>
        </div>
      </div>
    </div>
  );
};
