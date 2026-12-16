import React from "react";
import { resolveColor } from "../../data/themes";
import type { LcarsThemePalette, LcarsWidget } from "../../types/lcars";
import type { LcarsTone } from "../../utils/sound";
import { starfleetEmblemUrl } from "../../utils/assets";
import { EmblemView } from "./emblems";
import type { LiveData } from "../../utils/bindings";
import {
  resolveTypography,
  zoneFillFontSize,
} from "../../utils/typography";
import { PowerFlowWidget, PowerNodeWidget } from "./widgets/PowerFlowWidgets";
import { AlertSymbolWidget, DpadWidget, ElbowWidget } from "./widgets/SpecialWidgets";
import {
  ClockWidgetView,
  DataCascadeView,
  HeroReadoutWidget,
  LineChartWidget,
  SchematicView,
  StatusStripWidget,
} from "./widgets/TelemetryWidgets";
import {
  DemoBadge,
  StretchedLabel,
  getCapRadiusClass,
  liveDecimals,
  liveValueFor,
  statusValueColor,
  textStyle,
} from "./widgets/shared";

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
              {widget.emblemVariant ? (
                <EmblemView variant={widget.emblemVariant} className="max-w-full max-h-full object-contain" style={{ height: '100%' }} />
              ) : (
                <img src={widget.imageUrl || starfleetEmblemUrl()} alt={widget.label} referrerPolicy="no-referrer" className="max-w-full max-h-full object-contain" />
              )}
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
          {widget.emblemVariant ? (
            <EmblemView variant={widget.emblemVariant} className="h-[52%] max-h-[110px] w-auto object-contain mb-1.5" />
          ) : (
            <img src={widget.imageUrl || starfleetEmblemUrl()} alt="Starfleet Command Emblem" referrerPolicy="no-referrer" className="h-[52%] max-h-[110px] w-auto object-contain mb-1.5" />
          )}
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
