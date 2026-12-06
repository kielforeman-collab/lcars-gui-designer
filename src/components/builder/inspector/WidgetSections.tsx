import React, { useState } from "react";
import { Link2, Plus, Trash2 } from "lucide-react";
import { COLOR_TOKENS, resolveColor } from "../../../data/themes";
import type {
  AlertCondition,
  DpadSegment,
  DpadSegmentId,
  LcarsThemePalette,
  LcarsWidget,
  LineChartTimeRange,
} from "../../../types/lcars";
import {
  ALERT_CONDITIONS,
  ALERT_CONDITION_NAMES,
  ALERT_CONDITION_PRESETS,
} from "../../../utils/alertSymbol";
import {
  DPAD_SEGMENT_IDS,
  DPAD_SEGMENT_NAMES,
  resolveDpadSegments,
} from "../../../utils/dpad";
import {
  elbowIsDiagonalCap,
  elbowSupportsSegmented,
  resolveElbowRadii,
} from "../../../utils/elbowGeometry";
import {
  LINE_CHART_MAX_SERIES,
  LINE_CHART_TIME_RANGES,
} from "../../../utils/lineChart";
import { STATUS_STRIP_MAX_ITEMS } from "../../../utils/powerFlow";
import { ELBOW_VARIANT_GROUPS } from "./shared";
import { BindingSection } from "./TypographyAndTheme";

