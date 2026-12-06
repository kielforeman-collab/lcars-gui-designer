import React, { useEffect, useMemo, useRef, useState } from "react";
import { resolveColor } from "../../../data/themes";
import type { LcarsThemePalette, LcarsWidget } from "../../../types/lcars";
import { worstStatus, type LiveData } from "../../../utils/bindings";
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
} from "../../../utils/lineChart";
import { resolveTypography, type ResolvedTypography } from "../../../utils/typography";
import {
  DemoBadge,
  liveDecimals,
  liveValueFor,
  statusValueColor,
  textStyle,
  useElementSize,
} from "./shared";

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

export const DataCascadeView: React.FC<{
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

export const ClockWidgetView: React.FC<{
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

export const SchematicView: React.FC<{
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

export const HeroReadoutWidget: React.FC<{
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
export const StatusStripWidget: React.FC<{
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
export const LineChartWidget: React.FC<{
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

