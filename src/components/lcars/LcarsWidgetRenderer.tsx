import React, { useEffect, useMemo, useRef, useState } from 'react';
import { resolveColor } from '../../data/themes';
import { CapStyle, LcarsThemePalette, LcarsWidget, WidgetBinding } from '../../types/lcars';
import { LcarsTone } from '../../utils/sound';
import { starfleetEmblemUrl } from '../../utils/assets';
import {
  DEMO_SNAPSHOT,
  knownPathForBinding,
  resolveBinding,
  worstStatus,
  type LiveData,
} from '../../utils/bindings';
import {
  DPAD_DECORATIVE_LINES,
  DPAD_SEGMENT_PATHS,
  DPAD_VIEWBOX,
  dpadLabelCentre,
  dpadLabelFontUnits,
  dpadSvgPx,
  dpadValueIsActive,
  resolveDpadSegments,
} from '../../utils/dpad';
import {
  ALERT_BARS,
  ALERT_BAR_STROKE_WIDTH,
  ALERT_CONDITION_PRESETS,
  ALERT_SHIELD_PATH,
  ALERT_VIEWBOX_H,
  ALERT_VIEWBOX_W,
  alertBarDelayMs,
  alertCycleMs,
  alertSvgSize,
  alertTextCentre,
  alertTextFontUnits,
  alertTrailColor,
} from '../../utils/alertSymbol';
import {
  ALERT_BAND_DASH_W,
  alertBandStyle,
  bandDashDelayMs,
  bandDashHeightForWidget,
  bandEffectiveGrow,
  bandEmblemSize,
  bandLayout,
  bandSingleRowHeight,
} from '../../utils/alertBand';
import {
  buildElbowPaths,
  elbowBarSide,
  elbowPillarSide,
} from '../../utils/elbowGeometry';
import {
  POWER_FLOW_INVERTER_ICON_H,
  POWER_FLOW_KIND_ALT_COLORS,
  POWER_FLOW_KIND_COLORS,
  POWER_FLOW_STRING_BAR_H,
  fitStateLine,
  flowArrowSize,
  flowDashPattern,
  formatPower,
  formatSecondary,
  inverterSpecForModel,
  inverterSpecLines,
  layoutPowerFlow,
  powerFlowReferencesValid,
  powerNodeContentHeight,
  powerNodeSpecLines,
  resolveSolarStrings,
  truncateText,
} from '../../utils/powerFlow';
import {
  LINE_CHART_MAX_SERIES,
  LINE_CHART_PLOT_PAD,
  LINE_CHART_TIME_RANGES,
  formatChartLegendValue,
  formatChartValue,
  lineChartDomain,
  lineChartGeometry,
  lineChartSeriesValues,
  lineChartStats,
  lineChartTicks,
  lineChartValueY,
  rollSeriesValues,
} from '../../utils/lineChart';
import {
  ResolvedTypography,
  resolveTypography,
  zoneFillFontSize,
} from '../../utils/typography';

interface LcarsWidgetRendererProps {
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  isPreview: boolean;
  onUpdateWidget: (id: string, patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onPlayTone: (tone: LcarsTone) => void;
  onTriggerRedAlert?: () => void;
  /** Rendered pixel height of this widget's grid cell (for zone-fill sizing). */
  widgetHeightPx?: number;
  /** One grid row in px (the layout's rowHeight) — the band dash
   *  matches a 1-row pill button. Optional: callers that do not know
   *  it fall back to the widget height per row span. */
  rowHeightPx?: number;
  /** Live data state (§5.2, Phase 6). Undefined in the editor — bound
   *  widgets show their demo value with a DEMO marker there. In Live
   *  Preview the renderer resolves bindings against `liveData.snapshot`. */
  liveData?: LiveData;
}

/**
 * Live value resolution for one binding (§5.1, Phase 6).
 *
 * - No binding → `bound: false`, the widget keeps its demo value.
 * - Editor (no `liveData`) or Demo mode → the demo snapshot; the
 *   widget shows its demo value and the caller renders a DEMO marker.
 * - Preview with a live/stale/error snapshot → the live value, or
 *   `unavailable: true` (preview shows `—`, never a frozen number).
 * - Thresholds drive `status`, which the caller maps to a colour.
 */
interface LiveValue {
  bound: boolean;
  /** Formatted display text when a live value is available. */
  text: string | null;
  /** Numeric live value (null for word bindings / missing values). */
  numeric: number | null;
  /** Scaled numeric value in the displayed unit (kW for power paths) —
   *  what readouts, gauges, sliders and hero readouts print. */
  displayNumeric: number | null;
  /** Unit for the numeric value (null = keep the widget's unit). */
  unit: string | null;
  status: 'nominal' | 'caution' | 'alert';
  /** No live value available in preview — show `—`. */
  unavailable: boolean;
  /** Bound but showing the demo value (editor, or demo source). */
  demo: boolean;
}

function liveValueFor(
  binding: WidgetBinding | undefined,
  liveData: LiveData | undefined,
  isPreview: boolean,
): LiveValue {
  const none: LiveValue = {
    bound: false,
    text: null,
    numeric: null,
    displayNumeric: null,
    unit: null,
    status: 'nominal',
    unavailable: false,
    demo: false,
  };
  if (!binding) return none;
  const demo: LiveValue = {
    bound: true,
    text: null,
    numeric: null,
    displayNumeric: null,
    unit: null,
    status: 'nominal',
    unavailable: false,
    demo: true,
  };
  if (!liveData || liveData.mode === 'demo') {
    // Editor, or Demo preview: resolve against the demo snapshot so a
    // binding that points at a demo path shows the demo value. The
    // widget still counts as "demo" (marker in the editor).
    if (!liveData) return demo;
    const resolved = resolveBinding(binding, DEMO_SNAPSHOT);
    if (resolved.missing) return demo;
    return {
      bound: true,
      text: resolved.text,
      numeric: resolved.numeric,
      displayNumeric: resolved.displayNumeric,
      unit: binding.unit ?? knownPathForBinding(binding)?.unit ?? null,
      status: resolved.status,
      unavailable: false,
      demo: true,
    };
  }
  // Live modes: stale/error/idle, or no snapshot yet, means no live
  // value. The editor falls back to the demo value; preview shows `—`.
  if (
    liveData.status === 'stale' ||
    liveData.status === 'error' ||
    liveData.status === 'idle' ||
    !liveData.snapshot
  ) {
    if (!isPreview) return demo;
    return {
      bound: true,
      text: '—',
      numeric: null,
      displayNumeric: null,
      unit: null,
      status: 'nominal',
      unavailable: true,
      demo: false,
    };
  }
  const resolved = resolveBinding(binding, liveData.snapshot);
  if (resolved.missing) {
    if (!isPreview) return demo;
    return {
      bound: true,
      text: '—',
      numeric: null,
      displayNumeric: null,
      unit: null,
      status: 'nominal',
      unavailable: true,
      demo: false,
    };
  }
  return {
    bound: true,
    text: resolved.text,
    numeric: resolved.numeric,
    displayNumeric: resolved.displayNumeric,
    unit: binding.unit ?? knownPathForBinding(binding)?.unit ?? null,
    status: resolved.status,
    unavailable: false,
    demo: false,
  };
}

/** Decimals for formatting a live numeric value: the binding's own
 *  decimals, else the known path's, else whole numbers for integers. */
function liveDecimals(binding: WidgetBinding | undefined, numeric: number): number {
  if (binding?.decimals != null) return binding.decimals;
  const known = binding ? knownPathForBinding(binding)?.decimals : undefined;
  if (known != null) return known;
  return Number.isInteger(numeric) ? 0 : 1;
}

/** Value colour from a threshold status: nominal keeps the widget's
 *  own colour, caution goes highlight, alert goes alert (§5.1). */
function statusValueColor(
  theme: LcarsThemePalette,
  fallback: string,
  status: 'nominal' | 'caution' | 'alert',
): string {
  if (status === 'alert') return resolveColor(theme, 'alert');
  if (status === 'caution') return resolveColor(theme, 'highlight');
  return fallback;
}

/** Tiny "DEMO" marker for bound widgets showing demo values in the
 *  editor (§5.1): the value is static, not live — say so on screen. */
const DemoBadge: React.FC = () => (
  <span
    className="font-code shrink-0 px-1.5 py-px rounded-sm border border-dashed border-neutral-500 text-neutral-400"
    style={{ fontSize: 9, letterSpacing: '0.08em' }}
    title="Bound to a data source — showing the demo value in the editor"
  >
    DEMO
  </span>
);

/** Inline text style from resolved typography: size + optional line/weight/spacing. */
function textStyle(
  size: number,
  t: ResolvedTypography,
  extra?: React.CSSProperties,
): React.CSSProperties {
  return {
    fontSize: size,
    lineHeight: t.lineHeight,
    fontWeight: t.fontWeight,
    letterSpacing: t.letterSpacing,
    ...extra,
  };
}

/** Shared canvas for measuring text width (stretch zone-fill). */
let measureCanvas: HTMLCanvasElement | null = null;

function measureTextWidth(text: string, fontSize: number, fontWeight?: number): number {
  if (typeof document === 'undefined') return text.length * fontSize * 0.6;
  measureCanvas ??= document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return text.length * fontSize * 0.6;
  ctx.font = `${fontWeight ?? 700} ${fontSize}px Antonio, sans-serif`;
  return ctx.measureText(text).width;
}

/**
 * Label that spreads its letters across `stretch`% of its container width
 * (LCARdS zone-fill model). Measures the container with ResizeObserver and
 * the text with a canvas, then sets letter-spacing so the text fills the
 * target width. Falls back to plain rendering when stretch is unset.
 */
const StretchedLabel: React.FC<{
  text: string;
  fontSize: number;
  stretch: number;
  fontWeight?: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ text, fontSize, stretch, fontWeight, className, style }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [spacing, setSpacing] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const zoneWidth = el.clientWidth;
      if (zoneWidth <= 0) return;
      const target = (zoneWidth * stretch) / 100;
      const textWidth = measureTextWidth(text, fontSize, fontWeight);
      const gaps = Math.max(1, text.length - 1);
      setSpacing(Math.max(0, (target - textWidth) / gaps));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, fontSize, stretch, fontWeight]);

  return (
    <span ref={ref} className={className} style={{ ...style, letterSpacing: spacing }}>
      {text}
    </span>
  );
};

function getCapRadiusClass(capStyle: CapStyle = 'pill'): string {
  switch (capStyle) {
    case 'pill':
      return 'rounded-full';
    case 'left':
      return 'rounded-l-full rounded-r-none';
    case 'right':
      return 'rounded-r-full rounded-l-none';
    case 'square':
      return 'rounded-none';
  }
}

/** Measure an element's box with ResizeObserver (1:1 pixel geometry).
 * Uses borderBoxSize / offsetWidth (layout px, unaffected by the editor's
 * CSS zoom transform) — getBoundingClientRect would return the scaled
 * screen size and break the 1:1 path geometry under zoom. */
function useElementSize() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (width: number, height: number) => {
      setSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };
    const update = (entry?: ResizeObserverEntry) => {
      const box = entry?.borderBoxSize?.[0];
      if (box) {
        apply(box.inlineSize, box.blockSize);
      } else {
        apply(el.offsetWidth, el.offsetHeight);
      }
    };
    update();
    const ro = new ResizeObserver((entries) => update(entries[0]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, width: size.width, height: size.height };
}

/**
 * True two-arc elbow (Phase 2, §3.2). The widget box is measured with
 * ResizeObserver and the SVG path is generated at 1:1 pixel coordinates —
 * a static viewBox with preserveAspectRatio="none" would stretch circular
 * arcs into ellipses on arbitrary grid spans. The old border-radius div
 * approximation is gone; there is no fallback rendering.
 */
const ElbowWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
}> = ({ widget, theme, typo }) => {
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'accent');
  const onBlock = theme.textOnBlock;
  const { ref, width, height } = useElementSize();
  const corner = widget.corner ?? 'top-left';
  const barH = Math.max(16, Math.min(64, widget.elbowBarSize ?? 28));
  const pilW = Math.max(64, Math.min(220, widget.elbowPillarSize ?? 124));
  const paths =
    width > 0 && height > 0
      ? buildElbowPaths({
          variant: corner,
          width,
          height,
          barH,
          pillarW: pilW,
          outerCurve: widget.elbowOuterCurve,
          innerCurve: widget.elbowInnerCurve,
          diagonalAngle: widget.elbowDiagonalAngle,
          style: widget.elbowStyle,
          gap: widget.elbowGap,
        })
      : null;
  const pillarSide = elbowPillarSide(corner);
  const isTop = elbowBarSide(corner) === 'top';
  const isLeft = pillarSide !== 'right';

  return (
    <div ref={ref} className="w-full h-full relative overflow-hidden select-none">
      {paths && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
          aria-hidden="true"
        >
          <g transform={paths.mirror}>
            <path d={paths.outer} fill={primary} />
            {paths.inner && paths.innerOffset && (
              <g transform={`translate(${paths.innerOffset.x} ${paths.innerOffset.y})`}>
                <path d={paths.inner} fill={secondary} />
              </g>
            )}
          </g>
        </svg>
      )}
      {pillarSide ? (
        <div
          className="absolute flex flex-col justify-end px-2.5 py-1.5 pointer-events-none"
          style={{
            width: `${pilW}px`,
            left: isLeft ? 0 : undefined,
            right: isLeft ? undefined : 0,
            top: isTop ? `${barH}px` : 0,
            bottom: isTop ? 0 : `${barH}px`,
            alignItems: isLeft ? 'flex-end' : 'flex-start',
            color: onBlock,
          }}
        >
          {widget.code && (
            <span className="font-code font-semibold opacity-75 leading-none mb-0.5" style={textStyle(typo.sublabel, typo)}>
              {widget.code}
            </span>
          )}
          <span className="font-lcars font-bold leading-none tracking-wider truncate max-w-full" style={textStyle(typo.label, typo)}>
            {widget.label}
          </span>
        </div>
      ) : (
        <div
          className="absolute flex items-center justify-end gap-2 px-3 pointer-events-none"
          style={{
            left: 0,
            right: 0,
            top: isTop ? 0 : undefined,
            bottom: isTop ? undefined : 0,
            height: `${barH}px`,
            color: onBlock,
          }}
        >
          {widget.code && (
            <span className="font-code font-semibold opacity-75 leading-none" style={textStyle(typo.sublabel, typo)}>
              {widget.code}
            </span>
          )}
          <span className="font-lcars font-bold leading-none tracking-wider truncate" style={textStyle(typo.label, typo)}>
            {widget.label}
          </span>
        </div>
      )}
    </div>
  );
};