export const ElbowSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  const variant = w.corner ?? 'top-left';
  const barH = Math.max(16, Math.min(64, w.elbowBarSize ?? 28));
  const pilW = Math.max(64, Math.min(220, w.elbowPillarSize ?? 124));
  const classic = resolveElbowRadii(pilW, barH);
  const outer = w.elbowOuterCurve ?? classic.outer;
  const inner = w.elbowInnerCurve ?? classic.inner;
  const segmented = w.elbowStyle === 'segmented';
  const canSegment = elbowSupportsSegmented(variant);
  const isDiagonal = elbowIsDiagonalCap(variant);

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    isAuto: boolean,
    onChange: (v: number) => void,
    onAuto: () => void,
    showAuto = true,
  ) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] text-neutral-400">{label}</span>
        <span className="flex items-center gap-1.5">
          <span className="text-[11px] text-neutral-300 tabular-nums">
            {value} px{isAuto ? ' (auto)' : ''}
          </span>
          {showAuto && !isAuto && (
            <button
              type="button"
              onClick={onAuto}
              className="text-[10px] text-[#FF9900] hover:underline"
            >
              Auto
            </button>
          )}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#FF9900]"
      />
    </div>
  );

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <div>
        <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
          Variant
        </span>
        {ELBOW_VARIANT_GROUPS.map((group) => (
          <div key={group.label} className="mb-2 last:mb-0">
            <span className="block text-[10px] text-neutral-500 mb-1">{group.label}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {group.items.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => update({ corner: c.value })}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    variant === c.value
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Bar Height (px)</span>
          <input
            type="number"
            min={16}
            max={64}
            value={w.elbowBarSize ?? 28}
            onChange={(e) => update({ elbowBarSize: Number(e.target.value) || 28 })}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Pillar Width (px)</span>
          <input
            type="number"
            min={64}
            max={220}
            value={w.elbowPillarSize ?? 124}
            onChange={(e) => update({ elbowPillarSize: Number(e.target.value) || 124 })}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
      </div>
      <div className="space-y-2.5">
        {sliderRow(
          'Outer Curve',
          outer,
          0,
          120,
          w.elbowOuterCurve == null,
          (v) => update({ elbowOuterCurve: v }, false),
          () => update({ elbowOuterCurve: undefined }),
        )}
        {sliderRow(
          'Inner Curve',
          inner,
          0,
          60,
          w.elbowInnerCurve == null,
          (v) => update({ elbowInnerCurve: v }, false),
          () => update({ elbowInnerCurve: undefined }),
        )}
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          Classic rule: outer = half the pillar ({classic.outer} px), inner = half the
          outer ({classic.inner} px). Auto follows the bars; drag to override.
        </p>
      </div>
      <div>
        <button
          type="button"
          disabled={!canSegment}
          onClick={() => update({ elbowStyle: segmented ? 'simple' : 'segmented' })}
          className={`w-full px-2 py-1.5 text-xs rounded-md border transition-colors ${
            segmented
              ? 'bg-[#232838] border-[#FF9900] text-white'
              : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          Segmented (double elbow){segmented ? ' — on' : ' — off'}
        </button>
        {!canSegment && (
          <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
            Segmented applies to corner and diagonal-cap variants only (LCARdS).
          </p>
        )}
        {segmented && canSegment && (
          <div className="mt-2.5">
            {sliderRow(
              'Gap',
              w.elbowGap ?? 4,
              0,
              50,
              false,
              (v) => update({ elbowGap: v }, false),
              () => update({ elbowGap: undefined }),
              false,
            )}
            <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
              Inner elbow colour is the Secondary colour.
            </p>
          </div>
        )}
      </div>
      {isDiagonal && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-neutral-400">Diagonal Angle</span>
            <span className="text-[11px] text-neutral-300 tabular-nums">
              {w.elbowDiagonalAngle ?? 45}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            value={w.elbowDiagonalAngle ?? 45}
            onChange={(e) => update({ elbowDiagonalAngle: Number(e.target.value) }, false)}
            className="w-full accent-[#FF9900]"
          />
          <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
            45° cuts evenly; a smaller angle runs the cut further along the bar.
          </p>
        </div>
      )}
    </div>
  );
};

/** Power-flow section (Phase 3, §3.1): preset picker, node editor, edge editor. */

export const AlertSymbolSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  const condition = w.alertCondition ?? 'red';
  const preset = ALERT_CONDITION_PRESETS[condition];
  const selectCls =
    'bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';
  const inputCls =
    'flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs';

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Alert Symbol
      </span>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        The LCARS alert shield: 12 bars sweep in from the top and bottom
        caps and converge on the centre. The condition sets the colours
        and the default texts; red follows the theme&apos;s alert colour.
        Band shows the same alert as a row of flashing dashes across
        the cell with the emblem in the middle — use a wide, short
        cell for the full-width look.
      </p>

      <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Display</span>
        <select
          value={w.alertDisplay ?? 'symbol'}
          onChange={(e) =>
            update({
              alertDisplay: e.target.value as 'symbol' | 'band',
            })
          }
          title="Symbol: the shield alone. Band: a row of flashing dashes with the emblem in the middle"
          className={selectCls}
        >
          <option value="symbol">Symbol</option>
          <option value="band">Band</option>
        </select>
      </label>

      {(w.alertDisplay ?? 'symbol') === 'band' && (
        <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
          <span>Animation</span>
          <select
            value={w.alertBandStyle ?? 'sweep'}
            onChange={(e) =>
              update({
                alertBandStyle: e.target.value as 'sweep' | 'crawl',
              })
            }
            title="Sweep: dashes flash and swell in height as the flash passes. Crawl: fixed-height dashes, only the colour crawls along the band — the original LCARdS look"
            className={selectCls}
          >
            <option value="sweep">Sweep</option>
            <option value="crawl">Crawl</option>
          </select>
        </label>
      )}

      <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Condition</span>
        <select
          value={condition}
          onChange={(e) => {
            const next = e.target.value as AlertCondition;
            const nextPreset = ALERT_CONDITION_PRESETS[next];
            update({
              alertCondition: next,
              alertText: nextPreset.alertText,
              subText: nextPreset.subText,
            });
          }}
          title="Condition preset — re-applies the preset colours and texts"
          className={selectCls}
        >
          {ALERT_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {ALERT_CONDITION_NAMES[c]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-neutral-300">
        <span className="w-[74px] shrink-0 text-[11px] text-neutral-400">
          Alert text
        </span>
        <input
          type="text"
          value={w.alertText ?? preset.alertText}
          onChange={(e) => update({ alertText: e.target.value }, false)}
          title="Top line inside the shield"
          className={inputCls}
        />
      </label>

      <label className="flex items-center gap-1.5 text-xs text-neutral-300">
        <span className="w-[74px] shrink-0 text-[11px] text-neutral-400">
          Sub text
        </span>
        <input
          type="text"
          value={w.subText ?? preset.subText}
          onChange={(e) => update({ subText: e.target.value }, false)}
          title="Lower line inside the shield"
          className={inputCls}
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Animate bar sweep</span>
        <input
          type="checkbox"
          checked={w.animated !== false}
          onChange={(e) => update({ animated: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="block">
        <span className="flex items-center justify-between text-xs text-neutral-300">
          <span>Animation speed</span>
          <span className="text-neutral-500 tabular-nums">
            ×{w.alertSpeed ?? 1}
          </span>
        </span>
        <input
          type="range"
          min={0.25}
          max={4}
          step={0.25}
          value={w.alertSpeed ?? 1}
          disabled={w.animated === false}
          onChange={(e) => update({ alertSpeed: Number(e.target.value) })}
          className="w-full accent-[#FF9900] disabled:opacity-40"
        />
        <span className="flex items-center justify-between text-[11px] text-neutral-500">
          <span>slower</span>
          <span>faster</span>
        </span>
      </label>

      {(w.alertDisplay ?? 'symbol') === 'band' &&
        (w.alertBandStyle ?? 'sweep') === 'sweep' && (
        <label className="block">
          <span className="flex items-center justify-between text-xs text-neutral-300">
            <span>Dash grow</span>
            <span className="text-neutral-500 tabular-nums">
              ×{w.alertBandGrow ?? 2}
            </span>
          </span>
          <input
            type="range"
            min={1}
            max={4}
            step={0.5}
            value={w.alertBandGrow ?? 2}
            disabled={w.animated === false}
            onChange={(e) => update({ alertBandGrow: Number(e.target.value) })}
            title="How much each dash swells in height as the flash passes"
            className="w-full accent-[#FF9900] disabled:opacity-40"
          />
          <span className="flex items-center justify-between text-[11px] text-neutral-500">
            <span>subtle</span>
            <span>bold</span>
          </span>
        </label>
      )}
    </div>
  );
};

/**
 * D-pad section (borrowed from LCARdS — see src/utils/dpad.ts). Nine
 * fixed segments, one row each: label, active/inactive colours, demo
 * state, tap-action name, and a per-segment data binding (the same
 * Link2 expand pattern as the status-list rows). The Studio has no
 * runtime actions — the tap action is stored for the YAML export and
 * never executed here.
 */
export const DpadSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const [bindingRow, setBindingRow] = useState<string | null>(null);
  const segments = resolveDpadSegments(w.dpadSegments);
  const patchSegment = (
    id: DpadSegmentId,
    patch: Partial<DpadSegment>,
    recordHistory = true,
  ) => {
    const next = segments.map((s) => (s.id === id ? { ...s, ...patch } : s));
    update({ dpadSegments: next }, recordHistory);
  };
  const selectCls =
    'bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        D-Pad Segments
      </span>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        Nine fixed segments. A segment lights up from its binding
        (&ldquo;on&rdquo; / non-zero = active) or its demo Active flag
        when unbound. Tap actions are stored for the YAML export — the
        Studio never runs them.
      </p>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show segment labels</span>
        <input
          type="checkbox"
          checked={w.dpadShowLabels !== false}
          onChange={(e) => update({ dpadShowLabels: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <div className="space-y-2">
        {DPAD_SEGMENT_IDS.map((id) => {
          const seg = segments.find((s) => s.id === id)!;
          return (
            <div key={id} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-[74px] shrink-0 text-[11px] text-neutral-400 truncate">
                  {DPAD_SEGMENT_NAMES[id]}
                </span>
                <input
                  type="text"
                  value={seg.label}
                  onChange={(e) =>
                    patchSegment(id, { label: e.target.value }, false)
                  }
                  title="Segment label (drawn inside the segment)"
                  className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  title={seg.binding ? 'Edit data binding' : 'Bind to live data'}
                  onClick={() =>
                    setBindingRow(bindingRow === id ? null : id)
                  }
                  className={`p-1 shrink-0 ${
                    seg.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 pl-[82px]">
                <label className="flex items-center gap-1 text-[11px] text-neutral-500">
                  Active
                  <select
                    value={seg.color ?? ''}
                    onChange={(e) =>
                      patchSegment(id, {
                        color: (e.target.value || undefined) as DpadSegment['color'],
                      })
                    }
                    title="Fill when the segment is active (blank = widget colour)"
                    className={selectCls}
                  >
                    <option value="">Widget</option>
                    {COLOR_TOKENS.map((tok) => (
                      <option key={tok} value={tok}>
                        {theme.colorLabels[tok]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1 text-[11px] text-neutral-500">
                  Inactive
                  <select
                    value={seg.inactiveColor ?? ''}
                    onChange={(e) =>
                      patchSegment(id, {
                        inactiveColor: (e.target.value || undefined) as DpadSegment['inactiveColor'],
                      })
                    }
                    title="Fill when the segment is inactive (blank = muted)"
                    className={selectCls}
                  >
                    <option value="">Muted</option>
                    {COLOR_TOKENS.map((tok) => (
                      <option key={tok} value={tok}>
                        {theme.colorLabels[tok]}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  className="flex items-center gap-1 text-[11px] text-neutral-400 cursor-pointer ml-auto"
                  title="Demo state when the segment has no binding"
                >
                  <input
                    type="checkbox"
                    checked={seg.active ?? false}
                    onChange={(e) => patchSegment(id, { active: e.target.checked })}
                    className="accent-[#FF9900]"
                  />
                  Active
                </label>
              </div>
              {bindingRow === id && (
                <div className="pl-[82px] space-y-1.5">
                  <BindingSection
                    binding={seg.binding}
                    onChange={(next) => patchSegment(id, { binding: next })}
                  />
                  <label className="block">
                    <span className="block text-[11px] text-neutral-400 mb-1">
                      Tap action (stored for export — not run here)
                    </span>
                    <input
                      type="text"
                      value={seg.action ?? ''}
                      onChange={(e) =>
                        patchSegment(id, { action: e.target.value || undefined }, false)
                      }
                      placeholder="media_player.volume_up"
                      className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs font-code"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Flow line section (mini-plan Phase 2). Endpoint pickers (any other
 * widget on the canvas) + connector faces, width, animation speed and
 * colours. The line follows its endpoints — the Grid Geometry above
 * only positions the dangling-endpoint warning chip. Colours default
 * from the source widget (its kind colours for a power node); "Auto"
 * clears the override. A dangling line warns here, never errors.
 */

export const StatusStripSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const items = w.stripItems ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <div className="space-y-2 pt-2 border-t border-[#222632]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-neutral-400">
          Strip Items (max {STATUS_STRIP_MAX_ITEMS})
        </span>
        <button
          type="button"
          disabled={items.length >= STATUS_STRIP_MAX_ITEMS}
          onClick={() => {
            update({
              stripItems: [
                ...items,
                {
                  id: `st-${Date.now()}`,
                  label: 'STATE',
                  value: 'NORMAL',
                  status: 'nominal' as const,
                  color: COLOR_TOKENS[items.length % COLOR_TOKENS.length],
                },
              ],
            });
          }}
          className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
        >
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>
      {items.map((item, idx) => (
        <div key={item.id} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Cycle item color"
            onClick={() => {
              const nextTok =
                COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
              const next = items.map((it, i) => (i === idx ? { ...it, color: nextTok } : it));
              update({ stripItems: next });
            }}
            className="w-4 h-6 rounded-[3px] shrink-0"
            style={{ backgroundColor: resolveColor(theme, item.color) }}
          />
          <input
            type="text"
            value={item.label}
            aria-label="Strip item label"
            onChange={(e) => {
              const next = items.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it));
              update({ stripItems: next }, false);
            }}
            className="w-16 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs"
          />
          <input
            type="text"
            value={item.value}
            aria-label="Strip item value"
            onChange={(e) => {
              const next = items.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it));
              update({ stripItems: next }, false);
            }}
            className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
          />
          <select
            value={item.status}
            aria-label="Strip item status"
            onChange={(e) => {
              const next = items.map((it, i) =>
                i === idx
                  ? { ...it, status: e.target.value as 'nominal' | 'caution' | 'alert' }
                  : it,
              );
              update({ stripItems: next });
            }}
            className="bg-[#0A0C10] border border-[#252A36] rounded px-1 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
          >
            <option value="nominal">nominal</option>
            <option value="caution">caution</option>
            <option value="alert">alert</option>
          </select>
          <button
            type="button"
            title={item.binding ? 'Edit data binding' : 'Bind to live data'}
            onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
            className={`p-1 shrink-0 ${
              item.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            <Link2 className="w-3 h-3" />
          </button>
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => update({ stripItems: items.filter((_, i) => i !== idx) })}
              className="p-1 text-neutral-500 hover:text-red-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          </div>
          {expandedId === item.id && (
            <BindingSection
              binding={item.binding}
              onChange={(next) => {
                const nextItems = items.map((it, i) =>
                  i === idx ? { ...it, binding: next } : it,
                );
                update({ stripItems: nextItems });
              }}
            />
          )}
        </div>
      ))}
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show clock</span>
        <input
          type="checkbox"
          checked={Boolean(w.showClock)}
          onChange={(e) => update({ showClock: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        The strip shows the worst active alarm only — it never becomes an
        alarm list.
      </p>
    </div>
  );
};

/**
 * Line / Area Chart section (Phase 7, §3.5). Time range + area/min-max
 * toggles, and the series list (label, colour chip, per-series live
 * binding). Demo histories are the catalog defaults — a series with no
 * stored values plots the generated demo curve, so there is no
 * per-point editor; the binding is what makes a series live.
 */
export const LineChartSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const series = w.chartSeries ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <div className="space-y-2 pt-2 border-t border-[#222632]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-neutral-400">
          Chart Series (max {LINE_CHART_MAX_SERIES})
        </span>
        <button
          type="button"
          disabled={series.length >= LINE_CHART_MAX_SERIES}
          onClick={() => {
            update({
              chartSeries: [
                ...series,
                {
                  id: `lc-${Date.now()}`,
                  label: `S${series.length + 1}`,
                  color: COLOR_TOKENS[series.length % COLOR_TOKENS.length],
                },
              ],
            });
          }}
          className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
        >
          <Plus className="w-3 h-3" /> Add Series
        </button>
      </div>
      {series.map((s, idx) => (
        <div key={s.id} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="Cycle series color"
              onClick={() => {
                const nextTok =
                  COLOR_TOKENS[(COLOR_TOKENS.indexOf(s.color) + 1) % COLOR_TOKENS.length];
                const next = series.map((it, i) => (i === idx ? { ...it, color: nextTok } : it));
                update({ chartSeries: next });
              }}
              className="w-4 h-6 rounded-[3px] shrink-0"
              style={{ backgroundColor: resolveColor(theme, s.color) }}
            />
            <input
              type="text"
              value={s.label}
              aria-label="Series label"
              onChange={(e) => {
                const next = series.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it));
                update({ chartSeries: next }, false);
              }}
              className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs"
            />
            <button
              type="button"
              title={s.binding ? 'Edit data binding' : 'Bind to live data'}
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
              className={`p-1 shrink-0 ${
                s.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
              }`}
            >
              <Link2 className="w-3 h-3" />
            </button>
            {series.length > 1 && (
              <button
                type="button"
                onClick={() => update({ chartSeries: series.filter((_, i) => i !== idx) })}
                className="p-1 text-neutral-500 hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
          {expandedId === s.id && (
            <BindingSection
              binding={s.binding}
              onChange={(next) => {
                const nextSeries = series.map((it, i) =>
                  i === idx ? { ...it, binding: next } : it,
                );
                update({ chartSeries: nextSeries });
              }}
            />
          )}
        </div>
      ))}
      <div>
        <label className="block text-[11px] text-neutral-500 mb-1">Time range</label>
        <select
          value={w.chartTimeRange ?? '24h'}
          onChange={(e) => update({ chartTimeRange: e.target.value as LineChartTimeRange })}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          {(Object.keys(LINE_CHART_TIME_RANGES) as LineChartTimeRange[]).map((r) => (
            <option key={r} value={r}>
              {LINE_CHART_TIME_RANGES[r].label} — last{' '}
              {r === '1h' ? 'hour' : r === '6h' ? '6 hours' : r === '24h' ? '24 hours' : '7 days'}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Fill area under the line</span>
        <input
          type="checkbox"
          checked={w.chartShowArea !== false}
          onChange={(e) => update({ chartShowArea: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show min / max labels</span>
        <input
          type="checkbox"
          checked={w.chartShowMinMax !== false}
          onChange={(e) => update({ chartShowMinMax: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Unbound series plot their demo history. A bound series appends its
        live value as the newest point in Live Preview — stale data shows
        — and dims the line instead of freezing it.
      </p>
    </div>
  );
};

