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
}

interface CanvasFlowLineOverlayProps {
  laidFlowLines: LaidFlowLine[];
  isPreview: boolean;
  selectedIds: string[];
  theme: LcarsThemePalette;
  onSelectWidgets: (ids: string[]) => void;
}

/**
 * Flow-line SVG overlay rendered over the grid, below widget cells.
 * Re-routes live as endpoints move or resize; dangling lines render a
 * warning chip at their stored cell.
 */
export const CanvasFlowLineOverlay: React.FC<CanvasFlowLineOverlayProps> = ({
  laidFlowLines,
  isPreview,
  selectedIds,
  theme,
  onSelectWidgets,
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
        if (!l.d) {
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
  );
};
