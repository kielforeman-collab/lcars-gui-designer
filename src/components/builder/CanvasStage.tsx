import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Lock, Plus, Trash2 } from 'lucide-react';
import {
  CanvasConfig,
  LcarsThemePalette,
  LcarsWidget,
  WidgetType,
} from '../../types/lcars';
import type { FlowLineBox } from '../../utils/powerFlow';
import {
  groupFrameRect,
  groupMoveIds,
} from '../../utils/groups';
import {
  computeRequiredRows,
  describeSubGridOffset,
  GridRect,
  isOffMainGrid,
  rectToEighths,
  rectsOverlapEighths,
  shiftRectEighths,
  subGridPxOffsets,
  SUB_GRID_DIVISIONS,
  widgetRect,
} from '../../utils/grid';
import { LcarsTone } from '../../utils/sound';
import { LcarsWidgetRenderer } from '../lcars/LcarsWidgetRenderer';
import { CanvasFlowLineOverlay } from './CanvasFlowLineOverlay';
import { useCanvasInteraction } from './useCanvasInteraction';
import { useLaidFlowLines } from './useLaidFlowLines';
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
  onUpdateWidgets: _onUpdateWidgets,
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
  // A CSS scale transform does not change layout height, so the wrapper is
  // sized from the measured frame height times the zoom factor.
  const [frameHeight, setFrameHeight] = useState(0);
  const activeZoom = isPreview ? 1 : zoom;
  const snapOn = config.snapToGrid !== false;

  const {
    interaction,
    setInteraction,
    catalogGhost,
    getCellMetrics,
    handleGridDragOver,
    handleGridDragLeave,
    handleGridDrop,
  } = useCanvasInteraction({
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
  });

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
  }, []);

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
   * on-grid widgets render exactly as before. The drag ghost uses
   * this same function — and must be `relative` for `left`/`top` to
   * apply — or the ghost and the widget diverge by the offset.
   */
  const subGridPxStyle = useCallback(
    (rect: GridRect): React.CSSProperties => {
      if (!cellPx || !isOffMainGrid(rect)) return {};
      const off = subGridPxOffsets(rect, cellPx.colStep, cellPx.rowStep);
      const style: React.CSSProperties = {};
      if (off.left) style.left = off.left;
      if (off.top) style.top = off.top;
      if (off.widthExtra) {
        style.width = `calc(100% + ${off.widthExtra}px)`;
      }
      if (off.heightExtra) {
        style.height = `calc(100% + ${off.heightExtra}px)`;
      }
      return style;
    },
    [cellPx],
  );

  const totalRows = useMemo(() => {
    const base = computeRequiredRows(widgets, config.rows);
    if (interaction && (interaction.kind === 'move' || interaction.kind === 'resize')) {
      const bottom = interaction.preview.row + interaction.preview.rowSpan - 1;
      return Math.max(base, bottom + 1);
    }
    if (catalogGhost) {
      const bottom = catalogGhost.row + catalogGhost.rowSpan - 1;
      return Math.max(base, bottom + 1);
    }
    return isPreview ? base : base + 1;
  }, [widgets, config.rows, interaction, catalogGhost, isPreview]);

  const moveInteraction = interaction?.kind === 'move' ? interaction : null;

  /**
   * The rect a widget renders at right now — the drag/resize preview
   * while an interaction is live, the stored rect otherwise — plus the
   * smooth pointer offset for snap-off drags. The widget map and the
   * flow-line overlay both use this, so lines follow their endpoints
   * live, during a drag as well as after it.
   *
   * A group (mini-plan Phase 3) renders at its derived frame — the
   * children's bounding box — so the frame follows a child dragged
   * inside it, and follows the children during a group drag. The
   * `plain` helper is the non-group branch, reused for the children
   * so the frame never recurses through a nested group (v1 has no
   * nesting; a group-typed child is measured by its stored rect).
   */
  const displayRectFor = useCallback(
    (widget: LcarsWidget): { rect: GridRect; smoothOffset: { x: number; y: number } | null } => {
      const plain = (w: LcarsWidget): { rect: GridRect; smoothOffset: { x: number; y: number } | null } => {
        const inMoveGroup =
          moveInteraction !== null &&
          moveInteraction.moved &&
          moveInteraction.groupIds.includes(w.id);
        const isBeingResized =
          interaction?.kind === 'resize' && interaction.widgetId === w.id;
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
        const rect =
          isBeingResized && interaction?.kind === 'resize'
            ? interaction.preview
            : inMoveGroup
              ? shiftRectEighths(w, dCol8, dRow8)
              : w;
        const smoothOffset =
          moveInteraction && !moveInteraction.snap && inMoveGroup
            ? { x: moveInteraction.offsetX, y: moveInteraction.offsetY }
            : null;
        return { rect, smoothOffset };
      };
      if (widget.type === 'group') {
        const rect = groupFrameRect(widget, widgets, config, (child) =>
          child.type === 'group' ? widgetRect(child) : plain(child).rect,
        );
        // Snap-off group drag: the frame translates with the pointer,
        // exactly like the children do.
        const smoothOffset =
          moveInteraction !== null &&
          !moveInteraction.snap &&
          moveInteraction.moved &&
          moveInteraction.groupIds.includes(widget.id)
            ? { x: moveInteraction.offsetX, y: moveInteraction.offsetY }
            : null;
        return { rect, smoothOffset };
      }
      return plain(widget);
    },
    [interaction, moveInteraction, widgets, config],
  );

  /**
   * Pixel box of a grid rect, in unscaled canvas px. A widget spanning
   * colSpan columns is colSpan*colStep − gap wide (the gaps between its
   * own columns are inside it); sub-grid eighths shift/extend it the
   * same way subGridPxStyle does for the cell divs.
   */
  const widgetPxRect = useCallback(
    (rect: GridRect): FlowLineBox | null => {
      if (!cellPx) return null;
      const x0 =
        (rect.col - 1) * cellPx.colStep +
        ((rect.colOff ?? 0) / SUB_GRID_DIVISIONS) * cellPx.colStep;
      const y0 =
        (rect.row - 1) * cellPx.rowStep +
        ((rect.rowOff ?? 0) / SUB_GRID_DIVISIONS) * cellPx.rowStep;
      const x1 =
        x0 +
        rect.colSpan * cellPx.colStep -
        config.gap +
        ((rect.colSpanOff ?? 0) / SUB_GRID_DIVISIONS) * cellPx.colStep;
      const y1 =
        y0 +
        rect.rowSpan * cellPx.rowStep -
        config.gap +
        ((rect.rowSpanOff ?? 0) / SUB_GRID_DIVISIONS) * cellPx.rowStep;
      return { x0, y0, x1, y1 };
    },
    [cellPx, config.gap],
  );

  const laidFlowLines = useLaidFlowLines({
    cellPx,
    visibleWidgets,
    displayRectFor,
    widgetPxRect,
    liveData,
    isPreview,
    theme,
    interaction,
    getCellMetrics,
  });
  const activePreviewRect =
    moveInteraction && moveInteraction.snap ? moveInteraction.preview : catalogGhost;
  const hasOverlapWarning = useMemo(() => {
    if (!activePreviewRect) return false;
    const ignoreIds = moveInteraction?.groupIds ?? [];
    return widgets.some((w) => {
      if (ignoreIds.includes(w.id)) return false;
      // A child dragged inside its own group is not an overlap: the
      // group frame surrounds its children by design (Phase 3).
      if (
        w.type === 'group' &&
        (w.groupChildren ?? []).some((id) => ignoreIds.includes(id))
      ) {
        return false;
      }
      return rectsOverlapEighths(activePreviewRect, w);
    });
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

          {/* Snap Preview Ghost for Drag / Resize / Palette Drop.
              `relative` is load-bearing: subGridPxStyle positions the
              ghost with left/top, which a statically-positioned div
              ignores — before this fix the ghost sat on the whole-cell
              origin while the (relative) widget shifted by its offset,
              so the dotted box was always up-left of the widget.
              transition-colors only, so left/top snap instantly with
              the widget instead of easing 75 ms behind it. */}
          {!isPreview && activePreviewRect && (
            <div
              className="relative pointer-events-none z-30 rounded-lg border-2 border-dashed flex items-center justify-center transition-colors duration-75"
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

          {/* Rendered LCARS Widgets — flow lines are not grid cells;
              they render in the overlay below, spanning their endpoints. */}
          {visibleWidgets.filter((w) => w.type !== 'flow-line').map((widget, arrayIndex) => {
            const isSelected = !isPreview && selectedIds.includes(widget.id);
            const isLastSelected =
              !isPreview && selectedIds[selectedIds.length - 1] === widget.id;
            const inMoveGroup =
              moveInteraction !== null &&
              moveInteraction.moved &&
              moveInteraction.groupIds.includes(widget.id);

            const { rect: displayRect, smoothOffset } = displayRectFor(widget);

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
                  // A group drag moves the frame and every child with it
                  // (Phase 3). The drag starts from the group's derived
                  // frame, not its stored rect — the stored rect goes
                  // stale the moment a child is dragged inside, and
                  // starting from it would make the ghost jump.
                  const moveIds =
                    widget.type === 'group'
                      ? groupMoveIds(widget, widgets)
                      : groupIds;
                  const moveOrig =
                    widget.type === 'group'
                      ? groupFrameRect(widget, widgets, config)
                      : widgetRect(widget);
                  // Start from the widget's full rect, sub-grid offsets
                  // included — dropping them makes the ghost jump back
                  // onto the main grid and the widget land away from it.
                  setInteraction({
                    kind: 'move',
                    widgetId: widget.id,
                    groupIds: moveIds,
                    startX: e.clientX,
                    startY: e.clientY,
                    orig: moveOrig,
                    preview: moveOrig,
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
                  // Z-order (§4.3) is the widgets array order — except
                  // a group frame, which sits below every widget cell
                  // (Phase 3): its children are separate cells that must
                  // stay clickable above the frame, and the frame's own
                  // border is only a backdrop. Flow lines (z-5) paint
                  // over the frame border but under the node boxes.
                  zIndex: widget.type === 'group' ? 5 : arrayIndex + 10,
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
                  rowHeightPx={config.rowHeight}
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
                    details and a snap-back-to-main-grid button. A group
                    is measured by its derived frame (Phase 3). */}
                {!isPreview && isOffMainGrid(displayRect) && (
                  <span
                    className="absolute bottom-1 right-1 z-40 px-1 py-px rounded border border-dashed bg-black/70 text-[9px] font-semibold pointer-events-none"
                    style={{ color: theme.colors.ice, borderColor: theme.colors.ice }}
                    title={`Editor aid only — not part of the layout. Off the main grid (${describeSubGridOffset(displayRect) ?? ''}) — placed on sub-grid eighths, e.g. to sit flush on an elbow sweep`}
                  >
                    ⅛ off-grid
                  </span>
                )}

                {/* Quick Actions & Resize Handles for the last-selected widget.
                    Groups get the actions but no resize handles (Phase 3):
                    resizing a frame has no meaning while the frame is
                    derived from its children — resize the children. */}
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

                    {/* Right Edge Resize Handle — not for groups: the
                        frame is derived from the children, so resize
                        the children instead. */}
                    {widget.type !== 'group' && (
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
                            orig: widgetRect(widget),
                            preview: widgetRect(widget),
                          });
                        }}
                        className="absolute top-2 bottom-2 -right-1.5 w-3 cursor-ew-resize z-30 flex items-center justify-center"
                      >
                        <div className="w-1 h-5 rounded-full bg-white shadow" />
                      </div>
                    )}

                    {/* Bottom Edge Resize Handle */}
                    {widget.type !== 'group' && (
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
                            orig: widgetRect(widget),
                            preview: widgetRect(widget),
                          });
                        }}
                        className="absolute left-2 right-2 -bottom-1.5 h-3 cursor-ns-resize z-30 flex items-center justify-center"
                      >
                        <div className="h-1 w-5 rounded-full bg-white shadow" />
                      </div>
                    )}

                    {/* Bottom-Right Corner Resize Handle */}
                    {widget.type !== 'group' && (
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
                            orig: widgetRect(widget),
                            preview: widgetRect(widget),
                          });
                        }}
                        className="absolute -right-1.5 -bottom-1.5 w-3.5 h-3.5 rounded-[3px] bg-white border border-black cursor-nwse-resize z-40 shadow"
                      />
                    )}
                  </>
                )}
              </div>
            );
          })}

          <CanvasFlowLineOverlay
            laidFlowLines={laidFlowLines}
            isPreview={isPreview}
            selectedIds={selectedIds}
            theme={theme}
            onSelectWidgets={onSelectWidgets}
            onLineEndPointerDown={(id, end, e) => {
              onSelectWidgets([id]);
              setInteraction({
                kind: 'line-end',
                widgetId: id,
                end,
                startX: e.clientX,
                startY: e.clientY,
                curX: e.clientX,
                curY: e.clientY,
                moved: false,
              });
            }}
          />
        </div>
        </div>
      </div>
    </div>
  );
};