function computeStardate(date: Date): string {
  const year = date.getFullYear();
  const start = new Date(year, 0, 1);
  const diff = date.getTime() - start.getTime();
  const oneYear = 365.25 * 24 * 60 * 60 * 1000;
  const stardate = (year - 1947) * 1000 + (diff / oneYear) * 1000;
  return stardate.toFixed(1);
}

const VOYAGER_ROW_LABELS = [
  'DECRYPTION KEY',
  'SCAN PATTERN',
  'NUMBER SEQUENCE',
  'RESIDUAL PATTERN',
  'SIGNAL DECAY',
];

const DataCascadeView: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
}> = ({ widget, theme }) => {
  const cols = Math.max(3, Math.min(12, widget.cascadeCols ?? 7));
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'ice');
  const typo = resolveTypography(widget);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    if (!widget.animated) return;
    const timer = window.setInterval(() => {
      setTick((t) => (t + 1) % 1000);
    }, 850);
    return () => window.clearInterval(timer);
  }, [widget.animated]);

  const rowCount = widget.cascadeBullets ? 5 : 4;
  const rows = useMemo(() => {
    const out: string[][] = [];
    for (let r = 0; r < rowCount; r++) {
      const rowVals: string[] = [];
      for (let c = 0; c < cols; c++) {
        const len = c % 3 === 0 ? 2 : c % 3 === 1 ? 5 : 6;
        const max = Math.pow(10, len) - 1;
        const min = Math.pow(10, len - 1);
        const seed =
          ((r * 73 + c * 131 + tick * 19 + widget.id.charCodeAt(0) * 17) % (max - min)) + min;
        rowVals.push(String(seed));
      }
      out.push(rowVals);
    }
    return out;
  }, [cols, rowCount, tick, widget.id]);

  const activeCol = tick % cols;
  const rowColors = [
    theme.colors.secondary,
    theme.colors.ice,
    theme.colors.accent,
    theme.colors.muted,
    theme.colors.info,
  ];

  return (
    <div
      className="w-full h-full flex flex-col justify-between px-2.5 py-1.5 overflow-hidden select-none"
      style={{
        backgroundColor: theme.background,
        borderTop: `3px solid ${primary}`,
        borderBottom: `2px solid ${secondary}`,
      }}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="font-lcars font-bold tracking-wider truncate" style={{ color: primary, ...textStyle(typo.label, typo) }}>
          {widget.label}
        </span>
        <span className="font-code opacity-60 tabular-nums" style={{ color: secondary, ...textStyle(typo.sublabel, typo) }}>
          CH-{String((tick % 47) + 10).padStart(2, '0')}
        </span>
      </div>

      {widget.cascadeBullets ? (
        <div className="flex-1 flex flex-col justify-between overflow-hidden">
          {rows.map((rowVals, rIdx) => {
            const rc = rowColors[rIdx % rowColors.length];
            return (
              <div key={rIdx} className="flex items-center gap-2 min-w-0">
                <span
                  className="font-lcars font-bold w-24 shrink-0 truncate"
                  style={{ color: rc, ...textStyle(typo.sublabel, typo) }}
                >
                  {VOYAGER_ROW_LABELS[rIdx]}
                </span>
                <span
                  className="w-5 h-2.5 rounded-full shrink-0"
                  style={{ backgroundColor: rc }}
                />
                <div
                  className="flex-1 grid gap-x-2 font-code tabular-nums overflow-hidden"
                  style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...textStyle(typo.value, typo) }}
                >
                  {rowVals.map((num, cIdx) => (
                    <span
                      key={cIdx}
                      className="truncate text-right"
                      style={{
                        color: widget.animated && cIdx === activeCol ? '#FFFFFF' : rc,
                      }}
                    >
                      {num}
                    </span>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div
          className="grid gap-x-2 gap-y-0.5 flex-1 items-center font-code leading-tight tabular-nums overflow-hidden"
          style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))`, ...textStyle(typo.value, typo) }}
        >
          {rows.map((rowVals, rIdx) =>
            rowVals.map((num, cIdx) => {
              const isHighlighted = widget.animated && (cIdx === activeCol || (rIdx + tick) % 6 === 0 && cIdx === (activeCol + 2) % cols);
              return (
                <span
                  key={`${rIdx}-${cIdx}`}
                  className="truncate text-right transition-colors duration-200"
                  style={{
                    color: isHighlighted ? '#FFFFFF' : cIdx % 2 === 0 ? primary : secondary,
                    opacity: isHighlighted ? 1 : rIdx === 0 ? 0.95 : 0.74,
                  }}
                >
                  {num}
                </span>
              );
            })
          )}
        </div>
      )}
    </div>
  );
};

const ClockWidgetView: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
}> = ({ widget, theme }) => {
  const [now, setNow] = useState(() => new Date());
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'primary');
  const typo = resolveTypography(widget);

  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);

  const timeStr = now.toTimeString().slice(0, 8);
  const stardate = computeStardate(now);

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden rounded-[14px]"
      style={{
        backgroundColor: '#050507',
        border: `2px solid ${primary}`,
      }}
    >
      <div
        className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
        style={{ backgroundColor: primary, color: theme.textOnBlock, ...textStyle(typo.label, typo) }}
      >
        <span className="truncate">{widget.label}</span>
        <span className="font-code" style={textStyle(typo.sublabel, typo)}>UTC</span>
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-2 py-1 min-h-0">
        <div
          className="font-lcars font-bold leading-none tabular-nums tracking-wider"
          style={{ color: primary, ...textStyle(typo.value, typo) }}
        >
          {timeStr}
        </div>
        <div
          className="font-code mt-1 tracking-widest tabular-nums"
          style={{ color: secondary, ...textStyle(typo.sublabel, typo) }}
        >
          SD {stardate}
        </div>
      </div>
    </div>
  );
};

const SchematicView: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
}> = ({ widget, theme }) => {
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'primary');
  const accent = resolveColor(theme, 'accent');
  const ice = resolveColor(theme, 'ice');
  const preset = widget.schematicPreset ?? 'msd';
  const typo = resolveTypography(widget);
  // SVG preset text is baked in at ~11px; scale it with the value size.
  const svgScale = typo.value / 11;
  const svgText = (base: number) => Math.max(6, Math.round(base * svgScale * 10) / 10);

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden rounded-[16px]"
      style={{
        backgroundColor: '#030406',
        border: `2px solid ${primary}`,
      }}
    >
      <div
        className="px-3 py-1 flex items-center justify-between gap-2 font-lcars font-bold shrink-0"
        style={{ backgroundColor: primary, color: theme.textOnBlock, ...textStyle(typo.label, typo) }}
      >
        <span className="truncate">{widget.label}</span>
        <span className="truncate opacity-80" style={textStyle(typo.sublabel, typo)}>{widget.sublabel ?? preset.toUpperCase()}</span>
      </div>

      <div className="flex-1 relative min-h-0 p-2 flex items-center justify-center overflow-hidden">
        <svg className="absolute inset-0 w-full h-full opacity-15 pointer-events-none" aria-hidden="true">
          <defs>
            <pattern id={`grid-${widget.id}`} width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke={primary} strokeWidth="0.7" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill={`url(#grid-${widget.id})`} />
        </svg>

        {preset === 'msd' && (
          <svg viewBox="0 0 560 200" className="w-full h-full max-h-full relative z-10" aria-label="Master Systems Display">
            <path
              d="M 45 78 C 45 48, 255 48, 255 78 C 255 96, 195 102, 150 102 C 105 102, 45 96, 45 78 Z"
              fill={primary}
              fillOpacity="0.16"
              stroke={primary}
              strokeWidth="2.2"
            />
            <path d="M 122 54 Q 150 38 178 54" fill={secondary} fillOpacity="0.4" stroke={secondary} strokeWidth="2" />
            <line x1="66" y1="74" x2="234" y2="74" stroke={accent} strokeWidth="1" strokeOpacity="0.7" />
            <line x1="80" y1="84" x2="220" y2="84" stroke={accent} strokeWidth="1" strokeOpacity="0.5" />
            <path d="M 196 98 L 245 142 L 298 142 L 248 92 Z" fill={secondary} fillOpacity="0.22" stroke={secondary} strokeWidth="2" />
            <path
              d="M 230 142 L 420 132 C 446 132, 454 156, 425 162 L 246 168 C 224 168, 218 152, 230 142 Z"
              fill={primary}
              fillOpacity="0.18"
              stroke={primary}
              strokeWidth="2.2"
            />
            <ellipse cx="229" cy="155" rx="7" ry="12" fill={ice} fillOpacity="0.8" stroke="#FFFFFF" strokeWidth="1.2" />
            <rect x="292" y="106" width="12" height="58" rx="3" fill={ice} fillOpacity="0.85" />
            <line x1="298" y1="106" x2="298" y2="164" stroke="#FFFFFF" strokeWidth="2" strokeDasharray="4 4" />
            <path d="M 358 134 L 402 68 L 424 68 L 384 133 Z" fill={accent} fillOpacity="0.25" stroke={accent} strokeWidth="2" />
            <rect x="332" y="42" width="186" height="26" rx="13" fill={secondary} fillOpacity="0.2" stroke={secondary} strokeWidth="2.2" />
            <path d="M 332 55 A 13 13 0 0 1 345 42 L 354 42 L 354 68 L 345 68 A 13 13 0 0 1 332 55 Z" fill={secondary} />
            <rect x="364" y="48" width="136" height="14" rx="4" fill={ice} fillOpacity="0.45" />
            <text x="58" y="34" fill={accent} fontSize={svgText(11)} fontFamily="Antonio, sans-serif" letterSpacing="1">
              PRIMARY HULL // DECKS 01-16
            </text>
            <text x="342" y="32" fill={ice} fontSize={svgText(11)} fontFamily="Antonio, sans-serif" letterSpacing="1">
              WARP FIELD NACELLE
            </text>
            <text x="278" y="188" fill={primary} fontSize={svgText(11)} fontFamily="Antonio, sans-serif" letterSpacing="1">
              M/ARA CORE &amp; DEFLECTOR ARRAY
            </text>
            <circle cx="150" cy="49" r="3.5" fill={secondary} />
            <circle cx="298" cy="136" r="4" fill={ice} />
            <circle cx="430" cy="55" r="3.5" fill={accent} />
          </svg>
        )}

        {preset === 'warp-core' && (
          <svg viewBox="0 0 240 280" className="w-full h-full max-h-full relative z-10" aria-label="Warp Core Schematic">
            <rect x="86" y="14" width="68" height="22" rx="6" fill={secondary} fillOpacity="0.35" stroke={secondary} strokeWidth="2" />
            <rect x="98" y="36" width="44" height="208" rx="8" fill={primary} fillOpacity="0.12" stroke={primary} strokeWidth="2" />
            {[56, 82, 108, 168, 194, 220].map((y, idx) => (
              <rect
                key={y}
                x="88"
                y={y}
                width="64"
                height="12"
                rx="6"
                fill={idx % 2 === 0 ? ice : primary}
                fillOpacity={0.75}
              />
            ))}
            <polygon points="82,126 158,126 146,158 94,158" fill={ice} fillOpacity="0.45" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="20" y="135" width="64" height="14" rx="4" fill={secondary} fillOpacity="0.7" />
            <rect x="156" y="135" width="64" height="14" rx="4" fill={secondary} fillOpacity="0.7" />
            <rect x="82" y="244" width="76" height="22" rx="6" fill={accent} fillOpacity="0.35" stroke={accent} strokeWidth="2" />
            <text x="120" y="29" textAnchor="middle" fill="#FFFFFF" fontSize={svgText(10)} fontFamily="Antonio, sans-serif">
              MATTER INJECTOR
            </text>
            <text x="120" y="259" textAnchor="middle" fill="#FFFFFF" fontSize={svgText(10)} fontFamily="Antonio, sans-serif">
              ANTIMATTER POD
            </text>
          </svg>
        )}

        {preset === 'sensors' && (
          <svg viewBox="0 0 320 200" className="w-full h-full max-h-full relative z-10" aria-label="Sensor Grid">
            <circle cx="160" cy="100" r="82" fill="none" stroke={primary} strokeWidth="1.5" strokeOpacity="0.7" />
            <circle cx="160" cy="100" r="56" fill="none" stroke={secondary} strokeWidth="1.2" strokeOpacity="0.6" strokeDasharray="4 4" />
            <circle cx="160" cy="100" r="30" fill="none" stroke={ice} strokeWidth="1.2" strokeOpacity="0.8" />
            <line x1="64" y1="100" x2="256" y2="100" stroke={primary} strokeWidth="1" strokeOpacity="0.5" />
            <line x1="160" y1="12" x2="160" y2="188" stroke={primary} strokeWidth="1" strokeOpacity="0.5" />
            <path d="M 160 100 L 218 42 A 82 82 0 0 1 242 100 Z" fill={ice} fillOpacity="0.22" />
            <circle cx="204" cy="72" r="5" fill={secondary} />
            <circle cx="122" cy="128" r="4" fill={accent} />
            <circle cx="186" cy="134" r="3.5" fill={ice} />
            <text x="214" y="70" fill={secondary} fontSize={svgText(10)} fontFamily="JetBrains Mono, monospace">
              TRK-01
            </text>
            <text x="82" y="142" fill={accent} fontSize={svgText(10)} fontFamily="JetBrains Mono, monospace">
              OBJ-47
            </text>
          </svg>
        )}

        {preset === 'deck-plan' && (
          <svg viewBox="0 0 420 200" className="w-full h-full max-h-full relative z-10" aria-label="Habitat Floor Plan">
            <rect x="24" y="20" width="150" height="82" rx="6" fill={primary} fillOpacity="0.14" stroke={primary} strokeWidth="2" />
            <rect x="174" y="20" width="110" height="82" rx="6" fill={secondary} fillOpacity="0.14" stroke={secondary} strokeWidth="2" />
            <rect x="284" y="20" width="112" height="160" rx="6" fill={ice} fillOpacity="0.14" stroke={ice} strokeWidth="2" />
            <rect x="24" y="102" width="260" height="78" rx="6" fill={accent} fillOpacity="0.12" stroke={accent} strokeWidth="2" />
            <text x="40" y="44" fill={primary} fontSize={svgText(12)} fontFamily="Antonio, sans-serif">
              LIVING DECK // 21.5°C
            </text>
            <text x="188" y="44" fill={secondary} fontSize={svgText(12)} fontFamily="Antonio, sans-serif">
              GALLEY
            </text>
            <text x="298" y="44" fill={ice} fontSize={svgText(12)} fontFamily="Antonio, sans-serif">
              QUARTERS
            </text>
            <text x="40" y="126" fill={accent} fontSize={svgText(12)} fontFamily="Antonio, sans-serif">
              MAIN CORRIDOR &amp; OFFICE BAY
            </text>
            <circle cx="154" cy="84" r="4.5" fill={ice} />
            <circle cx="264" cy="156" r="4.5" fill={primary} />
            <circle cx="372" cy="156" r="4.5" fill={secondary} />
          </svg>
        )}
      </div>
    </div>
  );
};

/**
 * Power-Flow Schematic (Phase 3, §3.1). Node-and-edge diagram rendered
 * as one SVG at 1:1 pixel coordinates (measured with ResizeObserver, like
 * the elbow). Node positions are relative (0–1); edges are orthogonal
 * L-shaped flow lines with arrowheads, 8 px pipes / 6 px dashes, animated
 * dash offset for direction. Flow thickness/speed scale sub-linearly with
 * power and are capped; idle edges (< 50 W) dim and stop; zero flow shows
 * "0 W" with the node's state word (IDLE/STANDBY), never a frozen number.
 * One fixed colour per node kind, everywhere.
 */
const PowerFlowWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const rawNodes = widget.nodes ?? [];
  const edges = widget.edges ?? [];
  const { valid } = powerFlowReferencesValid(rawNodes, edges);

  // Live values (§5.1, Phase 6): a bound node's value follows its
  // binding. A battery node bound to a percent path (SoC) resolves into
  // the secondary value instead of the power value. An unavailable
  // value (stale/error in preview) renders `—` and feeds 0 W into the
  // flow math, so edges dim instead of showing a frozen number. A
  // threshold breach renders the node as a fault.
  const effectiveNodes = rawNodes.map((node) => {
    const live = liveValueFor(node.binding, liveData, isPreview);
    if (!live.bound) return { node, unavailable: false, demo: false };
    if (live.unavailable) {
      return { node: { ...node, value: 0 }, unavailable: true, demo: false };
    }
    if (live.numeric == null) return { node, unavailable: false, demo: live.demo };
    const isPercent =
      node.binding?.format === 'percent' ||
      (node.binding ? knownPathForBinding(node.binding)?.format === 'percent' : false);
    const state = live.status === 'alert' ? 'fault' : node.state;
    if (node.kind === 'battery' && isPercent) {
      return {
        node: { ...node, secondaryValue: live.displayNumeric ?? undefined, secondaryUnit: '%', state },
        unavailable: false,
        demo: live.demo,
      };
    }
    return { node: { ...node, value: live.numeric, state }, unavailable: false, demo: live.demo };
  });
  const nodes = effectiveNodes.map((e) => e.node);
  const unavailableIds = new Set(
    effectiveNodes.filter((e) => e.unavailable).map((e) => e.node.id),
  );
  const anyDemoNode = !isPreview && effectiveNodes.some((e) => e.demo);

  // Per-string solar graphs: resolved once per render from the live
  // snapshot (the demo snapshot in the editor). Stale/error in preview
  // → nulls, so the bars show `—` instead of a frozen number.
  const stringsUnavailable =
    liveData != null &&
    (liveData.status === 'stale' ||
      liveData.status === 'error' ||
      liveData.snapshot == null);
  const solarStrings = resolveSolarStrings(
    widget,
    liveData?.snapshot ?? null,
    stringsUnavailable,
  );
  const solarStringBars: Record<string, number> = {};
  for (const n of nodes) {
    if (n.kind === 'solar') {
      solarStringBars[n.id] = solarStrings.visible.filter(Boolean).length;
    }
  }

  // Shared layout math (also used by the HTML export): node boxes scale
  // with the widget, edges are orthogonal L-shaped routes between the
  // facing sides of the two boxes. Each node gets its own height — the
  // inverter node is taller (pictogram + spec lines), a solar node with
  // string bars is taller still.
  const layout =
    width > 0 && height > 0
      ? layoutPowerFlow(width, height, nodes, edges, typo.value, typo.sublabel, {
          flowWidthExtra: widget.flowWidthExtra ?? 0,
          stringBars: solarStringBars,
        })
      : { nodes: [] as never[], edges: [] as never[] };

  return (
    <div ref={ref} className="w-full h-full relative overflow-hidden select-none">
      {width > 0 && height > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
          role="img"
          aria-label={widget.label || 'Power flow diagram'}
        >
          <defs>
            {/* One marker per edge, not per node: a node can feed two
                edges at different widths (inverter → home and
                inverter → battery), and the arrowhead scales with its
                own edge's line width — a shared marker would size one
                of them wrong. `flowShowArrow: false` hides the
                arrowheads entirely (default on): at big widths the
                scaled-up arrow can look odd, so a clean line is an
                option. */}
            {widget.flowShowArrow !== false &&
              layout.edges.map((laid) => {
                const fromNode = nodes.find((n) => n.id === laid.edge.from);
                const kindColor = resolveColor(
                  theme,
                  POWER_FLOW_KIND_COLORS[fromNode?.kind ?? 'solar'],
                );
                const size = flowArrowSize(laid.width);
                return (
                  <marker
                    key={`arrow-${laid.edge.from}-${laid.edge.to}`}
                    id={`pf-arrow-${widget.id}-${laid.edge.from}-${laid.edge.to}`}
                    viewBox="0 0 14 14"
                    refX="11"
                    refY="7"
                    markerWidth={size}
                    markerHeight={size}
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 14 7 L 0 14 z" fill={kindColor} />
                  </marker>
                );
              })}
          </defs>

          {/* Edges under the nodes. Animated flow reads as moving
              segments: the solid base line in the kind colour, with a
              dashed overlay in the kind's second accent marching along
              it (default on; `flowAlternateColors: false` keeps the
              old single-colour dashed line). */}
          {layout.edges.map((laid, idx) => {
            const { edge, d, watts, idle, width: edgeW, duration } = laid;
            const fromNode = nodes.find((n) => n.id === edge.from);
            const edgeColor = resolveColor(
              theme,
              fromNode ? POWER_FLOW_KIND_COLORS[fromNode.kind] : 'primary',
            );
            const altColor = resolveColor(
              theme,
              fromNode ? POWER_FLOW_KIND_ALT_COLORS[fromNode.kind] : 'highlight',
            );
            const animate = widget.animated && edge.animated !== false && duration != null;
            const alternate = widget.flowAlternateColors !== false;
            // The dash pattern scales with the edge width
            // (flowDashPattern): a fixed 6 6 pattern with round caps
            // closes its gaps entirely once the line is 6 px wide, and
            // the animation vanishes into a solid line.
            const dash = flowDashPattern(edgeW);
            return (
              <g key={`${edge.from}-${edge.to}-${idx}`} opacity={idle ? 0.35 : 1}>
                <path
                  d={d}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth={edgeW}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={animate && !alternate ? `${dash.dash} ${dash.gap}` : undefined}
                  markerEnd={
                    widget.flowShowArrow !== false
                      ? `url(#pf-arrow-${widget.id}-${edge.from}-${edge.to})`
                      : undefined
                  }
                >
                  {animate && !alternate && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="0"
                      to={`-${dash.period}`}
                      dur={`${duration}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </path>
                {animate && alternate && (
                  <path
                    d={d}
                    fill="none"
                    stroke={altColor}
                    strokeWidth={edgeW}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={`${dash.dash} ${dash.gap}`}
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="0"
                      to={`-${dash.period}`}
                      dur={`${duration}s`}
                      repeatCount="indefinite"
                    />
                  </path>
                )}
              </g>
            );
          })}

          {/* Nodes — each box has its own height (layout). Content
              stacks down from the header: inverter pictogram, big
              value, secondary, spec lines (inverter) / string bars
              (solar), state line pinned to the bottom. */}
          {layout.nodes.map(({ node, x0, y0, boxW: nodeW, boxH: nodeH }) => {
            const kindColor = resolveColor(theme, POWER_FLOW_KIND_COLORS[node.kind]);
            const fault = node.state === 'fault';
            const border = fault ? resolveColor(theme, 'alert') : kindColor;
            const headerH = 24;
            const isInverter = node.kind === 'inverter';
            const spec = isInverter
              ? inverterSpecForModel(node.model ?? node.sublabel)
              : null;
            const specLines = spec ? inverterSpecLines(spec) : [];
            // Cursor down the node body: icon row, then the value.
            const contentY = y0 + headerH + (isInverter ? POWER_FLOW_INVERTER_ICON_H + 6 : 0);
            const valueY = contentY + typo.value * 0.95;
            const secondary = formatSecondary(node.secondaryValue, node.secondaryUnit);
            const afterValueY = valueY + typo.sublabel * 1.5;
            const secondaryY = secondary ? afterValueY : null;
            const afterSecondaryY =
              secondaryY != null ? secondaryY + typo.sublabel * 1.5 : afterValueY;
            const isSolar = node.kind === 'solar';
            const stringMax = isSolar
              ? Math.max(
                  0,
                  ...solarStrings.values
                    .map((v, i) => (solarStrings.visible[i] && v != null ? v : 0)),
                )
              : 0;
            // Visible strings packed in order — a hidden string leaves
            // no gap row, so the bars always fit the layout's height.
            const visibleStrings = isSolar
              ? solarStrings.values
                  .map((v, i) => ({ index: i, value: v }))
                  .filter((s) => solarStrings.visible[s.index])
              : [];
            return (
              <g key={node.id} opacity={node.state === 'idle' ? 0.7 : 1}>
                <rect
                  x={x0}
                  y={y0}
                  width={nodeW}
                  height={nodeH}
                  rx="10"
                  fill="#050507"
                  stroke={border}
                  strokeWidth="2"
                />
                <rect
                  x={x0}
                  y={y0}
                  width={nodeW}
                  height={headerH}
                  rx="10"
                  fill={border}
                />
                <rect
                  x={x0}
                  y={y0 + headerH - 10}
                  width={nodeW}
                  height="10"
                  fill={border}
                />
                <text
                  x={x0 + 8}
                  y={y0 + headerH / 2 + typo.label * 0.35}
                  fill={theme.textOnBlock}
                  fontSize={typo.label}
                  fontWeight="700"
                  fontFamily="Antonio, sans-serif"
                  letterSpacing="1"
                >
                  {truncateText(node.label, nodeW - 16, typo.label)}
                </text>
                {isInverter && (
                  <g transform={`translate(${x0 + nodeW / 2}, ${y0 + headerH + 3})`}>
                    {/* Mini pictogram of the physical inverter unit —
                        wall-mount box with display + LEDs, vent lines
                        and cable glands below. Same schematic spirit
                        as the battery pods; the generic unit silhouette
                        for models with no specific drawing. */}
                    <rect x={-22} y={0} width={44} height={26} rx={3} fill="#050507" stroke={kindColor} strokeWidth={1.5} />
                    <rect x={-8} y={4} width={16} height={7} rx={1} fill={kindColor} opacity={0.3} stroke={kindColor} strokeWidth={0.75} />
                    <circle cx={-15} cy={7.5} r={1.2} fill={kindColor} />
                    <circle cx={15} cy={7.5} r={1.2} fill={kindColor} />
                    <line x1={-16} y1={15} x2={16} y2={15} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <line x1={-16} y1={18} x2={16} y2={18} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <line x1={-16} y1={21} x2={16} y2={21} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <rect x={-12} y={26} width={5} height={3} fill={kindColor} opacity={0.7} />
                    <rect x={7} y={26} width={5} height={3} fill={kindColor} opacity={0.7} />
                  </g>
                )}
                <text
                  x={x0 + nodeW / 2}
                  y={valueY}
                  textAnchor="middle"
                  fill={fault ? resolveColor(theme, 'alert') : kindColor}
                  fontSize={typo.value}
                  fontWeight="700"
                  fontFamily="Antonio, sans-serif"
                >
                  {unavailableIds.has(node.id) ? '—' : formatPower(node.value)}
                </text>
                {secondary && secondaryY != null && (
                  <text
                    x={x0 + nodeW / 2}
                    y={secondaryY}
                    textAnchor="middle"
                    fill={theme.textOnDark}
                    fontSize={typo.sublabel}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {secondary}
                  </text>
                )}
                {specLines.map((line, i) => (
                  <text
                    key={line}
                    x={x0 + nodeW / 2}
                    y={afterSecondaryY + i * typo.sublabel * 1.5}
                    textAnchor="middle"
                    fill={theme.textOnDark}
                    fontSize={typo.sublabel}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {line}
                  </text>
                ))}
                {isSolar &&
                  visibleStrings.map(({ index: i, value: v }, rowIdx) => {
                    const rowTop = afterSecondaryY + 4 + rowIdx * POWER_FLOW_STRING_BAR_H;
                    const trackX = x0 + 34;
                    const trackW = Math.max(0, nodeW - 34 - 62);
                    const fillW = stringMax > 0 && v != null ? (trackW * v) / stringMax : 0;
                    return (
                      <g key={`string-${i}`}>
                        <text
                          x={x0 + 8}
                          y={rowTop + 10}
                          fill={theme.textOnDark}
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {`S${i + 1}`}
                        </text>
                        <rect
                          x={trackX}
                          y={rowTop + 3}
                          width={trackW}
                          height={5}
                          rx={2.5}
                          fill="#ffffff"
                          opacity={0.08}
                        />
                        {fillW > 0 && (
                          <rect
                            x={trackX}
                            y={rowTop + 3}
                            width={fillW}
                            height={5}
                            rx={2.5}
                            fill={kindColor}
                          />
                        )}
                        <text
                          x={x0 + nodeW - 8}
                          y={rowTop + 10}
                          textAnchor="end"
                          fill={theme.textOnDark}
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {v == null ? '—' : formatPower(v)}
                        </text>
                      </g>
                    );
                  })}
                <text
                  x={x0 + nodeW / 2}
                  y={y0 + nodeH - 8}
                  textAnchor="middle"
                  fill={fault ? resolveColor(theme, 'alert') : theme.textOnDark}
                  fontSize={Math.max(9, typo.sublabel - 2)}
                  fontFamily="Antonio, sans-serif"
                  letterSpacing="1.5"
                >
                  {fitStateLine(node.sublabel, node.state, nodeW - 16, Math.max(9, typo.sublabel - 2))}
                </text>
              </g>
            );
          })}

          {/* Edge labels on top, so a label near a node box stays readable */}
          {layout.edges.map((laid, idx) =>
            laid.edge.label ? (
              <text
                key={`label-${laid.edge.from}-${laid.edge.to}-${idx}`}
                x={laid.labelX}
                y={laid.labelY}
                textAnchor={laid.labelAnchor}
                fill={theme.textOnDark}
                fontSize={Math.max(9, typo.sublabel)}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1"
                stroke={theme.background}
                strokeWidth="3"
                paintOrder="stroke"
              >
                {laid.edge.label}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {(!valid || nodes.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center px-4">
          <span className="font-code text-neutral-500 text-center" style={textStyle(typo.sublabel, typo)}>
            {nodes.length === 0
              ? 'No nodes — pick a preset in the Inspector'
              : 'Edges reference unknown nodes — check the Inspector'}
          </span>
        </div>
      )}
      {anyDemoNode && (
        <div className="absolute top-1 right-1">
          <DemoBadge />
        </div>
      )}
    </div>
  );
};

/**
 * Generic power node (mini-plan Phase 1). One standalone node box: a
 * source, sink, storage or converter with toggleable content blocks.
 * Same visual language as a node in the old power-flow widget (header
 * bar, big value, secondary, spec lines, string bars, state line) but
 * rendered as HTML, so it is a first-class widget — freely placed,
 * resized and grouped. The box is sized to its content height
 * (powerNodeContentHeight) and scaled down only when the grid cell is
 * shorter, so text never overflows — the same scale-to-fit rule as the
 * hero readout.
 */
const PowerNodeWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const primary = resolveColor(theme, widget.color);

  // Live value (§5.1, Phase 6): same rules as a node in the old widget —
  // a bound value follows its binding; a percent binding on a storage
  // node resolves into the secondary value; stale/error in preview
  // renders `—`; a threshold breach renders the node as a fault.
  const live = liveValueFor(widget.binding, liveData, isPreview);
  let value = widget.value ?? 0;
  let secondaryValue = widget.powerNodeSecondaryValue;
  let secondaryUnit = widget.powerNodeSecondaryUnit;
  let state = widget.powerNodeState ?? 'active';
  let unavailable = false;
  if (live.bound) {
    if (live.unavailable) {
      value = 0;
      unavailable = true;
    } else if (live.numeric != null) {
      const isPercent =
        widget.binding?.format === 'percent' ||
        (widget.binding ? knownPathForBinding(widget.binding)?.format === 'percent' : false);
      if (widget.powerNodeRole === 'storage' && isPercent) {
        secondaryValue = live.displayNumeric ?? undefined;
        secondaryUnit = '%';
      } else {
        value = live.numeric;
      }
      if (live.status === 'alert') state = 'fault';
    }
  }
  const fault = state === 'fault';
  const border = fault ? resolveColor(theme, 'alert') : primary;

  const showIcon = widget.powerNodeShowIcon !== false && widget.powerNodeRole === 'converter';
  const specLines = powerNodeSpecLines(widget);
  const secondary = formatSecondary(secondaryValue, secondaryUnit);
  const showSecondary = widget.powerNodeShowSecondary !== false && secondary !== '';

  // Per-string solar graphs: resolved once per render from the live
  // snapshot (the demo snapshot in the editor). Only a solar node shows
  // them — MPPT data is solar. Stale/error in preview → nulls, so the
  // bars show `—` instead of a frozen number.
  const stringsUnavailable =
    liveData != null &&
    (liveData.status === 'stale' || liveData.status === 'error' || liveData.snapshot == null);
  const solarStrings = resolveSolarStrings(
    widget,
    liveData?.snapshot ?? null,
    stringsUnavailable,
  );
  const showStrings = widget.powerNodeKind === 'solar' && widget.powerNodeShowStrings !== false;
  const visibleStrings = showStrings
    ? solarStrings.values
        .map((v, i) => ({ index: i, value: v }))
        .filter((s) => solarStrings.visible[s.index])
    : [];
  const stringMax = Math.max(
    0,
    ...solarStrings.values.map((v, i) => (solarStrings.visible[i] && v != null ? v : 0)),
  );

  // Mini graph: an opt-in block rendering the widget's `bars` as little
  // rows. No bars, no block — a graph is never invented data.
  const graphRows = widget.powerNodeShowGraph === true ? (widget.bars ?? []) : [];
  const graphMax = Math.max(0, ...graphRows.map((b) => b.value));

  const showState = widget.powerNodeShowState !== false;
  const contentH = powerNodeContentHeight(typo.value, typo.sublabel, {
    showIcon,
    showSecondary,
    specLineCount: specLines.length,
    stringBarCount: visibleStrings.length,
    graphRowCount: graphRows.length,
    showState,
  });
  // Scale the whole box down when the grid cell is shorter than the
  // content — never clip. (Same rule as the hero readout.)
  const scale = width > 0 && height > 0 ? Math.min(1, height / contentH) : 1;

  const valueText =
    unavailable
      ? '—'
      : live.numeric == null && live.text != null
        ? live.text
        : formatPower(value);
  const valueColor = fault ? resolveColor(theme, 'alert') : primary;
  const stateLine = fitStateLine(
    widget.sublabel,
    state,
    Math.max(40, width - 16),
    Math.max(9, typo.sublabel - 2),
  );

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center overflow-hidden select-none">
      {width > 0 && height > 0 && (
        <div
          className="w-full shrink-0"
          style={{
            height: contentH,
            transform: scale < 1 ? `scale(${scale})` : undefined,
            transformOrigin: 'center center',
          }}
        >
          <div
            className="w-full h-full flex flex-col rounded-[10px] overflow-hidden"
            style={{
              backgroundColor: '#050507',
              border: `2px solid ${border}`,
              opacity: state === 'idle' ? 0.7 : 1,
            }}
          >
            <div
              className="px-2 flex items-center justify-between font-lcars font-bold shrink-0"
              style={{
                backgroundColor: border,
                color: theme.textOnBlock,
                height: 24,
                ...textStyle(typo.label, typo),
              }}
            >
              <span className="truncate">
                {truncateText(widget.label, Math.max(40, width - 16), typo.label)}
              </span>
              {!isPreview && live.bound && live.demo && <DemoBadge />}
            </div>
            <div className="flex-1 flex flex-col items-center justify-center px-2 min-h-0">
              {showIcon && (
                <svg
                  width="44"
                  height="30"
                  viewBox="0 0 44 30"
                  className="shrink-0 mb-1.5"
                  aria-hidden="true"
                >
                  {/* Mini pictogram of the physical inverter unit —
                      same drawing as the inverter node in PowerFlowWidget:
                      wall-mount box with display + LEDs, vent lines and
                      cable glands below. */}
                  <rect x="0" y="0" width="44" height="26" rx="3" fill="#050507" stroke={primary} strokeWidth="1.5" />
                  <rect x="14" y="4" width="16" height="7" rx="1" fill={primary} opacity="0.3" stroke={primary} strokeWidth="0.75" />
                  <circle cx="7" cy="7.5" r="1.2" fill={primary} />
                  <circle cx="37" cy="7.5" r="1.2" fill={primary} />
                  <line x1="6" y1="15" x2="38" y2="15" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <line x1="6" y1="18" x2="38" y2="18" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <line x1="6" y1="21" x2="38" y2="21" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <rect x="10" y="26" width="5" height="3" fill={primary} opacity="0.7" />
                  <rect x="29" y="26" width="5" height="3" fill={primary} opacity="0.7" />
                </svg>
              )}
              <div
                className="font-lcars font-bold tabular-nums text-center leading-none"
                style={{
                  color: valueColor,
                  fontSize: typo.value,
                  lineHeight: `${Math.round(typo.value * 1.15)}px`,
                }}
              >
                {valueText}
              </div>
              {showSecondary && (
                <div
                  className="font-code text-center"
                  style={{
                    color: theme.textOnDark,
                    fontSize: typo.sublabel,
                    lineHeight: `${typo.sublabel * 1.5}px`,
                  }}
                >
                  {secondary}
                </div>
              )}
              {specLines.map((line) => (
                <div
                  key={line}
                  className="font-code text-center truncate max-w-full"
                  style={{
                    color: theme.textOnDark,
                    fontSize: typo.sublabel,
                    lineHeight: `${typo.sublabel * 1.5}px`,
                  }}
                >
                  {line}
                </div>
              ))}
              {visibleStrings.map(({ index: i, value: v }) => {
                const fillPct = stringMax > 0 && v != null ? (v / stringMax) * 100 : 0;
                return (
                  <div
                    key={`string-${i}`}
                    className="w-full flex items-center gap-2"
                    style={{ height: POWER_FLOW_STRING_BAR_H }}
                  >
                    <span
                      className="font-code shrink-0"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 20 }}
                    >
                      {`S${i + 1}`}
                    </span>
                    <div
                      className="flex-1 h-[5px] rounded-full overflow-hidden"
                      style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                    >
                      {fillPct > 0 && (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${fillPct}%`, backgroundColor: primary }}
                        />
                      )}
                    </div>
                    <span
                      className="font-code shrink-0 text-right"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 52 }}
                    >
                      {v == null ? '—' : formatPower(v)}
                    </span>
                  </div>
                );
              })}
              {graphRows.map((bar, rowIdx) => {
                const fillPct = graphMax > 0 ? (bar.value / graphMax) * 100 : 0;
                return (
                  <div
                    key={`${bar.label}-${rowIdx}`}
                    className="w-full flex items-center gap-2"
                    style={{ height: POWER_FLOW_STRING_BAR_H }}
                  >
                    <span
                      className="font-code shrink-0 truncate"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 44 }}
                    >
                      {bar.label}
                    </span>
                    <div
                      className="flex-1 h-[5px] rounded-full overflow-hidden"
                      style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                    >
                      {fillPct > 0 && (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${fillPct}%`, backgroundColor: resolveColor(theme, bar.color) }}
                        />
                      )}
                    </div>
                    <span
                      className="font-code shrink-0 text-right"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 40 }}
                    >
                      {Number.isInteger(bar.value) ? String(bar.value) : bar.value.toFixed(1)}
                    </span>
                  </div>
                );
              })}
            </div>
            {showState && (
              <div
                className="font-lcars text-center shrink-0 truncate px-2"
                style={{
                  color: fault ? resolveColor(theme, 'alert') : theme.textOnDark,
                  fontSize: Math.max(9, typo.sublabel - 2),
                  lineHeight: `${typo.sublabel * 1.5}px`,
                  letterSpacing: '1.5px',
                  paddingBottom: 8,
                }}
              >
                {stateLine}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * D-pad (borrowed from LCARdS — see src/utils/dpad.ts for the
 * attribution). Nine fixed segments from the LCARdS 80×80 SVG: four
 * directional arrows, four diagonal corners, one plus-shaped centre.
 * Each segment lights up from its binding (word "on" / non-zero number
 * = active) or its static `active` demo flag when unbound; a threshold
 * breach paints the segment the alert colour. Stale/error in preview
 * dims the segment and shows `—` for its label — never a frozen state.
 * Labels are SVG text, so they scale with the pad; the font is sized
 * in viewBox units from the typography label size and clamped to fit
 * its segment zone. The pad is always square and centred, with the
 * widget label as a caption underneath when set.
 */
const DpadWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const segments = resolveDpadSegments(widget.dpadSegments);
  const showLabels = widget.dpadShowLabels !== false;
  const captionH = widget.label
    ? Math.round(typo.sublabel * 1.6) + 4
    : 0;
  const svgPx = dpadSvgPx(width, height, captionH);
  const anyBound = segments.some((s) => s.binding);
  // Bound segments show their demo value in the editor (§5.1) — the
  // DEMO marker on the caption says so.
  const anyDemo = !isPreview && anyBound;

  const states = segments.map((seg) => {
    const live = liveValueFor(seg.binding, liveData, isPreview);
    if (!seg.binding) {
      return { active: seg.active ?? false, fault: false, unavailable: false };
    }
    if (live.unavailable) {
      return { active: false, fault: false, unavailable: true };
    }
    if (live.demo) {
      return { active: seg.active ?? false, fault: false, unavailable: false };
    }
    const active =
      live.numeric != null
        ? live.numeric !== 0
        : dpadValueIsActive(live.text);
    return { active, fault: live.status === 'alert', unavailable: false };
  });

  return (
    <div
      ref={ref}
      className="w-full h-full flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {width > 0 && height > 0 && svgPx > 0 && (
        <svg
          width={svgPx}
          height={svgPx}
          viewBox={`0 0 ${DPAD_VIEWBOX} ${DPAD_VIEWBOX}`}
          role="img"
          aria-label={widget.label || 'D-pad'}
          className="shrink-0"
        >
          {segments.map((seg, i) => {
            const state = states[i];
            const fill = state.fault
              ? resolveColor(theme, 'alert')
              : state.active
                ? resolveColor(theme, seg.color ?? widget.color)
                : resolveColor(theme, seg.inactiveColor ?? 'muted');
            return (
              <path
                key={seg.id}
                d={DPAD_SEGMENT_PATHS[seg.id]}
                fill={fill}
                stroke={theme.background}
                strokeWidth={0.5}
                opacity={state.unavailable ? 0.35 : 1}
              />
            );
          })}
          <g opacity={0.3}>
            {DPAD_DECORATIVE_LINES.map((line, i) => (
              <path
                key={i}
                d={line.d}
                stroke="#000"
                strokeWidth={line.strokeWidth}
                fill="none"
              />
            ))}
          </g>
          {showLabels &&
            segments.map((seg, i) => {
              const state = states[i];
              const centre = dpadLabelCentre(seg.id);
              const fontUnits = dpadLabelFontUnits(
                state.unavailable ? '—' : seg.label,
                seg.id,
                typo.label,
                svgPx,
              );
              return (
                <text
                  key={seg.id}
                  x={centre.x}
                  y={centre.y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fill={theme.textOnBlock}
                  fontSize={fontUnits}
                  fontWeight={700}
                  fontFamily="Antonio, sans-serif"
                  opacity={state.unavailable ? 0.35 : 1}
                >
                  {state.unavailable ? '—' : seg.label}
                </text>
              );
            })}
        </svg>
      )}
      {(widget.label || anyDemo) && (
        <div
          className="font-lcars font-bold tracking-widest text-center truncate max-w-full shrink-0 flex items-center gap-1.5"
          style={{ color: resolveColor(theme, widget.color), ...textStyle(typo.sublabel, typo) }}
        >
          <span className="truncate">{widget.label}</span>
          {anyDemo && <DemoBadge />}
        </div>
      )}
    </div>
  );
};

/**
 * Alert symbol (borrowed from LCARdS — see src/utils/alertSymbol.ts
 * for the attribution). The LCARdS shield: a fill-rule-evenodd outline
 * with 12 bars that sweep in from the top and bottom caps and converge
 * on the centre, over two lines of text in the middle cavity.
 * The sweep is CSS keyframes with a per-bar delay — the Studio has no
 * WAAPI, and the flow-line work showed SMIL/CSS is the native route
 * here. Colours follow the condition preset; red uses the theme's
 * `alert` token, the other five are LCARS-standard constants. The
 * `animated` flag is the master switch (unset = on); the sweep speed
 * is `alertSpeed` (0.25–4×). Texts are SVG text, so they scale with
 * the symbol; the font is sized in viewBox units from the typography
 * label/sublabel sizes and clamped to fit the cavity zones. The symbol
 * keeps its 100:73.49 aspect and is centred, with the widget label as
 * a caption underneath when set.
 */
/**
 * The LCARdS shield emblem on its own: outline + 12 sweeping bars +
 * two cavity texts. Used by the symbol display directly, and nested
 * inside the band's outer SVG at the emblem position (nested <svg>
 * with x/y is valid SVG). Font sizes are passed in — they depend on
 * the emblem's rendered width, which differs between the displays.
 */
const AlertEmblemSvg: React.FC<{
  x?: number;
  y?: number;
  width: number;
  height: number;
  trail: string;
  lead: string;
  cycleMs: number;
  animated: boolean;
  alertText: string;
  subText: string;
  alertFontUnits: number;
  subFontUnits: number;
  label?: string;
}> = ({
  x,
  y,
  width,
  height,
  trail,
  lead,
  cycleMs,
  animated,
  alertText,
  subText,
  alertFontUnits,
  subFontUnits,
  label,
}) => {
  const alertCentre = alertTextCentre('alertLine');
  const subCentre = alertTextCentre('subLine');
  return (
    <svg
      x={x}
      y={y}
      width={width}
      height={height}
      viewBox={`0 0 ${ALERT_VIEWBOX_W} ${ALERT_VIEWBOX_H}`}
      role="img"
      aria-label={label || 'Alert symbol'}
      className="shrink-0"
    >
      <path
        fillRule="evenodd"
        clipRule="evenodd"
        d={ALERT_SHIELD_PATH}
        fill={trail}
      />
      {ALERT_BARS.map((bar, i) => (
        <line
          key={bar.id}
          x1={50}
          y1={bar.y1}
          x2={50}
          y2={bar.y2}
          strokeWidth={ALERT_BAR_STROKE_WIDTH}
          stroke={trail}
          className={animated ? 'lcars-alert-bar' : undefined}
          style={
            animated
              ? ({
                  '--alert-lead': lead,
                  '--alert-trail': trail,
                  '--alert-cycle': `${cycleMs}ms`,
                  '--alert-delay': `${alertBarDelayMs(i, cycleMs)}ms`,
                } as React.CSSProperties)
              : undefined
          }
        />
      ))}
      <text
        x={alertCentre.x}
        y={alertCentre.y}
        textAnchor="middle"
        dominantBaseline="central"
        fill={trail}
        fontSize={alertFontUnits}
        fontWeight={700}
        fontFamily="Antonio, sans-serif"
      >
        {alertText}
      </text>
      <text
        x={subCentre.x}
        y={subCentre.y}
        textAnchor="middle"
        dominantBaseline="central"
        fill={trail}
        fontSize={subFontUnits}
        fontWeight={700}
        fontFamily="Antonio, sans-serif"
      >
        {subText}
      </text>
    </svg>
  );
};

const AlertSymbolWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  /** One grid row in px (the layout's rowHeight) — the band dash
   *  matches a 1-row pill button. Optional; see the fallback in the
   *  band branch. */
  rowHeightPx?: number;
}> = ({ widget, theme, typo, rowHeightPx }) => {
  const { ref, width, height } = useElementSize();
  const condition = widget.alertCondition ?? 'red';
  const preset = ALERT_CONDITION_PRESETS[condition];
  const trail = alertTrailColor(condition, theme);
  const lead = preset.lead;
  const animated = widget.animated !== false;
  const cycleMs = alertCycleMs(widget.alertSpeed);
  const alertText = widget.alertText ?? preset.alertText;
  const subText = widget.subText ?? preset.subText;
  const captionH = widget.label ? Math.round(typo.sublabel * 1.6) + 4 : 0;
  const caption = widget.label && (
    <div
      className="font-lcars font-bold tracking-widest text-center truncate max-w-full shrink-0"
      style={{ color: resolveColor(theme, widget.color), ...textStyle(typo.sublabel, typo) }}
    >
      <span className="truncate">{widget.label}</span>
    </div>
  );

  // Band display (borrowed from LCARdS — see src/utils/alertBand.ts):
  // the same alert content as a row of dashes across the cell with
  // the emblem in the middle. The flash travels outward from the
  // emblem, one dash after another, on the same cycle as the symbol
  // sweep; the emblem keeps its own bar sweep. A cell too narrow for
  // dashes shows the emblem alone.
  if ((widget.alertDisplay ?? 'symbol') === 'band') {
    const rowH = height - captionH;
    const { width: emblemW, height: emblemH } = bandEmblemSize(
      width,
      height,
      captionH,
    );
    const layout = bandLayout(width, emblemW);
    // The dash is one grid row tall — the layout's rowHeight, passed
    // by CanvasStage — so it matches a 1-row pill button however tall
    // the band widget is (a 3-row widget used to get a 64 px dash
    // against a 44 px button). Fall back to the measured height per
    // row span when the caller does not supply it (approximate —
    // ignores the grid gap). Clamped to the drawing area: a captioned
    // 1-row band has less room than a row.
    const singleRowH = rowHeightPx ?? bandSingleRowHeight(height, widget.rowSpan);
    const dashH = bandDashHeightForWidget(singleRowH, rowH);
    const dashY = (rowH - dashH) / 2;
    // `crawl` keeps every dash at a fixed height — no --band-grow
    // at all — while `sweep` flashes AND swells. Unset = sweep.
    const bandStyle = alertBandStyle(widget.alertBandStyle);
    const isCrawl = bandStyle === 'crawl';
    // Capped so the swollen dash still fits the band widget (in a
    // 1-row band the dash already fills it, so the effective grow
    // is 1).
    const grow = bandEffectiveGrow(widget.alertBandGrow, dashH, rowH);
    const alertFontUnits = alertTextFontUnits(
      alertText,
      'alertLine',
      typo.label,
      emblemW,
    );
    const subFontUnits = alertTextFontUnits(
      subText,
      'subLine',
      typo.sublabel,
      emblemW,
    );
    return (
      <div
        ref={ref}
        className="w-full h-full flex flex-col items-center justify-center overflow-hidden select-none"
      >
        {width > 0 && rowH > 0 && emblemW > 0 && (
          <svg
            width={width}
            height={rowH}
            viewBox={`0 0 ${width} ${rowH}`}
            role="img"
            aria-label={widget.label || 'Alert band'}
            className="shrink-0"
          >
            {layout.dashes.map((d) => (
              <rect
                key={`${d.side}-${d.indexFromEmblem}`}
                x={d.x}
                y={dashY}
                width={ALERT_BAND_DASH_W}
                height={dashH}
                fill={trail}
                className={
                  animated
                    ? isCrawl
                      ? 'lcars-alert-band-crawl'
                      : 'lcars-alert-band-dash'
                    : undefined
                }
                style={
                  animated
                    ? ({
                        '--band-trail': trail,
                        '--band-cycle': `${cycleMs}ms`,
                        '--band-delay': `${bandDashDelayMs(d.indexFromEmblem, layout.dashesPerSide, cycleMs)}ms`,
                        ...(isCrawl ? {} : { '--band-grow': grow }),
                      } as React.CSSProperties)
                    : undefined
                }
              />
            ))}
            <AlertEmblemSvg
              x={layout.emblemX}
              y={0}
              width={emblemW}
              height={emblemH}
              trail={trail}
              lead={lead}
              cycleMs={cycleMs}
              animated={animated}
              alertText={alertText}
              subText={subText}
              alertFontUnits={alertFontUnits}
              subFontUnits={subFontUnits}
              label={widget.label}
            />
          </svg>
        )}
        {caption}
      </div>
    );
  }

  const { width: svgW, height: svgH } = alertSvgSize(width, height, captionH);
  const alertFontUnits = alertTextFontUnits(alertText, 'alertLine', typo.label, svgW);
  const subFontUnits = alertTextFontUnits(subText, 'subLine', typo.sublabel, svgW);

  return (
    <div
      ref={ref}
      className="w-full h-full flex flex-col items-center justify-center overflow-hidden select-none"
    >
      {width > 0 && height > 0 && svgW > 0 && (
        <AlertEmblemSvg
          width={svgW}
          height={svgH}
          trail={trail}
          lead={lead}
          cycleMs={cycleMs}
          animated={animated}
          alertText={alertText}
          subText={subText}
          alertFontUnits={alertFontUnits}
          subFontUnits={subFontUnits}
          label={widget.label}
        />
      )}
      {caption}
    </div>
  );
};

/**
 * Big Number / Hero Readout (Phase 3, §3.3). The value is the largest type
 * on the screen by design: its default is 64 px (the 56–72 px hero range
 * at 1024×600) and the Inspector's typography controls scale it. Label
 * above, unit beside the value, sublabel + direction word below. The value
 * scales down to fit the widget width rather than clipping.
 */
const HeroReadoutWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'primary');
  const { ref, width } = useElementSize();
  // Live value (§5.1, Phase 6): a bound hero readout follows its
  // binding in preview; stale/error shows `—`, never a frozen number.
  const live = liveValueFor(widget.binding, liveData, isPreview);
  const valueText = live.unavailable
    ? '—'
    : live.displayNumeric != null
      ? live.displayNumeric.toFixed(liveDecimals(widget.binding, live.displayNumeric))
      : live.text ?? String(widget.value ?? 0);
  const unitText = live.unavailable ? '' : live.unit ?? widget.unit ?? '';
  const valueColor = statusValueColor(theme, secondary, live.status);
  // Rough Antonio advance (~0.55 em per char): shrink the value to fit
  // rather than clipping it, never growing past the configured size.
  const approxWidth = (valueText.length + unitText.length * 0.55) * typo.value * 0.55;
  const fittedValue =
    width > 0 && approxWidth > width - 24
      ? Math.max(16, Math.floor((typo.value * (width - 24)) / approxWidth))
      : typo.value;

  return (
    <div
      ref={ref}
      className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
      style={{ backgroundColor: '#050507', border: `2px solid ${primary}` }}
    >
      <div
        className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
        style={{ backgroundColor: primary, color: theme.textOnBlock, ...textStyle(typo.label, typo) }}
      >
        <span className="truncate">{widget.label}</span>
        {!isPreview && live.bound && live.demo && <DemoBadge />}
      </div>
      <div className="flex-1 flex flex-col items-center justify-center px-2 py-1 min-h-0">
        <div
          className="font-lcars font-bold leading-none tabular-nums whitespace-nowrap"
          style={{ color: valueColor, ...textStyle(fittedValue, typo) }}
        >
          {valueText}
          {unitText && (
            <span className="ml-1 opacity-80" style={{ fontSize: Math.max(12, Math.round(fittedValue * 0.5)) }}>
              {unitText}
            </span>
          )}
        </div>
        {widget.sublabel && (
          <div
            className="font-lcars tracking-widest mt-1 truncate max-w-full"
            style={{ color: theme.textOnDark, ...textStyle(typo.sublabel, typo) }}
          >
            {widget.sublabel}
          </div>
        )}
      </div>
    </div>
  );
};

/**
 * Status Strip (Phase 3, §3.4). A slim always-visible strip: state word,
 * worst active alarm only, data-freshness indicator, clock. Maximum 4
 * items, severity filtered — it never becomes an alarm list (§5.3).
 */
const StatusStripWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const primary = resolveColor(theme, widget.color);
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const interval = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(interval);
  }, []);
  const items = (widget.stripItems ?? []).slice(0, 4);
  // Live values (§5.1/§5.3, Phase 6): a bound strip item follows its
  // binding; stale/error shows `—`. The worst severity across the
  // items tints the strip border — the strip shows the worst active
  // alarm, never an alarm list.
  const liveItems = items.map((item) => {
    const live = liveValueFor(item.binding, liveData, isPreview);
    return {
      item,
      live,
      value: live.unavailable ? '—' : live.text ?? item.value,
      status: live.status !== 'nominal' ? live.status : item.status,
    };
  });
  const worst = worstStatus(liveItems.map((l) => l.status));
  const borderColor = worst === 'alert' ? resolveColor(theme, 'alert') : primary;

  return (
    <div
      className="w-full h-full flex items-stretch overflow-hidden rounded-[10px] select-none"
      style={{ backgroundColor: '#050507', border: `2px solid ${borderColor}` }}
    >
      {liveItems.map(({ item, live, value, status }, idx) => {
        const itemColor = statusValueColor(theme, resolveColor(theme, item.color), status);
        return (
          <div
            key={item.id}
            className="flex-1 flex items-center gap-2 px-3 min-w-0"
            style={{ borderRight: idx < liveItems.length - 1 || widget.showClock ? `2px solid ${borderColor}` : undefined }}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ backgroundColor: itemColor }}
            />
            <span
              className="font-lcars font-bold tracking-wider whitespace-nowrap shrink-0"
              style={{ color: theme.textOnDark, ...textStyle(typo.sublabel, typo) }}
            >
              {item.label}
            </span>
            <span
              className="font-lcars font-bold tracking-wider truncate"
              style={{ color: itemColor, ...textStyle(typo.value, typo) }}
            >
              {value}
            </span>
            {!isPreview && live.bound && live.demo && <DemoBadge />}
          </div>
        );
      })}
      {widget.showClock && (
        <div className="flex items-center px-3 shrink-0">
          <span
            className="font-code tabular-nums"
            style={{ color: primary, ...textStyle(typo.value, typo) }}
          >
            {now.toTimeString().slice(0, 8)}
          </span>
        </div>
      )}
      {items.length === 0 && !widget.showClock && (
        <div className="flex-1 flex items-center justify-center">
          <span className="font-code text-neutral-500" style={textStyle(typo.sublabel, typo)}>
            No strip items — add up to 4 in the Inspector
          </span>
        </div>
      )}
    </div>
  );
};

/**
 * Line / Area Chart (Phase 7, §3.5). Time-series chart in LCARS styling:
 * thin coloured line, filled area at low opacity, time axis, min/max
 * labels. One SVG at 1:1 pixel coordinates (measured with ResizeObserver,
 * like the power-flow widget).
 *
 * Live values (§5.1, Phase 6): a bound series keeps its demo history in
 * the editor/Demo mode; in Live Preview each new poll appends the live
 * value as the newest point (rolling 24-point window), so the tail of
 * the line is live. Stale/error in preview shows `—` in the legend and
 * dims the series, never a frozen number. Thresholds recolour the
 * legend value (statusValueColor).
 */
const LineChartWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const primary = resolveColor(theme, widget.color);
  const onBlock = theme.textOnBlock;
  const series = (widget.chartSeries ?? []).slice(0, LINE_CHART_MAX_SERIES);
  const timeRange = widget.chartTimeRange ?? '24h';
  const showArea = widget.chartShowArea !== false;
  const showMinMax = widget.chartShowMinMax !== false;

  // Rolling live history: one entry per bound series, seeded from its
  // demo history. Appended once per poll (fetchedAt change) while the
  // preview is live; cleared when the widget or its series change.
  const [liveHistory, setLiveHistory] = useState<Record<string, number[]>>({});
  const seriesKey = series.map((s) => s.id).join(',');
  const historyKeyRef = useRef(`${widget.id}:${seriesKey}`);
  useEffect(() => {
    const key = `${widget.id}:${seriesKey}`;
    if (historyKeyRef.current !== key) {
      historyKeyRef.current = key;
      setLiveHistory({});
    }
  }, [widget.id, seriesKey]);
  const fetchedAt = liveData?.fetchedAt ?? null;
  useEffect(() => {
    if (!isPreview || !liveData || liveData.status !== 'live' || liveData.fetchedAt == null) return;
    setLiveHistory((prev) => {
      let changed = false;
      const next = { ...prev };
      series.forEach((s, i) => {
        if (!s.binding) return;
        const live = liveValueFor(s.binding, liveData, true);
        if (live.displayNumeric == null) return;
        const base = next[s.id] ?? lineChartSeriesValues(s, i);
        next[s.id] = rollSeriesValues(base, live.displayNumeric);
        changed = true;
      });
      return changed ? next : prev;
    });
    // Runs once per poll (fetchedAt change); `series` is read from the
    // latest render's closure.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fetchedAt]);

  const plotted = series.map((s, i) => {
    const demo = lineChartSeriesValues(s, i);
    const live = liveValueFor(s.binding, liveData, isPreview);
    const isLive = isPreview && liveData?.status === 'live' && s.binding != null;
    const values = isLive ? liveHistory[s.id] ?? demo : demo;
    const stats = lineChartStats(values);
    // `live.text` is already formatted from the RAW value (scale
    // applied once by resolveBinding). Never run formatChartValue on
    // displayNumeric — that would apply the binding's scale a second
    // time (10.40 kW → 0.01 kW). The demo fallback formats the plotted
    // (already display-unit) last value without re-scaling.
    const valueText = live.unavailable
      ? '—'
      : live.text != null
        ? live.text
        : formatChartLegendValue(stats.last, s.binding);
    return {
      series: s,
      values,
      stats,
      live,
      valueText,
      valueColor: statusValueColor(theme, resolveColor(theme, s.color), live.status),
      unavailable: live.unavailable,
    };
  });
  const anyDemo = !isPreview && plotted.some((p) => p.live.bound && p.live.demo);
  const domain = lineChartDomain(plotted.map((p) => p.values));
  const ticks = lineChartTicks(timeRange);
  const pad = LINE_CHART_PLOT_PAD;
  const gridValues = [domain.min, (domain.min + domain.max) / 2, domain.max];

  return (
    <div
      className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
      style={{
        backgroundColor: '#050507',
        border: `2px solid ${primary}`,
      }}
    >
      <div
        className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
        style={{ backgroundColor: primary, color: onBlock, ...textStyle(typo.label, typo) }}
      >
        <span className="truncate">{widget.label}</span>
        <span className="flex items-center gap-2 shrink-0">
          <span className="font-code" style={textStyle(typo.sublabel, typo)}>
            {LINE_CHART_TIME_RANGES[timeRange].label}
          </span>
          {anyDemo && <DemoBadge />}
        </span>
      </div>
      {plotted.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 px-3 py-1 shrink-0">
          {plotted.map(({ series: s, valueText, valueColor, unavailable }) => (
            <span key={s.id} className="flex items-center gap-1.5 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-[2px] shrink-0"
                style={{ backgroundColor: resolveColor(theme, s.color), opacity: unavailable ? 0.35 : 1 }}
              />
              <span
                className="font-lcars font-bold tracking-wider whitespace-nowrap"
                style={{ color: theme.textOnDark, ...textStyle(typo.sublabel, typo) }}
              >
                {s.label}
              </span>
              <span
                className="font-code tabular-nums"
                style={{ color: valueColor, ...textStyle(typo.value, typo) }}
              >
                {valueText}
              </span>
            </span>
          ))}
        </div>
      )}
      <div ref={ref} className="flex-1 min-h-0 relative">
        {series.length === 0 ? (
          <div className="w-full h-full flex items-center justify-center px-3">
            <span className="font-code text-neutral-500 text-center" style={textStyle(typo.sublabel, typo)}>
              No series — add one in the Inspector
            </span>
          </div>
        ) : (
          width > 0 &&
          height > 0 && (
            <svg
              width={width}
              height={height}
              viewBox={`0 0 ${width} ${height}`}
              className="block"
              role="img"
              aria-label={widget.label || 'Line chart'}
            >
              {/* Horizontal gridlines at min / mid / max. */}
              {gridValues.map((v, i) => {
                const y = lineChartValueY(v, height, domain);
                return (
                  <line
                    key={i}
                    x1={pad.left}
                    x2={width - pad.right}
                    y1={y}
                    y2={y}
                    stroke="#ffffff"
                    strokeOpacity={0.08}
                    strokeWidth={1}
                  />
                );
              })}
              {/* Y labels: min / max when enabled. */}
              {showMinMax && (
                <>
                  <text
                    x={pad.left - 4}
                    y={lineChartValueY(domain.max, height, domain) + 3.5}
                    textAnchor="end"
                    fill="#888"
                    fontSize={Math.max(9, typo.sublabel)}
                    fontFamily="'JetBrains Mono',monospace"
                  >
                    {formatChartValue(domain.max)}
                  </text>
                  <text
                    x={pad.left - 4}
                    y={lineChartValueY(domain.min, height, domain) + 3.5}
                    textAnchor="end"
                    fill="#888"
                    fontSize={Math.max(9, typo.sublabel)}
                    fontFamily="'JetBrains Mono',monospace"
                  >
                    {formatChartValue(domain.min)}
                  </text>
                </>
              )}
              {/* X-axis tick labels: start / mid / end of the range. */}
              <text
                x={pad.left}
                y={height - 6}
                fill="#888"
                fontSize={Math.max(9, typo.sublabel)}
                fontFamily="'JetBrains Mono',monospace"
              >
                {ticks.start}
              </text>
              <text
                x={width / 2}
                y={height - 6}
                textAnchor="middle"
                fill="#888"
                fontSize={Math.max(9, typo.sublabel)}
                fontFamily="'JetBrains Mono',monospace"
              >
                {ticks.mid}
              </text>
              <text
                x={width - pad.right}
                y={height - 6}
                textAnchor="end"
                fill="#888"
                fontSize={Math.max(9, typo.sublabel)}
                fontFamily="'JetBrains Mono',monospace"
              >
                {ticks.end}
              </text>
              {/* One line + area per series. */}
              {plotted.map(({ series: s, values, unavailable }) => {
                const geom = lineChartGeometry(values, width, height, domain);
                const color = resolveColor(theme, s.color);
                const last = geom.points[geom.points.length - 1];
                return (
                  <g key={s.id} opacity={unavailable ? 0.35 : 1}>
                    {showArea && geom.area && (
                      <path d={geom.area} fill={color} fillOpacity={0.15} />
                    )}
                    {geom.line && (
                      <polyline
                        points={geom.line}
                        fill="none"
                        stroke={color}
                        strokeWidth={2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                    )}
                    {last && <circle cx={last.x} cy={last.y} r={3} fill={color} />}
                  </g>
                );
              })}
            </svg>
          )
        )}
      </div>
    </div>
  );
};

export const LcarsWidgetRenderer: React.FC<LcarsWidgetRendererProps> = ({
  widget,
  theme,
  isPreview,
  onUpdateWidget,
  onPlayTone,
  onTriggerRedAlert,
  widgetHeightPx,
  rowHeightPx,
  liveData,
}) => {
  const primary = resolveColor(theme, widget.color);
  const secondary = resolveColor(theme, widget.secondaryColor ?? 'accent');
  const widgetSound: LcarsTone = widget.sound ?? theme.defaultSound;
  const typo = resolveTypography(widget);
  const onBlock = theme.textOnBlock;
  // Zone-fill label size for bar labels: capitals fill fontSizePercent% of
  // the widget's height (LCARdS model, cap-height ratio 0.86 for Antonio).
  const zoneLabelSize =
    widget.fontSizePercent != null && widgetHeightPx != null
      ? zoneFillFontSize(widgetHeightPx, widget.fontSizePercent)
      : typo.label;

  switch (widget.type) {
    case 'elbow': {
      return <ElbowWidget widget={widget} theme={theme} typo={typo} />;
    }

    case 'bar': {
      const capClass = getCapRadiusClass(widget.capStyle ?? 'right');
      const align = widget.align ?? 'right';
      return (
        <div className="w-full h-full flex items-center gap-2 select-none overflow-hidden">
          {align !== 'left' && (
            <div
              className={`h-full flex-1 min-w-[24px] flex items-center px-3 ${
                widget.capStyle === 'left' || widget.capStyle === 'pill' ? 'rounded-l-full' : ''
              }`}
              style={{ backgroundColor: primary }}
            >
              {widget.code && (
                <span className="font-code font-semibold" style={{ color: onBlock, opacity: 0.8, ...textStyle(typo.sublabel, typo) }}>{widget.code}</span>
              )}
            </div>
          )}

          {widget.label && (
            widget.stretch != null ? (
              <div className="flex-1 min-w-0 flex items-center px-1">
                <StretchedLabel
                  text={widget.label}
                  fontSize={zoneLabelSize}
                  stretch={widget.stretch}
                  fontWeight={typo.fontWeight ?? 700}
                  className="font-lcars font-bold leading-none tracking-wider whitespace-nowrap w-full"
                  style={{ color: primary, lineHeight: typo.lineHeight }}
                />
              </div>
            ) : (
              <div
                className="font-lcars font-bold leading-none tracking-wider whitespace-nowrap shrink-0 px-1"
                style={{ color: primary, ...textStyle(zoneLabelSize, typo) }}
              >
                {widget.label}
              </div>
            )
          )}

          {align === 'left' && (
            <div className="h-full flex-1 min-w-[24px]" style={{ backgroundColor: primary }} />
          )}

          <div className={`h-full w-8 sm:w-12 shrink-0 ${capClass}`} style={{ backgroundColor: secondary }} />
        </div>
      );
    }

    case 'text-bar': {
      // Authentic .lcars-text-bar from TheLCARS.com v26 CSS
      const align = widget.align ?? 'left';
      // The label zone is the fixed 34px bar, not the whole widget.
      const textBarLabelSize =
        widget.fontSizePercent != null
          ? zoneFillFontSize(34, widget.fontSizePercent)
          : typo.label;
      return (
        <div className="w-full h-full flex items-center select-none overflow-hidden">
          <div className="w-full h-[34px] flex items-center gap-2">
            <div className="w-9 h-full rounded-l-full shrink-0" style={{ backgroundColor: secondary }} />
            {align === 'right' && (
              <div className="flex-1 h-full" style={{ backgroundColor: primary }} />
            )}
            {align === 'center' && (
              <div className="flex-1 h-full" style={{ backgroundColor: primary }} />
            )}
            {widget.stretch != null ? (
              <div className="flex-1 min-w-0 flex items-center px-2">
                <StretchedLabel
                  text={widget.label}
                  fontSize={textBarLabelSize}
                  stretch={widget.stretch}
                  fontWeight={typo.fontWeight ?? 700}
                  className="font-lcars font-bold leading-none tracking-wider whitespace-nowrap w-full"
                  style={{ color: primary, backgroundColor: theme.background, lineHeight: typo.lineHeight }}
                />
              </div>
            ) : (
              <div
                className="font-lcars font-bold leading-none tracking-wider px-2 whitespace-nowrap shrink-0"
                style={{ color: primary, backgroundColor: theme.background, ...textStyle(textBarLabelSize, typo) }}
              >
                {widget.label}
              </div>
            )}
            {align !== 'right' && (
              <div className="flex-1 h-full" style={{ backgroundColor: primary }} />
            )}
            <div className="w-9 h-full rounded-r-full shrink-0" style={{ backgroundColor: secondary }} />
          </div>
        </div>
      );
    }

    case 'bar-panel': {
      // Authentic 5-segment .bar-panel runner with .bar-4 notched cutout & floating accent strip
      const notchBottom = (widget.notchPosition ?? 'bottom') === 'bottom';
      const seg1 = resolveColor(theme, widget.color);
      const seg2 = resolveColor(theme, 'highlight');
      const seg3 = resolveColor(theme, widget.secondaryColor ?? 'secondary');
      const seg4 = resolveColor(theme, 'info');
      const seg5 = resolveColor(theme, 'alert');

      return (
        <div className="w-full h-full flex flex-col justify-center select-none overflow-hidden relative">
          <div className="w-full h-[24px] flex gap-[5px] items-stretch">
            <div className="w-[34%] h-full" style={{ backgroundColor: seg1 }} />
            <div className="w-[6%] h-full" style={{ backgroundColor: seg2 }} />
            <div
              className="w-[15%] self-start"
              style={{
                backgroundColor: seg3,
                height: notchBottom ? '100%' : '52%',
              }}
            />
            <div className="flex-1 h-full relative" style={{ backgroundColor: seg4 }}>
              <div
                className="absolute left-0 w-[36%] h-[46%]"
                style={{
                  backgroundColor: theme.background,
                  bottom: notchBottom ? 0 : undefined,
                  top: notchBottom ? undefined : 0,
                  borderRadius: notchBottom ? '0 6px 0 0' : '0 0 6px 0',
                }}
              />
            </div>
            <div className="w-[6%] h-full" style={{ backgroundColor: seg5 }} />
          </div>
          {widget.label ? (
            <span
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 font-lcars font-bold tracking-wider whitespace-nowrap px-2"
              style={{ color: primary, backgroundColor: theme.background, ...textStyle(typo.label, typo) }}
            >
              {widget.label}
            </span>
          ) : null}
        </div>
      );
    }

    case 'cap': {
      const capClass = getCapRadiusClass(widget.capStyle ?? 'pill');
      return (
        <div
          className={`w-full h-full flex items-end justify-end px-3 py-1.5 select-none ${capClass}`}
          style={{ backgroundColor: primary }}
        >
          <span className="font-lcars font-bold leading-none truncate" style={{ color: onBlock, ...textStyle(typo.label, typo) }}>
            {widget.label}
          </span>
        </div>
      );
    }

    case 'button': {
      const capClass = getCapRadiusClass(widget.capStyle ?? 'pill');
      const bgColor = widget.active ? secondary : primary;
      return (
        <button
          type="button"
          onClick={() => {
            if (!isPreview) return;
            if (widget.color === 'alert' && onTriggerRedAlert) {
              onPlayTone('beep4');
              onTriggerRedAlert();
            } else {
              onPlayTone(widgetSound);
            }
            onUpdateWidget(widget.id, { active: !widget.active }, false);
          }}
          className={`w-full h-full flex items-end justify-between px-3.5 py-2 transition-all duration-150 ${capClass} ${
            isPreview ? 'cursor-pointer hover:brightness-115 active:scale-[0.98]' : 'cursor-grab'
          }`}
          style={{ backgroundColor: bgColor, color: onBlock }}
        >
          <span className="font-code font-semibold opacity-75 leading-none" style={textStyle(typo.sublabel, typo)}>
            {widget.code ?? ''}
          </span>
          <span className="font-lcars font-bold leading-none tracking-wider truncate ml-2" style={textStyle(typo.label, typo)}>
            {widget.label}
          </span>
        </button>
      );
    }

    case 'flatside-button': {
      // Authentic .flatside-button from TheLCARS.com v26 CSS (left bar + black vertical slit + rounded right)
      const activeColor = widget.active ? secondary : primary;
      return (
        <button
          type="button"
          onClick={() => {
            if (!isPreview) return;
            onPlayTone(widgetSound);
            onUpdateWidget(widget.id, { active: !widget.active }, false);
          }}
          className={`w-full h-full relative flex items-end justify-between rounded-r-full overflow-hidden transition-all duration-150 ${
            isPreview ? 'cursor-pointer hover:brightness-115 active:scale-[0.98]' : 'cursor-grab'
          }`}
          style={{ backgroundColor: activeColor, color: onBlock }}
        >
          {/* Left colored strip + black divider slit */}
          <div className="h-full flex shrink-0">
            <div className="w-5 h-full" style={{ backgroundColor: secondary }} />
            <div className="w-2.5 h-full" style={{ backgroundColor: theme.background }} />
          </div>
          <div className="flex-1 h-full flex items-end justify-between px-3 py-1.5 min-w-0">
            <span className="font-code font-semibold opacity-75 leading-none" style={textStyle(typo.sublabel, typo)}>
              {widget.code ?? ''}
            </span>
            <span className="font-lcars font-bold leading-none tracking-wider truncate ml-2" style={textStyle(typo.label, typo)}>
              {widget.label}
            </span>
          </div>
        </button>
      );
    }

    case 'button-group': {
      const isVertical = (widget.orientation ?? 'vertical') === 'vertical';
      const capClass = getCapRadiusClass(widget.capStyle ?? 'square');
      const items = widget.items ?? [];

      return (
        <div className={`w-full h-full flex gap-1.5 ${isVertical ? 'flex-col' : 'flex-row'}`}>
          {items.map((item) => {
            const itemColor = resolveColor(theme, item.color);
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  if (!isPreview) return;
                  onPlayTone(widgetSound);
                  const nextItems = items.map((it) => ({
                    ...it,
                    active: it.id === item.id,
                  }));
                  onUpdateWidget(widget.id, { items: nextItems }, false);
                }}
                className={`flex-1 min-h-[24px] min-w-[24px] flex items-end justify-between px-3 py-1.5 transition-all duration-150 ${capClass} ${
                  isPreview ? 'cursor-pointer hover:brightness-115 active:scale-[0.99]' : 'cursor-grab'
                }`}
                style={{
                  backgroundColor: item.active ? '#FFFFFF' : itemColor,
                  color: onBlock,
                }}
              >
                <span className="font-code font-semibold opacity-75 leading-none truncate" style={textStyle(typo.sublabel, typo)}>
                  {item.code}
                </span>
                <span className="font-lcars font-bold leading-none tracking-wider truncate ml-1.5" style={textStyle(typo.label, typo)}>
                  {item.label}
                </span>
              </button>
            );
          })}
        </div>
      );
    }

    case 'keypad': {
      // Authentic Picard .sidebar-cluster + .keypad from uploaded picard.html & picard.css!
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0', '/', '•'];
      const footerBtns = widget.keypadFooterLabels ?? ['03-967', '47-185', '26-317'];
      const buffer = widget.keypadBuffer ?? '';

      const pressKey = (k: string) => {
        if (!isPreview) return;
        onPlayTone(widget.sound ?? 'picard-key');
        const nextBuf = k === 'CLR' ? '' : (buffer + k).slice(-12);
        onUpdateWidget(widget.id, { keypadBuffer: nextBuf }, false);
      };

      return (
        <div
          className="w-full h-full flex gap-1.5 p-1 select-none overflow-hidden"
          style={{ backgroundColor: theme.background }}
        >
          {/* Left vertical rail (#cluster-alpha) */}
          <div className="w-3.5 shrink-0 flex flex-col gap-1">
            <div className="flex-1" style={{ backgroundColor: theme.colors.highlight }} />
            <div className="h-7" style={{ backgroundColor: primary }} />
          </div>

          {/* Right cluster (#cluster-beta) */}
          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
            {/* Top header display (.panel-4) */}
            <div
              className="px-2 py-1.5 flex flex-col items-end justify-between shrink-0"
              style={{ backgroundColor: '#1E2330', borderBottom: `2px solid ${theme.background}` }}
            >
              <span className="font-lcars font-bold tracking-wider truncate" style={{ color: secondary, ...textStyle(typo.label, typo) }}>
                {widget.label}
              </span>
              <span className="font-code tabular-nums tracking-widest mt-0.5" style={{ color: theme.colors.ice, ...textStyle(typo.value, typo) }}>
                {buffer || 'READY'}
              </span>
            </div>

            {/* 2-col numeric grid with left light-gray rail (.key-column) */}
            <div className="flex-1 flex gap-1.5 min-h-0">
              <div className="w-3 shrink-0" style={{ backgroundColor: secondary }} />
              <div className="flex-1 grid grid-cols-2 gap-1 min-h-0">
                {keys.map((k, idx) => {
                  const altBorder = idx % 2 === 1;
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => pressKey(k)}
                      className={`font-lcars font-bold flex items-center justify-center bg-black transition-colors ${
                        isPreview ? 'cursor-pointer hover:brightness-125 active:bg-white/10' : 'cursor-grab'
                      }`}
                      style={{
                        border: `2px solid ${altBorder ? theme.colors.muted : primary}`,
                        color: altBorder ? primary : secondary,
                        ...textStyle(typo.value, typo),
                      }}
                    >
                      {k}
                    </button>
                  );
                })}
                {footerBtns.map((label) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => pressKey('CLR')}
                    className={`col-span-2 font-code font-semibold flex items-center justify-center bg-black transition-colors ${
                      isPreview ? 'cursor-pointer hover:brightness-125' : 'cursor-grab'
                    }`}
                    style={{
                      border: `2px solid ${theme.colors.muted}`,
                      color: secondary,
                      ...textStyle(typo.sublabel, typo),
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Bottom cap (.panel-6) */}
            <div className="h-2.5 shrink-0" style={{ backgroundColor: secondary }} />
          </div>
        </div>
      );
    }

    case 'slider': {
      const min = widget.min ?? 0;
      const max = widget.max ?? 100;
      // Live value (§5.1, Phase 6): a bound slider is read-only in
      // preview — it follows its binding, stale/error shows `—`.
      const live = liveValueFor(widget.binding, liveData, isPreview);
      const value = live.unavailable ? min : live.displayNumeric ?? widget.value ?? 50;
      const valueText = live.unavailable
        ? '—'
        : live.displayNumeric != null
          ? live.displayNumeric.toFixed(liveDecimals(widget.binding, live.displayNumeric))
          : live.text ?? String(widget.value ?? 50);
      const unitText = live.unavailable ? '' : live.unit ?? widget.unit ?? '%';
      const pct = Math.max(0, Math.min(100, ((value - min) / (max - min || 1)) * 100));
      const segments = 20;
      const filledSegments = Math.round((pct / 100) * segments);

      const handlePointerValue = (e: React.MouseEvent<HTMLDivElement>) => {
        if (!isPreview || widget.binding) return;
        const rect = e.currentTarget.getBoundingClientRect();
        const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
        const nextVal = Math.round(min + ratio * (max - min));
        if (nextVal !== value) {
          onPlayTone('beep1');
          onUpdateWidget(widget.id, { value: nextVal }, false);
        }
      };

      return (
        <div
          className="w-full h-full flex items-center gap-3 px-3 py-1.5 rounded-full select-none"
          style={{
            backgroundColor: '#060608',
            border: `2px solid ${primary}`,
          }}
        >
          <span
            className="font-lcars font-bold tracking-wider whitespace-nowrap shrink-0"
            style={{ color: primary, ...textStyle(typo.label, typo) }}
          >
            {widget.label}
          </span>

          <div
            className={`flex-1 h-5 flex items-center gap-1 ${isPreview ? 'cursor-ew-resize' : ''}`}
            onClick={handlePointerValue}
            onMouseMove={(e) => {
              if (e.buttons === 1) handlePointerValue(e);
            }}
          >
            {Array.from({ length: segments }).map((_, idx) => {
              const isFilled = idx < filledSegments;
              return (
                <div
                  key={idx}
                  className="flex-1 h-full rounded-[2px] transition-colors duration-75"
                  style={{
                    backgroundColor: isFilled
                      ? idx > segments * 0.8
                        ? secondary
                        : primary
                      : '#1A1C22',
                  }}
                />
              );
            })}
          </div>

          <span
            className="font-code font-semibold tabular-nums whitespace-nowrap shrink-0 min-w-[42px] text-right"
            style={{ color: statusValueColor(theme, secondary, live.status), ...textStyle(typo.value, typo) }}
          >
            {valueText}
            {unitText}
          </span>
        </div>
      );
    }

    case 'toggle': {
      const active = Boolean(widget.active);
      const activeColor = active ? secondary : primary;
      return (
        <button
          type="button"
          onClick={() => {
            if (!isPreview) return;
            onPlayTone(widgetSound);
            onUpdateWidget(widget.id, { active: !active }, false);
          }}
          className={`w-full h-full flex items-center justify-between gap-2 pl-4 pr-1.5 py-1 rounded-full transition-colors duration-150 ${
            isPreview ? 'cursor-pointer hover:brightness-110' : 'cursor-grab'
          }`}
          style={{
            backgroundColor: '#060608',
            border: `2px solid ${activeColor}`,
          }}
        >
          <span
            className="font-lcars font-bold tracking-wider truncate"
            style={{ color: activeColor, ...textStyle(typo.label, typo) }}
          >
            {widget.label}
          </span>
          <span
            className="font-lcars font-bold px-3 py-1 rounded-full whitespace-nowrap shrink-0 transition-colors"
            style={{ backgroundColor: activeColor, color: onBlock, ...textStyle(typo.sublabel, typo) }}
          >
            {active ? widget.onLabel ?? 'ONLINE' : widget.offLabel ?? 'STANDBY'}
          </span>
        </button>
      );
    }

    case 'accordion': {
      // Authentic .accordion from all 6 TheLCARS.com v26 stylesheets
      const items = widget.accordionItems ?? [];
      return (
        <div className="w-full h-full flex flex-col gap-1.5 overflow-y-auto pr-0.5 select-none">
          {items.map((item) => {
            const isOpen = Boolean(item.open);
            return (
              <div key={item.id} className="flex flex-col shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    if (!isPreview) return;
                    onPlayTone(widgetSound);
                    const next = items.map((it) =>
                      it.id === item.id ? { ...it, open: !it.open } : it
                    );
                    onUpdateWidget(widget.id, { accordionItems: next }, false);
                  }}
                  className={`w-full h-9 rounded-full flex items-center overflow-hidden transition-colors ${
                    isPreview ? 'cursor-pointer hover:brightness-110' : 'cursor-grab'
                  }`}
                  style={{ backgroundColor: isOpen ? theme.colors.alert : primary, color: onBlock }}
                >
                  <div
                    className="w-8 h-full shrink-0"
                    style={{ backgroundColor: isOpen ? theme.colors.ice : secondary }}
                  />
                  <div className="w-2 h-full shrink-0" style={{ backgroundColor: theme.background }} />
                  <span className="flex-1 text-left font-lcars font-bold tracking-wider px-3 truncate" style={textStyle(typo.label, typo)}>
                    {item.title}
                  </span>
                  <span
                    className="px-3 font-bold transition-transform duration-200"
                    style={{ transform: isOpen ? 'rotate(-90deg)' : 'rotate(90deg)', ...textStyle(typo.sublabel, typo) }}
                  >
                    ❯
                  </span>
                </button>
                {isOpen && (
                  <div
                    className="px-5 py-2 leading-relaxed font-studio"
                    style={{ color: theme.textOnDark, ...textStyle(typo.sublabel, typo) }}
                  >
                    {item.content}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      );
    }

    case 'readout': {
      // Live value (§5.1, Phase 6): a bound readout follows its binding
      // in preview; stale/error shows `—`, never a frozen number. The
      // editor shows the demo value with a DEMO marker.
      const live = liveValueFor(widget.binding, liveData, isPreview);
      const valueText = live.unavailable
        ? '—'
        : live.displayNumeric != null
          ? live.displayNumeric.toFixed(liveDecimals(widget.binding, live.displayNumeric))
          : live.text ?? String(widget.value ?? 0);
      const unitText = live.unavailable ? '' : live.unit ?? widget.unit ?? '';
      const valueColor = statusValueColor(theme, secondary, live.status);
      return (
        <div
          className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
          style={{
            backgroundColor: '#050507',
            border: `2px solid ${primary}`,
          }}
        >
          <div
            className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
            style={{ backgroundColor: primary, color: onBlock, ...textStyle(typo.label, typo) }}
          >
            <span className="truncate">{widget.label}</span>
            {!isPreview && live.bound && live.demo && <DemoBadge />}
          </div>
          <div className="flex-1 flex flex-col items-center justify-center px-2 py-1 min-h-0">
            <div
              className="font-lcars font-bold leading-none tabular-nums"
              style={{ color: valueColor, ...textStyle(typo.value, typo) }}
            >
              {valueText}
              {unitText && (
                <span className="ml-1 opacity-80" style={{ fontSize: Math.max(10, Math.round(typo.value * 0.55)) }}>
                  {unitText}
                </span>
              )}
            </div>
            {(widget.sublabel || widget.entityId) && (
              <div className="font-code text-neutral-400 mt-1 truncate max-w-full" style={textStyle(typo.sublabel, typo)}>
                {widget.sublabel || widget.entityId}
              </div>
            )}
          </div>
        </div>
      );
    }

    case 'bar-graph': {
      const bars = widget.bars ?? [];
      return (
        <div
          className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
          style={{
            backgroundColor: '#050507',
            border: `2px solid ${primary}`,
          }}
        >
          <div
            className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
            style={{ backgroundColor: primary, color: onBlock, ...textStyle(typo.label, typo) }}
          >
            <span className="truncate">{widget.label}</span>
            <span className="font-code" style={textStyle(typo.sublabel, typo)}>{bars.length} CH</span>
          </div>
          <div className="flex-1 flex items-end gap-2 px-3 pt-2.5 pb-1.5 min-h-0">
            {bars.map((bar, idx) => {
              const barColor = resolveColor(theme, bar.color);
              const clamped = Math.max(5, Math.min(100, bar.value));
              return (
                <div key={`${bar.label}-${idx}`} className="flex-1 h-full flex flex-col items-center gap-1 min-w-0">
                  <span className="font-code tabular-nums text-neutral-400" style={textStyle(typo.sublabel, typo)}>{clamped}</span>
                  <div className="flex-1 w-full bg-[#13151B] rounded-t-[4px] flex items-end overflow-hidden p-[2px]">
                    <div
                      className="w-full rounded-t-[2px] transition-all duration-300"
                      style={{
                        height: `${clamped}%`,
                        backgroundColor: barColor,
                      }}
                    />
                  </div>
                  <span className="font-lcars font-bold truncate" style={{ color: barColor, ...textStyle(typo.value, typo) }}>
                    {bar.label}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'gauge': {
      const min = widget.min ?? 0;
      const max = widget.max ?? 100;
      // Live value (§5.1, Phase 6): a bound gauge follows its binding
      // in preview; stale/error shows `—` on the dial.
      const live = liveValueFor(widget.binding, liveData, isPreview);
      const value = live.unavailable
        ? min
        : live.displayNumeric ?? widget.value ?? 50;
      const valueText = live.unavailable
        ? '—'
        : live.displayNumeric != null
          ? live.displayNumeric.toFixed(liveDecimals(widget.binding, live.displayNumeric))
          : live.text ?? String(widget.value ?? 50);
      const unitText = live.unavailable ? '' : live.unit ?? widget.unit ?? '%';
      const gaugeColor = statusValueColor(theme, secondary, live.status);
      const pct = Math.max(0, Math.min(1, (value - min) / (max - min || 1)));
      const radius = 42;
      const circumference = 2 * Math.PI * radius;
      const arcSpan = circumference * 0.72;
      const dashOffset = arcSpan * (1 - pct);

      return (
        <div
          className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
          style={{
            backgroundColor: '#050507',
            border: `2px solid ${primary}`,
          }}
        >
          <div
            className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
            style={{ backgroundColor: primary, color: onBlock, ...textStyle(typo.label, typo) }}
          >
            <span className="truncate">{widget.label}</span>
            {!isPreview && live.bound && live.demo && <DemoBadge />}
          </div>
          <div className="flex-1 flex items-center justify-center p-1.5 min-h-0 relative">
            <svg viewBox="0 0 110 100" className="w-full h-full max-w-[140px] max-h-[120px]">
              <circle
                cx="55"
                cy="56"
                r={radius}
                fill="none"
                stroke="#1A1D24"
                strokeWidth="10"
                strokeDasharray={`${arcSpan} ${circumference}`}
                strokeLinecap="butt"
                transform="rotate(140 55 56)"
              />
              <circle
                cx="55"
                cy="56"
                r={radius}
                fill="none"
                stroke={live.status === 'alert' ? resolveColor(theme, 'alert') : pct > 0.85 ? primary : gaugeColor}
                strokeWidth="10"
                strokeDasharray={`${arcSpan} ${circumference}`}
                strokeDashoffset={dashOffset}
                strokeLinecap="butt"
                transform="rotate(140 55 56)"
                className="transition-all duration-300"
              />
              <text
                x="55"
                y="58"
                textAnchor="middle"
                fill={primary}
                fontSize={typo.value}
                fontWeight="700"
                fontFamily="Antonio, sans-serif"
              >
                {valueText}
                {unitText}
              </text>
              <text
                x="55"
                y="74"
                textAnchor="middle"
                fill="#888"
                fontSize={typo.sublabel}
                fontFamily="JetBrains Mono, monospace"
              >
                {min}–{max}
              </text>
            </svg>
          </div>
        </div>
      );
    }

    case 'cascade':
      return <DataCascadeView widget={widget} theme={theme} />;

    case 'status-list': {
      const items = widget.statusItems ?? [];
      return (
        <div
          className="w-full h-full flex flex-col overflow-hidden rounded-[14px] select-none"
          style={{
            backgroundColor: '#050507',
            border: `2px solid ${primary}`,
          }}
        >
          <div
            className="px-3 py-0.5 flex items-center justify-between font-lcars font-bold shrink-0"
            style={{ backgroundColor: primary, color: onBlock, ...textStyle(typo.label, typo) }}
          >
            <span className="truncate">{widget.label}</span>
          </div>
          <div className="flex-1 flex flex-col justify-center gap-1.5 px-3 py-1.5 overflow-hidden">
            {items.map((item) => {
              // Live value (§5.1, Phase 6): a bound row follows its
              // binding; stale/error shows `—`; thresholds recolour it.
              const live = liveValueFor(item.binding, liveData, isPreview);
              const value = live.unavailable ? '—' : live.text ?? item.value;
              const status = live.status !== 'nominal' ? live.status : item.status;
              const rowColor = statusValueColor(theme, resolveColor(theme, item.color), status);
              return (
                <div key={item.id} className="flex items-center gap-2 min-w-0">
                  <span className="w-4 h-2 rounded-full shrink-0" style={{ backgroundColor: rowColor }} />
                  <span className="font-lcars tracking-wide text-neutral-200 truncate flex-1" style={textStyle(typo.label, typo)}>
                    {item.label}
                  </span>
                  <span
                    className="font-code font-semibold tabular-nums whitespace-nowrap shrink-0"
                    style={{ color: rowColor, ...textStyle(typo.value, typo) }}
                  >
                    {value}
                  </span>
                  {!isPreview && live.bound && live.demo && <DemoBadge />}
                </div>
              );
            })}
          </div>
        </div>
      );
    }

    case 'bullet-list': {
      // Authentic .lcars-list with oval 34x18px pill bullets
      const items = widget.bulletItems ?? [];
      return (
        <div
          className="w-full h-full flex flex-col justify-center gap-2 px-3 py-2 overflow-hidden select-none"
          style={{ backgroundColor: theme.background }}
        >
          {widget.label && (
            <div className="font-lcars font-bold tracking-widest opacity-80" style={{ color: primary, ...textStyle(typo.label, typo) }}>
              {widget.label}
            </div>
          )}
          <ul className="space-y-1.5 overflow-hidden">
            {items.map((item) => {
              const bc = resolveColor(theme, item.color);
              return (
                <li key={item.id} className="flex items-center gap-3 min-w-0">
                  <span
                    className="w-7 h-3.5 rounded-full shrink-0"
                    style={{ backgroundColor: bc }}
                  />
                  <span
                    className="font-lcars tracking-wide truncate"
                    style={{ color: theme.textOnDark, ...textStyle(typo.value, typo) }}
                  >
                    {item.text}
                  </span>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }

    case 'image-frame': {
      // Authentic .image-frame from TheLCARS.com v26 CSS with sweeping corner, left dual-bar, and 5-block base
      const accent = resolveColor(theme, 'highlight');
      return (
        <div
          className="w-full h-full flex flex-col relative overflow-hidden select-none"
          style={{
            background: `linear-gradient(${primary} 54%, ${secondary} 46%)`,
            borderRadius: '32px 18px 0 32px',
          }}
        >
          {/* Top title runner (.imgf-title) */}
          <div className="h-7 flex items-center justify-end pr-8 relative z-10 shrink-0">
            <div
              className="px-2.5 h-full flex items-center font-lcars font-bold leading-none tracking-wider truncate"
              style={{ backgroundColor: theme.background, color: accent, ...textStyle(typo.label, typo) }}
            >
              {widget.label}
            </div>
            <div
              className="w-7 h-full rounded-r-full absolute right-0 top-0"
              style={{ backgroundColor: accent }}
            />
          </div>

          {/* Inner body (.imgf-image-body) */}
          <div
            className="flex-1 min-h-0 ml-7 p-2.5 flex items-center justify-center rounded-l-[20px] overflow-hidden"
            style={{ backgroundColor: theme.background }}
          >
            <div
              className="w-full h-full rounded-[14px] p-2 flex items-center justify-center overflow-hidden"
              style={{ border: `2px solid ${secondary}` }}
            >
              <img
                src={widget.imageUrl || starfleetEmblemUrl()}
                alt={widget.label}
                referrerPolicy="no-referrer"
                className="max-w-full max-h-full object-contain"
              />
            </div>
          </div>

          {/* 5-block segmented base (.imgf-base) */}
          <div
            className="h-5 ml-14 grid gap-1.5 shrink-0"
            style={{
              gridTemplateColumns: '22% 16% 24px 18% 1fr',
              backgroundColor: theme.background,
              paddingLeft: '6px',
            }}
          >
            <div style={{ backgroundColor: accent }} />
            <div style={{ backgroundColor: secondary }} />
            <div
              style={{
                backgroundColor: theme.background,
                borderLeft: `6px solid ${accent}`,
                borderRight: `6px solid ${secondary}`,
              }}
            />
            <div style={{ backgroundColor: secondary }} />
            <div style={{ backgroundColor: theme.background }} />
          </div>
        </div>
      );
    }

    case 'emblem': {
      // Authentic Picard .top-display-right header featuring Starfleet Command emblem + title + access line
      return (
        <div
          className="w-full h-full flex flex-col items-center justify-center p-3 relative overflow-hidden select-none rounded-bl-[24px]"
          style={{
            backgroundColor: theme.background,
            borderLeft: `2px solid ${theme.colors.muted}`,
            borderBottom: `2px solid ${theme.colors.muted}`,
          }}
        >
          <img
            src={widget.imageUrl || starfleetEmblemUrl()}
            alt="Starfleet Command Emblem"
            referrerPolicy="no-referrer"
            className="h-[52%] max-h-[110px] w-auto object-contain mb-1.5"
          />
          <div
            className="font-lcars font-bold tracking-wider text-center leading-tight truncate max-w-full"
            style={{ color: primary, ...textStyle(typo.label, typo) }}
          >
            {widget.label}
          </div>
          {widget.sublabel && (
            <div
              className="font-lcars tracking-widest text-center mt-0.5 truncate max-w-full opacity-80"
              style={{ color: secondary, ...textStyle(typo.sublabel, typo) }}
            >
              {widget.sublabel}
            </div>
          )}
        </div>
      );
    }

    case 'schematic':
      return <SchematicView widget={widget} theme={theme} />;

    case 'clock':
      return <ClockWidgetView widget={widget} theme={theme} />;

    case 'heading': {
      const alignClass =
        widget.align === 'center'
          ? 'items-center text-center'
          : widget.align === 'right'
          ? 'items-end text-right'
          : 'items-start text-left';
      return (
        <div className={`w-full h-full flex flex-col justify-center px-2 select-none ${alignClass}`}>
          {widget.stretch != null ? (
            <StretchedLabel
              text={widget.label}
              fontSize={zoneLabelSize}
              stretch={widget.stretch}
              fontWeight={typo.fontWeight ?? 700}
              className="font-lcars font-bold leading-none tracking-wider truncate max-w-full"
              style={{ color: primary, lineHeight: typo.lineHeight }}
            />
          ) : (
            <div
              className="font-lcars font-bold leading-none tracking-wider truncate max-w-full"
              style={{ color: primary, ...textStyle(zoneLabelSize, typo) }}
            >
              {widget.label}
            </div>
          )}
          {widget.bodyText && (
            <div
              className="font-lcars tracking-widest opacity-80 mt-1 truncate max-w-full"
              style={{ color: secondary, ...textStyle(typo.sublabel, typo) }}
            >
              {widget.bodyText}
            </div>
          )}
        </div>
      );
    }

    case 'blockquote': {
      // Authentic TheLCARS.com blockquote with rounded 8px vertical pill bar
      return (
        <div
          className="w-full h-full flex items-stretch gap-3.5 px-3 py-2 select-none overflow-hidden"
          style={{ backgroundColor: theme.background }}
        >
          <div className="w-2.5 rounded-full shrink-0" style={{ backgroundColor: primary }} />
          <div className="flex-1 flex flex-col justify-center min-w-0">
            <div
              className="font-lcars font-bold tracking-wider truncate"
              style={{ color: primary, ...textStyle(typo.label, typo) }}
            >
              {widget.label}
            </div>
            {widget.bodyText && (
              <p
                className="font-lcars tracking-wide mt-1 leading-snug line-clamp-3 opacity-85"
                style={{ color: secondary, ...textStyle(typo.sublabel, typo) }}
              >
                {widget.bodyText}
              </p>
            )}
          </div>
        </div>
      );
    }

    case 'power-flow': {
      return <PowerFlowWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }

    case 'power-node': {
      return <PowerNodeWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }

    case 'dpad': {
      return <DpadWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }

    case 'alert-symbol': {
      return <AlertSymbolWidget widget={widget} theme={theme} typo={typo} rowHeightPx={rowHeightPx} />;
    }

    case 'flow-line': {
      // Mini-plan Phase 2: a flow line spans its endpoints, so it is
      // rendered by the CanvasStage overlay, not inside a grid cell.
      // This case only guards other render paths — it draws nothing.
      return null;
    }

    case 'group': {
      // Mini-plan Phase 3: the group frame. The children are separate
      // grid cells rendered above this frame (CanvasStage forces the
      // group cell to a low z-index), so the frame is just a border
      // with a label tab overlapping its top edge — the tab sits on
      // the padding the derived frame leaves around the children, so
      // it never covers a child. The frame is pointer-transparent
      // here; the CanvasStage cell div owns the drag/click handling.
      // The frame is an editing aid: in Live Preview it only renders
      // when the group opts in (showFrameInPreview, default off).
      // The editor canvas always shows it — this gate is preview-only.
      if (isPreview && !widget.showFrameInPreview) return null;
      const childCount = (widget.groupChildren ?? []).length;
      return (
        <div className="w-full h-full relative select-none pointer-events-none">
          <div
            className="absolute inset-0 rounded-[10px] border-2 border-dashed"
            style={{ borderColor: primary }}
          />
          <div
            className="absolute -top-[11px] left-3 px-2 py-px rounded font-lcars font-bold tracking-widest whitespace-nowrap"
            style={{
              backgroundColor: theme.background,
              color: primary,
              fontSize: Math.max(11, typo.label),
              border: `1px solid ${primary}`,
            }}
          >
            {widget.label || 'GROUP'}
            {childCount > 0 ? ` · ${childCount}` : ' · EMPTY'}
          </div>
        </div>
      );
    }

    case 'hero-readout': {
      return <HeroReadoutWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }

    case 'status-strip': {
      return <StatusStripWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }

    case 'line-chart': {
      return <LineChartWidget widget={widget} theme={theme} typo={typo} liveData={liveData} isPreview={isPreview} />;
    }
  }
};
