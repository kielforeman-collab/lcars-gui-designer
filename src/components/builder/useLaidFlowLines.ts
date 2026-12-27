import { useMemo } from 'react';
import { resolveColor } from '../../data/themes';
import type { LcarsThemePalette, LcarsWidget } from '../../types/lcars';
import type { GridRect } from '../../utils/grid';
import type { LiveData } from '../../utils/bindings';
import {
  type FlowLineBox,
  flowArrowSize,
  flowLineAnchor,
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
  nearestFlowLineTarget,
} from '../../utils/powerFlow';
import { resolveTypography } from '../../utils/typography';
import type { LaidFlowLine } from './CanvasFlowLineOverlay';
import type { CellMetrics, InteractionState } from './useCanvasInteraction';

interface UseLaidFlowLinesArgs {
  cellPx: { colStep: number; rowStep: number } | null;
  visibleWidgets: LcarsWidget[];
  displayRectFor: (widget: LcarsWidget) => {
    rect: GridRect;
    smoothOffset: { x: number; y: number } | null;
  };
  widgetPxRect: (rect: GridRect) => FlowLineBox | null;
  liveData?: LiveData;
  isPreview: boolean;
  theme: LcarsThemePalette;
  interaction: InteractionState | null;
  getCellMetrics: () => CellMetrics | null;
}

/**
 * Laid-out flow lines for the overlay (mini-plan Phase 2). Flow lines
 * are widgets in the document but have no grid cell of their own —
 * they span their endpoints — so they render here, in an SVG over the
 * grid, from the endpoints' live pixel boxes.
 */
