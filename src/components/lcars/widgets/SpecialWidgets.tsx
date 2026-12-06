import React from "react";
import { resolveColor } from "../../../data/themes";
import type { LcarsThemePalette, LcarsWidget } from "../../../types/lcars";
import type { LiveData } from "../../../utils/bindings";
import {
  DPAD_DECORATIVE_LINES,
  DPAD_SEGMENT_PATHS,
  DPAD_VIEWBOX,
  dpadLabelCentre,
  dpadLabelFontUnits,
  dpadSvgPx,
  dpadValueIsActive,
  resolveDpadSegments,
} from "../../../utils/dpad";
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
} from "../../../utils/alertSymbol";
import {
  ALERT_BAND_DASH_W,
  alertBandStyle,
  bandDashDelayMs,
  bandDashHeightForWidget,
  bandEffectiveGrow,
  bandEmblemSize,
  bandLayout,
  bandSingleRowHeight,
} from "../../../utils/alertBand";
import {
  buildElbowPaths,
  elbowBarSide,
  elbowPillarSide,
} from "../../../utils/elbowGeometry";
import type { ResolvedTypography } from "../../../utils/typography";
import { DemoBadge, liveValueFor, textStyle, useElementSize } from "./shared";

export const ElbowWidget: React.FC<{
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


export const DpadWidget: React.FC<{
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

export const AlertSymbolWidget: React.FC<{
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
