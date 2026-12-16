import React from 'react';
import type { LcarsThemePalette, LcarsWidget } from '../../types/lcars';
import { flowDashPattern, type FlowLineBox } from '../../utils/powerFlow';

export interface LaidFlowLine {
  widget: LcarsWidget;
  d: string | null;
  chipBox: FlowLineBox | null;
  issues: string[];
  baseColor: string;
  altColor: string;
  width: number;
  arrowSize: number;
  showArrow: boolean;
  idle: boolean;
  animate: boolean;
  alternate: boolean;
  duration: number | null;
  labelText: string | null;
  labelX: number;
  labelY: number;
  labelAnchor: 'start' | 'middle' | 'end';
  labelSize: number;
  /** Endpoint anchor points (canvas px) for drag handles. */
  start: { x: number; y: number } | null;
  end: { x: number; y: number } | null;
  /** One/both ends not attached to a node: dashed, dimmed, no error text. */
  disconnected: boolean;
  /** Snap-target box to highlight while dragging an end near a node. */
  snapBox: FlowLineBox | null;
  snapAnchor: { x: number; y: number } | null;
}

interface CanvasFlowLineOverlayProps {
  laidFlowLines: LaidFlowLine[];
  isPreview: boolean;
  selectedIds: string[];
  theme: LcarsThemePalette;
  onSelectWidgets: (ids: string[]) => void;
  onLineEndPointerDown?: (
    id: string,
    end: 'from' | 'to',
    e: React.PointerEvent,
  ) => void;
}

/**
 * Flow-line SVG overlay rendered over the grid, below widget cells.
 * Re-routes live as endpoints move or resize. A disconnected line
 * stays clearly visible and clickable — dimmed dashed stroke, small
 * neutral label, draggable endpoint handles when selected — never
 * invisible and never red error text. Dragging an end re-routes the
 * line live and highlights the AutoConnect snap target.
 */
export const CanvasFlowLineOverlay: React.FC<CanvasFlowLineOverlayProps> = ({
  laidFlowLines,
  isPreview,
  selectedIds,
  theme,
  onSelectWidgets,
  onLineEndPointerDown,
}) => {
  if (laidFlowLines.length === 0) return null;

  return (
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
        if (!l.d) return null;
        const dash = flowDashPattern(l.width);
        return (
          <g key={l.widget.id} opacity={l.disconnected ? 0.8 : l.idle ? 0.35 : 1}>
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
                l.disconnected
                  ? '7 6'
                  : l.animate && !l.alternate
                    ? `${dash.dash} ${dash.gap}`
                    : undefined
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
            {l.snapBox && (
              <rect
                x={l.snapBox.x0 - 3}
                y={l.snapBox.y0 - 3}
                width={l.snapBox.x1 - l.snapBox.x0 + 6}
                height={l.snapBox.y1 - l.snapBox.y0 + 6}
                rx="12"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2.5"
                strokeDasharray="8 5"
                opacity="0.9"
                style={{ pointerEvents: 'none' }}
              />
            )}
            {l.snapAnchor && (
              <circle
                cx={l.snapAnchor.x}
                cy={l.snapAnchor.y}
                r="13"
                fill="none"
                stroke="#ffffff"
                strokeWidth="2"
                opacity="0.65"
                style={{ pointerEvents: 'none' }}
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
      {/* Endpoint handles render last, above every line's fat click
          path, so a free end is always grabbable. */}
      {!isPreview && onLineEndPointerDown &&
        laidFlowLines
          .filter((l) => selectedIds.includes(l.widget.id) && l.start && l.end)
          .flatMap((l) =>
            (['from', 'to'] as const).map((end) => {
              const pt = end === 'from' ? l.start! : l.end!;
              return (
                <circle
                  key={`${l.widget.id}-${end}`}
                  cx={pt.x}
                  cy={pt.y}
                  r="9"
                  fill="#0a0c10"
                  stroke="#ffffff"
                  strokeWidth="2.5"
                  style={{ pointerEvents: 'auto', cursor: 'grab', touchAction: 'none' }}
                  onDragStart={(e) => e.preventDefault()}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onLineEndPointerDown(l.widget.id, end, e);
                  }}
                >
                  <title>Drag to connect</title>
                </circle>
              );
            }),
          )}
    </svg>
  );
};