export function useLaidFlowLines({
  cellPx,
  visibleWidgets,
  displayRectFor,
  widgetPxRect,
  liveData,
  isPreview,
  theme,
  interaction,
  getCellMetrics,
}: UseLaidFlowLinesArgs): LaidFlowLine[] {
  return useMemo(() => {
    if (!cellPx) return [];
    const byId = new Map(visibleWidgets.map((w) => [w.id, w]));
    const boxOf = (w: LcarsWidget): FlowLineBox | null => {
      const disp = displayRectFor(w);
      const box = widgetPxRect(disp.rect);
      if (!box) return null;
      if (disp.smoothOffset) {
        box.x0 += disp.smoothOffset.x;
        box.x1 += disp.smoothOffset.x;
        box.y0 += disp.smoothOffset.y;
        box.y1 += disp.smoothOffset.y;
      }
      return box;
    };
    const freePx = (free: { x: number; y: number }) => ({
      x: free.x * cellPx.colStep,
      y: free.y * cellPx.rowStep,
    });
    const pointBox = (pt: { x: number; y: number }): FlowLineBox => ({
      x0: pt.x, y0: pt.y, x1: pt.x, y1: pt.y,
    });
    // Live line-end drag: pointer point + AutoConnect snap target.
    const drag =
      interaction?.kind === 'line-end' && interaction.moved ? interaction : null;
    const dragMetrics = drag ? getCellMetrics() : null;
    const dragPx =
      drag && dragMetrics
        ? {
            x: (drag.curX - dragMetrics.rect.left) / dragMetrics.zoom,
            y: (drag.curY - dragMetrics.rect.top) / dragMetrics.zoom,
          }
        : null;

    const out: LaidFlowLine[] = [];
    for (const line of visibleWidgets.filter((w) => w.type === 'flow-line')) {
      const { issues } = flowLineReferencesValid(line, visibleWidgets);
      const from = line.flowLineFrom ? byId.get(line.flowLineFrom) : undefined;
      const to = line.flowLineTo ? byId.get(line.flowLineTo) : undefined;
      const cellBox = widgetPxRect(line);
      if (!cellBox) continue;
      // Resolve each end to a box: attached node, free dropped point,
      // or (legacy dangling) the stored cell edge — the line always
      // renders, visible and clickable, never an error chip.
      let fromBox = from ? boxOf(from) : null;
      let toBox = to ? boxOf(to) : null;
      let fromFace = line.flowLineFromFace ?? 'right';
      let toFace = line.flowLineToFace ?? 'left';
      let disconnected = !from || !to;
      if (!fromBox) {
        const pt = line.flowLineFromFree
          ? freePx(line.flowLineFromFree)
          : { x: cellBox.x0, y: (cellBox.y0 + cellBox.y1) / 2 };
        fromBox = pointBox(pt);
        fromFace = 'right';
      }
      if (!toBox) {
        const pt = line.flowLineToFree
          ? freePx(line.flowLineToFree)
          : { x: cellBox.x1, y: (cellBox.y0 + cellBox.y1) / 2 };
        toBox = pointBox(pt);
        toFace = 'left';
      }
      // While dragging an end, that end follows the pointer and
      // re-routes live; near a node it snaps to the node's face and
      // the target is highlighted.
      let snapBox: FlowLineBox | null = null;
      let snapAnchor: { x: number; y: number } | null = null;
      if (drag && dragPx && drag.widgetId === line.id) {
        const otherId = drag.end === 'from' ? line.flowLineTo : line.flowLineFrom;
        const candidates = visibleWidgets
          .filter(
            (w) =>
              w.type !== 'flow-line' && w.id !== line.id && w.id !== otherId && !w.hidden,
          )
          .map((w) => {
            const box = boxOf(w);
            return box ? { id: w.id, box } : null;
          })
          .filter((c): c is { id: string; box: FlowLineBox } => c != null);
        const snap = nearestFlowLineTarget(dragPx, candidates);
        const endPt = snap ? snap.anchor : dragPx;
        if (snap) {
          snapBox = candidates.find((c) => c.id === snap.id)?.box ?? null;
          snapAnchor = snap.anchor;
        }
        if (drag.end === 'from') {
          fromBox = pointBox(endPt);
          fromFace = snap ? snap.face : 'right';
        } else {
          toBox = pointBox(endPt);
          toFace = snap ? snap.face : 'left';
        }
        disconnected = !snap;
      }
      const watts = disconnected
        ? 0
        : flowLineWatts(line, visibleWidgets, liveData, isPreview);
      const typo = resolveTypography(line);
      const labelSize = Math.max(9, typo.sublabel);
      const labelText = disconnected
        ? isPreview
          ? ''
          : 'not connected'
        : flowLineLabelText(line, watts, flowLineSourceState(line, visibleWidgets), {
            hasPower: flowLineSourceHasPower(line, visibleWidgets, liveData, isPreview),
            stale: flowLineSourceStale(line, visibleWidgets, liveData, isPreview),
          });
      const laid = layoutFlowLine(fromBox, toBox, fromFace, toFace, labelText, labelSize);
      const colors = flowLineColors(line, visibleWidgets);
      const width = disconnected ? 3.5 : flowLineWidth(line, watts);
      out.push({
        widget: line,
        d: laid.d,
        labelText,
        labelX: laid.labelX,
        labelY: laid.labelY,
        labelAnchor: laid.labelAnchor,
        labelSize: disconnected ? 10 : labelSize,
        width,
        arrowSize: flowArrowSize(width),
        showArrow: !disconnected && line.flowLineShowArrow !== false,
        duration: disconnected ? null : flowLineDuration(line, watts),
        idle: watts < 50,
        baseColor: disconnected
          ? resolveColor(theme, 'muted')
          : resolveColor(theme, colors.base),
        altColor: resolveColor(theme, colors.alt),
        animate: !disconnected && line.animated !== false && flowLineDuration(line, watts) != null,
        alternate: line.flowLineAlternateColors !== false,
        issues,
        chipBox: null,
        start: flowLineAnchor(fromBox, fromFace),
        end: flowLineAnchor(toBox, toFace),
        disconnected,
        snapBox,
        snapAnchor,
      });
    }
    return out;
  }, [cellPx, visibleWidgets, displayRectFor, widgetPxRect, liveData, isPreview, theme, interaction, getCellMetrics]);
}
