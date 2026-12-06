import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Lock, Plus, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../../data/catalog';
import {
  CanvasConfig,
  LcarsThemePalette,
  LcarsWidget,
  WidgetType,
} from '../../types/lcars';
import { clampRect, computeRequiredRows, GridRect, rectsOverlap } from '../../utils/grid';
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
  onMoveWidgets: (ids: string[], dCol: number, dRow: number) => void;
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
          const dCols = Math.round(dx / metrics.colStep);
          const dRows = Math.round(dy / metrics.rowStep);
          const next = clampRect(
            {
              col: interaction.orig.col + dCols,
              row: interaction.orig.row + dRows,
              colSpan: interaction.orig.colSpan,
              rowSpan: interaction.orig.rowSpan,
            },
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
        const dCols =
          interaction.edge === 'e' || interaction.edge === 'se'
            ? Math.round(dx / metrics.colStep)
            : 0;
        const dRows =
          interaction.edge === 's' || interaction.edge === 'se'
            ? Math.round(dy / metrics.rowStep)
            : 0;

        const maxColSpan = config.columns - interaction.orig.col + 1;
        const nextColSpan = Math.max(1, Math.min(maxColSpan, interaction.orig.colSpan + dCols));
        const nextRowSpan = Math.max(1, Math.min(14, interaction.orig.rowSpan + dRows));

        setInteraction((prev) =>
          prev && prev.kind === 'resize'
            ? {
                ...prev,
                preview: {
                  ...interaction.orig,
                  colSpan: nextColSpan,
                  rowSpan: nextRowSpan,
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
          let dCols = interaction.preview.col - interaction.orig.col;
          let dRows = interaction.preview.row - interaction.orig.row;
          if (!interaction.snap && metrics) {
            dCols = Math.round(interaction.offsetX / metrics.colStep);
            dRows = Math.round(interaction.offsetY / metrics.rowStep);
          }
          if (dCols !== 0 || dRows !== 0) {
            onMoveWidgets(interaction.groupIds, dCols, dRows);
            onPlayTone('drop');
          }
        }
      } else if (interaction.kind === 'resize') {
        if (
          interaction.preview.colSpan !== interaction.orig.colSpan ||
          interaction.preview.rowSpan !== interaction.orig.rowSpan
        ) {
          onUpdateWidget(
            interaction.widgetId,
            {
              colSpan: interaction.preview.colSpan,
              rowSpan: interaction.preview.rowSpan,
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
                const wx0 = (w.col - 1) * metrics.colStep;
                const wy0 = (w.row - 1) * metrics.rowStep;
                const wx1 = wx0 + w.colSpan * metrics.colStep - config.gap;
                const wy1 = wy0 + w.rowSpan * metrics.rowStep - config.gap;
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
          {/* Faint Alignment Grid Overlay */}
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
                  className="border border-dashed border-white/[0.06] rounded-[3px]"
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
                borderColor: hasOverlapWarning ? '#F59E0B' : theme.colors.ice,
                backgroundColor: hasOverlapWarning
                  ? 'rgba(245, 158, 11, 0.14)'
                  : 'rgba(153, 204, 255, 0.12)',
              }}
            >
              <span className="font-code text-[11px] font-semibold px-2 py-0.5 rounded bg-black/85 text-white tabular-nums">
                C{activePreviewRect.col}:R{activePreviewRect.row} · {activePreviewRect.colSpan}×
                {activePreviewRect.rowSpan}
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

            const dCol = moveInteraction && inMoveGroup
              ? moveInteraction.preview.col - moveInteraction.orig.col
              : 0;
            const dRow = moveInteraction && inMoveGroup
              ? moveInteraction.preview.row - moveInteraction.orig.row
              : 0;
            const displayRect =
              isBeingResized && interaction?.kind === 'resize'
                ? interaction.preview
                : {
                    col: widget.col + dCol,
                    row: widget.row + dRow,
                    colSpan: widget.colSpan,
                    rowSpan: widget.rowSpan,
                  };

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
                    widget.rowSpan * config.rowHeight + (widget.rowSpan - 1) * config.gap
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

                {/* Quick Actions & Resize Handles for the last-selected widget */}
                {isLastSelected && !widget.locked && (
                  <>
                    <div
                      data-handle="actions"
                      className="absolute -top-7 right-0 flex items-center gap-1 bg-[#141720] border border-[#2C3242] rounded-md p-0.5 shadow-lg z-40"
                      onPointerDown={(e) => e.stopPropagation()}
                    >
                      <span className="font-code text-[10px] text-neutral-400 px-1.5 tabular-nums">
                        {widget.colSpan}×{widget.rowSpan}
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
