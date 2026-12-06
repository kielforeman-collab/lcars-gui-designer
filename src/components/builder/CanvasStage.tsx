import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Copy, Lock, Plus, Trash2 } from 'lucide-react';
import { getCatalogItem } from '../../data/catalog';
import { resolveColor } from '../../data/themes';
import {
  CanvasConfig,
  LcarsThemePalette,
  LcarsWidget,
  WidgetType,
} from '../../types/lcars';
import {
  flowArrowSize,
  flowDashPattern,
  flowLineColors,
  flowLineDuration,
  flowLineLabelText,
  flowLineReferencesValid,
  flowLineSourceHasPower,
  flowLineSourceStale,
  flowLineSourceState,
  flowLineWatts,
  flowLineWidth,
  layoutFlowLine,
  type FlowLineBox,
} from '../../utils/powerFlow';
import {
  groupFrameRect,
  groupMoveIds,
} from '../../utils/groups';
import { resolveTypography } from '../../utils/typography';
import {
  clampRect,
  computeRequiredRows,
  describeSubGridOffset,
  GridRect,
  isOffMainGrid,
  rectFromEighths,
  rectToEighths,
  rectsOverlapEighths,
  shiftRectEighths,
  subGridPxOffsets,
  SUB_GRID_DIVISIONS,
  widgetRect,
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

  /**
   * Laid-out flow lines for the overlay (mini-plan Phase 2). Flow lines
   * are widgets in the document but have no grid cell of their own —
   * they span their endpoints — so they render here, in an SVG over the
   * grid, from the endpoints' live pixel boxes. A dangling line (an
   * endpoint deleted or never picked) renders nothing on the canvas in
   * preview; in the editor it gets a warning chip at its stored cell so
   * it stays findable. The overlay sits below the widget cells (z-5
   * vs their z-10+), so lines run under node boxes, like the old
   * power-flow widget's edges.
   */
  const laidFlowLines = useMemo(() => {
    if (!cellPx) return [];
    const byId = new Map(visibleWidgets.map((w) => [w.id, w]));
    const out: {
      widget: LcarsWidget;
      d: string;
      labelText: string;
      labelX: number;
      labelY: number;
      labelAnchor: 'start' | 'end';
      labelSize: number;
      width: number;
      arrowSize: number;
      showArrow: boolean;
      duration: number | null;
      idle: boolean;
      baseColor: string;
      altColor: string;
      animate: boolean;
      alternate: boolean;
      issues: string[];
      chipBox: FlowLineBox | null;
    }[] = [];
    for (const line of visibleWidgets.filter((w) => w.type === 'flow-line')) {
      const { valid, issues } = flowLineReferencesValid(line, visibleWidgets);
      const from = line.flowLineFrom ? byId.get(line.flowLineFrom) : undefined;
      const to = line.flowLineTo ? byId.get(line.flowLineTo) : undefined;
      if (!valid || !from || !to) {
        // Dangling in the editor: a warning chip at the stored cell.
        // In preview it stays invisible — a broken line is an editing
        // problem, not something to show on the screen.
        out.push({
          widget: line,
          d: '',
          labelText: '',
          labelX: 0,
          labelY: 0,
          labelAnchor: 'start',
          labelSize: 12,
          width: 3,
          arrowSize: flowArrowSize(3),
          showArrow: line.flowLineShowArrow !== false,
          duration: null,
          idle: true,
          baseColor: '',
          altColor: '',
          animate: false,
          alternate: false,
          issues,
          chipBox: isPreview ? null : widgetPxRect(line),
        });
        continue;
      }
      const fromDisp = displayRectFor(from);
      const toDisp = displayRectFor(to);
      const fromBox = widgetPxRect(fromDisp.rect);
      const toBox = widgetPxRect(toDisp.rect);
      if (!fromBox || !toBox) continue;
      // Snap-off smooth drag: the endpoint translates with the pointer,
      // so the line's end moves with it.
      if (fromDisp.smoothOffset) {
        fromBox.x0 += fromDisp.smoothOffset.x;
        fromBox.x1 += fromDisp.smoothOffset.x;
        fromBox.y0 += fromDisp.smoothOffset.y;
        fromBox.y1 += fromDisp.smoothOffset.y;
      }
      if (toDisp.smoothOffset) {
        toBox.x0 += toDisp.smoothOffset.x;
        toBox.x1 += toDisp.smoothOffset.x;
        toBox.y0 += toDisp.smoothOffset.y;
        toBox.y1 += toDisp.smoothOffset.y;
      }
      const watts = flowLineWatts(line, visibleWidgets, liveData, isPreview);
      const typo = resolveTypography(line);
      const labelSize = Math.max(9, typo.sublabel);
      const labelText = flowLineLabelText(line, watts, flowLineSourceState(line, visibleWidgets), {
        hasPower: flowLineSourceHasPower(line, visibleWidgets, liveData, isPreview),
        stale: flowLineSourceStale(line, visibleWidgets, liveData, isPreview),
      });
      const laid = layoutFlowLine(
        fromBox,
        toBox,
        line.flowLineFromFace ?? 'right',
        line.flowLineToFace ?? 'left',
        labelText,
        labelSize,
      );
      const colors = flowLineColors(line, visibleWidgets);
      const idle = watts < 50;
      const duration = flowLineDuration(line, watts);
      const width = flowLineWidth(line, watts);
      out.push({
        widget: line,
        d: laid.d,
        labelText,
        labelX: laid.labelX,
        labelY: laid.labelY,
        labelAnchor: laid.labelAnchor,
        labelSize,
        width,
        // The arrowhead scales with the line: a fixed 14 px marker is
        // swallowed whole by the round cap once the line passes ~20 px.
        arrowSize: flowArrowSize(width),
        // `flowLineShowArrow: false` hides the arrowhead entirely
        // (default on): at big widths the scaled-up arrow can look
        // odd, so a clean line is an option.
        showArrow: line.flowLineShowArrow !== false,
        duration,
        idle,
        baseColor: resolveColor(theme, colors.base),
        altColor: resolveColor(theme, colors.alt),
        animate: line.animated !== false && duration != null,
        alternate: line.flowLineAlternateColors !== false,
        issues: [],
        chipBox: null,
      });
    }
    return out;
  }, [cellPx, visibleWidgets, displayRectFor, widgetPxRect, liveData, isPreview, theme]);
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
            const isBeingResized =
              interaction?.kind === 'resize' && interaction.widgetId === widget.id;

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

          {/* Flow-line overlay (mini-plan Phase 2). Lines are drawn in
              one SVG over the grid, below the widget cells, from the
              endpoints' live pixel boxes — so a line re-routes the
              moment either endpoint moves or resizes. Clicking a line
              (editor only) selects it; the wide transparent hit path
              makes thin lines clickable. Dangling lines show a warning
              chip at their stored cell instead of a line. */}
          {laidFlowLines.length > 0 && (
            <svg
              className="absolute inset-0 z-[5] pointer-events-none"
              width="100%"
              height="100%"
              aria-hidden="true"
            >
              <defs>
                {laidFlowLines
                  .filter((l) => l.d && l.showArrow)
                  .map((l) => (
                    <marker
                      key={`arrow-${l.widget.id}`}
                      id={`fl-arrow-${l.widget.id}`}
                      viewBox="0 0 14 14"
                      refX="11"
                      refY="7"
                      markerWidth={l.arrowSize}
                      markerHeight={l.arrowSize}
                      markerUnits="userSpaceOnUse"
                      orient="auto-start-reverse"
                    >
                      <path d="M 0 0 L 14 7 L 0 14 z" fill={l.baseColor} />
                    </marker>
                  ))}
              </defs>
              {laidFlowLines.map((l) => {
                const isSelected = !isPreview && selectedIds.includes(l.widget.id);
                if (!l.d) {
                  // Dangling line: warning chip at the stored cell.
                  if (!l.chipBox) return null;
                  return (
                    <g key={l.widget.id}>
                      <foreignObject
                        x={l.chipBox.x0}
                        y={l.chipBox.y0}
                        width={Math.max(180, l.chipBox.x1 - l.chipBox.x0)}
                        height={22}
                        style={{ pointerEvents: 'auto' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectWidgets([l.widget.id]);
                        }}
                      >
                        <div
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-black/85 text-[10px] font-semibold whitespace-nowrap cursor-pointer"
                          style={{
                            color: theme.colors.alert,
                            border: `1px solid ${theme.colors.alert}`,
                          }}
                          title={l.issues.join('; ')}
                        >
                          ⚠ FLOW LINE — {l.issues[0] ?? 'missing endpoint'}
                        </div>
                      </foreignObject>
                    </g>
                  );
                }
                // The dash pattern scales with the line width
                // (flowDashPattern): a fixed 6 6 pattern with round caps
                // closes its gaps entirely once the line is 6 px wide,
                // and the animation vanishes into a solid line.
                const dash = flowDashPattern(l.width);
                return (
                  <g key={l.widget.id} opacity={l.idle ? 0.35 : 1}>
                    {isSelected && (
                      <path
                        d={l.d}
                        fill="none"
                        stroke="#ffffff"
                        strokeWidth={l.width + 6}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        opacity={0.25}
                      />
                    )}
                    <path
                      d={l.d}
                      fill="none"
                      stroke={l.baseColor}
                      strokeWidth={l.width}
                      strokeLinejoin="round"
                      strokeLinecap="round"
                      strokeDasharray={
                        l.animate && !l.alternate ? `${dash.dash} ${dash.gap}` : undefined
                      }
                      markerEnd={l.showArrow ? `url(#fl-arrow-${l.widget.id})` : undefined}
                    >
                      {l.animate && !l.alternate && l.duration != null && (
                        <animate
                          attributeName="stroke-dashoffset"
                          from="0"
                          to={`-${dash.period}`}
                          dur={`${l.duration}s`}
                          repeatCount="indefinite"
                        />
                      )}
                    </path>
                    {l.animate && l.alternate && l.duration != null && (
                      <path
                        d={l.d}
                        fill="none"
                        stroke={l.altColor}
                        strokeWidth={l.width}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        strokeDasharray={`${dash.dash} ${dash.gap}`}
                      >
                        <animate
                          attributeName="stroke-dashoffset"
                          from="0"
                          to={`-${dash.period}`}
                          dur={`${l.duration}s`}
                          repeatCount="indefinite"
                        />
                      </path>
                    )}
                    {/* Wide transparent hit path, so a thin line is
                        clickable (editor only). */}
                    {!isPreview && (
                      <path
                        d={l.d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={Math.max(l.width + 10, 14)}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                        style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          onSelectWidgets([l.widget.id]);
                        }}
                      />
                    )}
                    {l.labelText && (
                      <text
                        x={l.labelX}
                        y={l.labelY}
                        textAnchor={l.labelAnchor}
                        fill={theme.textOnDark}
                        fontSize={l.labelSize}
                        fontFamily="JetBrains Mono, monospace"
                        letterSpacing="1"
                        stroke={theme.background}
                        strokeWidth="3"
                        paintOrder="stroke"
                        style={{ pointerEvents: 'none' }}
                      >
                        {l.labelText}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
          )}
        </div>
        </div>
      </div>
    </div>
  );
};
