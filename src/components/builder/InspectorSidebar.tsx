import React, { useState } from "react";
import {
  AlertTriangle,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ChevronsDown,
  ChevronsUp,
  Copy,
  Eye,
  EyeOff,
  Group,
  Link2,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Volume2,
} from "lucide-react";
import {
  COLOR_TOKENS,
  LCARS_THEME_LIST,
  resolveColor,
} from "../../data/themes";
import type {
  CanvasConfig,
  LcarsColorToken,
  LcarsThemeId,
  LcarsThemePalette,
  LcarsWidget,
  SoundPreset,
  TypeScale,
} from "../../types/lcars";
import { canGroupSelection } from "../../utils/groups";
import { playLcarsTone } from "../../utils/sound";
import {
  CANVAS_PRESETS,
  CUSTOM_PRESET_ID,
  TYPE_STEP_NAMES,
  applyCanvasPreset,
  computeCanvasPixelSize,
  detectCanvasPreset,
  fitsViewport,
  getThemeContrastIssues,
  getTypeScale,
  getTypeSteps,
} from "../../utils/typography";
import {
  describeSubGridOffset,
  isOffMainGrid,
  type AlignMode,
  type DistributeAxis,
} from "../../utils/grid";
import { PanelPinButton } from "./PanelPinButton";
import { EMBLEM_VARIANTS } from "../../utils/emblemArt";
import { EmblemView } from "../lcars/emblems";
import {
  CAP_STYLES,
  ColorPickerRow,
  SCHEMATIC_PRESETS,
  SOUND_PRESETS,
} from "./inspector/shared";
import {
  BindingSection,
  CustomThemeEditor,
  TypographySection,
} from "./inspector/TypographyAndTheme";
import {
  FlowLineSection,
  GroupSection,
  PowerFlowSection,
  PowerNodeSection,
} from "./inspector/PowerSections";
import {
  AlertSymbolSection,
  DpadSection,
  ElbowSection,
  LineChartSection,
  StatusStripSection,
} from "./inspector/WidgetSections";

interface InspectorSidebarProps {
  config: CanvasConfig;
  theme: LcarsThemePalette;
  selectedWidget: LcarsWidget | null;
  /** Full selection, in selection order (last = Inspector's widget). */
  selectedWidgets: LcarsWidget[];
  /** All widgets on the canvas — endpoint pickers need the full list. */
  widgets: LcarsWidget[];
  widgetCount: number;
  onUpdateConfig: (patch: Partial<CanvasConfig>) => void;
  onUpdateWidget: (id: string, patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onUpdateWidgets: (ids: string[], patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onDuplicateWidget: (id: string) => void;
  onDeleteWidgets: (ids: string[]) => void;
  onAlignWidgets: (mode: AlignMode) => void;
  onDistributeWidgets: (axis: DistributeAxis) => void;
  onReorderWidget: (id: string, direction: 'forward' | 'backward' | 'front' | 'back') => void;
  /** Group the given selection (mini-plan Phase 3). */
  onGroupWidgets: (ids: string[]) => void;
  /** Remove a group frame; its children stay where they are. */
  onUngroupWidget: (id: string) => void;
  /** Docked open when true; auto-hides into the right edge when false. */
  pinned?: boolean;
  onTogglePin?: () => void;
}


export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  config,
  theme,
  selectedWidget,
  selectedWidgets,
  widgets,
  widgetCount,
  onUpdateConfig,
  onUpdateWidget,
  onUpdateWidgets,
  onDuplicateWidget,
  onDeleteWidgets,
  onAlignWidgets,
  onDistributeWidgets,
  onReorderWidget,
  onGroupWidgets,
  onUngroupWidget,
  pinned = true,
  onTogglePin,
}) => {
  const typeScale = getTypeScale(config);
  const typeSteps = getTypeSteps(typeScale);
  const contrastIssues = getThemeContrastIssues(theme);
  // Which status-list row has its data-binding editor expanded (§5.1).
  const [statusBindingRow, setStatusBindingRow] = useState<string | null>(null);

  if (!selectedWidget) {
    const presetId = detectCanvasPreset(config);
    const pixelSize = computeCanvasPixelSize(config);
    const fit = fitsViewport(config);
    return (
      <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
        <div className="p-3.5 border-b border-[#222632] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-neutral-200 tracking-wide">Canvas Settings</h2>
            <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
              {config.columns} columns · {widgetCount} widgets
            </p>
          </div>
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Layout Title
            </label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => onUpdateConfig({ title: e.target.value })}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            />
          </div>

          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Canvas Preset
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {CANVAS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdateConfig(applyCanvasPreset(preset))}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    presetId === preset.id
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ targetWidth: undefined, targetHeight: undefined })
                }
                className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                  presetId === CUSTOM_PRESET_ID
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Custom
              </button>
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5 tabular-nums">
              Canvas:{' '}
              {pixelSize.width != null ? `${pixelSize.width} × ` : 'fluid × '}
              {pixelSize.height} px
            </p>
            <p
              className={`text-[11px] mt-0.5 ${
                fit.fits ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {fit.fits
                ? 'Fits 1024×600'
                : `Exceeds 1024×600${fit.overflowX > 0 ? ` by ${fit.overflowX}px wide` : ''}${
                    fit.overflowY > 0 ? ` by ${fit.overflowY}px tall` : ''
                  }`}
            </p>
          </div>

          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Type Scale
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { ratio: 1.25 as const, label: '1.25 · Major third' },
                  { ratio: 1.2 as const, label: '1.2 · Minor third (dense)' },
                ] as { ratio: TypeScale['ratio']; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.ratio}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ typeScale: { base: typeScale.base, ratio: opt.ratio } })
                  }
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    typeScale.ratio === opt.ratio
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5 tabular-nums leading-relaxed">
              {TYPE_STEP_NAMES.map((step) => `${step} ${typeSteps[step]}`).join(' · ')} px
            </p>
          </div>

          {contrastIssues.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2">
              <p className="text-[11px] text-amber-300 leading-relaxed">
                <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                {contrastIssues.length} theme colour
                {contrastIssues.length === 1 ? '' : 's'} fail WCAG AA contrast for
                text-on-block (see Export → Readability report).
              </p>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-2">
              LCARS Color Theme
            </label>
            <div className="space-y-1.5">
              {LCARS_THEME_LIST.map((t) => {
                const isSelected = t.id === config.themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateConfig({ themeId: t.id as LcarsThemeId })}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#191D28] border-[#FF9900]'
                        : 'bg-[#141720] border-[#232836] hover:border-[#373E52]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium text-neutral-100">{t.name}</div>
                      <div className="text-[10px] text-neutral-500">{t.era}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {(['primary', 'secondary', 'info', 'accent'] as LcarsColorToken[]).map((tok) => (
                        <span
                          key={tok}
                          className="w-3 h-3 rounded-[2px]"
                          style={{ backgroundColor: t.colors[tok] }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom theme (§4.5): duplicate a built-in, edit its 8 tokens,
              import/export as JSON. Lives on the layout document. */}
          <CustomThemeEditor config={config} theme={theme} onUpdateConfig={onUpdateConfig} />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Grid Columns
              </label>
              <select
                value={config.columns}
                onChange={(e) => onUpdateConfig({ columns: Number(e.target.value) })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                <option value={8}>8 Columns</option>
                <option value={12}>12 Columns</option>
                <option value={16}>16 Columns</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Minimum Rows
              </label>
              <input
                type="number"
                min={6}
                max={20}
                value={config.rows}
                onChange={(e) =>
                  onUpdateConfig({ rows: Math.max(6, Math.min(20, Number(e.target.value) || 10)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Row Height (px)
              </label>
              <input
                type="number"
                min={32}
                max={96}
                step={2}
                value={config.rowHeight}
                onChange={(e) =>
                  onUpdateConfig({
                    rowHeight: Math.max(32, Math.min(96, Number(e.target.value) || 50)),
                  })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Gutter Gap (px)
              </label>
              <input
                type="number"
                min={2}
                max={18}
                value={config.gap}
                onChange={(e) =>
                  onUpdateConfig({ gap: Math.max(2, Math.min(18, Number(e.target.value) || 6)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#222632]">
            <h3 className="text-[11px] font-medium text-neutral-400 mb-2">Shortcuts</h3>
            <dl className="space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Nudge widget</dt>
                <dd className="font-code text-neutral-300">Arrow keys</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Duplicate</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + D</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Copy / Paste</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + C / V</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Select all</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + A</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Toggle in selection</dt>
                <dd className="font-code text-neutral-300">Shift + click</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Marquee-select</dt>
                <dd className="font-code text-neutral-300">Drag empty canvas</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Undo / Redo</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + Z</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delete selected</dt>
                <dd className="font-code text-neutral-300">Delete / Backspace</dd>
              </div>
            </dl>
          </div>
        </div>
      </aside>
    );
  }

  // Multi-selection panel (§4.3): align / distribute / lock / hide /
  // delete for the whole selection. The last-selected widget is the one
  // the single-widget Inspector below would show.
  if (selectedWidgets.length > 1) {
    const ids = selectedWidgets.map((w) => w.id);
    const allLocked = selectedWidgets.every((w) => w.locked);
    const allHidden = selectedWidgets.every((w) => w.hidden);
    return (
      <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
        <div className="p-3.5 border-b border-[#222632] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-neutral-100">Multiple Selection</h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              {selectedWidgets.length} widgets selected
            </p>
          </div>
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Align
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { mode: 'left' as AlignMode, label: 'Left', Icon: AlignStartVertical },
                  { mode: 'center-x' as AlignMode, label: 'Centre', Icon: AlignCenterVertical },
                  { mode: 'right' as AlignMode, label: 'Right', Icon: AlignEndVertical },
                  { mode: 'top' as AlignMode, label: 'Top', Icon: AlignStartHorizontal },
                  { mode: 'middle' as AlignMode, label: 'Middle', Icon: AlignCenterHorizontal },
                  { mode: 'bottom' as AlignMode, label: 'Bottom', Icon: AlignEndHorizontal },
                ] as const
              ).map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onAlignWidgets(mode)}
                  title={`Align ${label.toLowerCase()}`}
                  className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] inline-flex items-center justify-center gap-1 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Distribute (equal spacing)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onDistributeWidgets('horizontal')}
                disabled={selectedWidgets.length < 3}
                title="Space evenly left to right"
                className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
              >
                <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                Horizontal
              </button>
              <button
                type="button"
                onClick={() => onDistributeWidgets('vertical')}
                disabled={selectedWidgets.length < 3}
                title="Space evenly top to bottom"
                className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
              >
                <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
                Vertical
              </button>
            </div>
            {selectedWidgets.length < 3 && (
              <p className="text-[11px] text-neutral-500 mt-1.5">
                Distribute needs at least 3 selected widgets.
              </p>
            )}
          </div>
          <div className="pt-2 border-t border-[#222632] space-y-2">
            {/* Group (mini-plan Phase 3): the selection becomes one
                group that moves together. Disabled with the reason
                when the selection can't group (a group, or a widget
                already in one) — no error path to hit. */}
            {(() => {
              const check = canGroupSelection(widgets, ids);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => onGroupWidgets(ids)}
                    disabled={!check.ok}
                    title={check.ok ? 'Group the selection (Ctrl+G)' : check.reason}
                    className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Group className="w-3.5 h-3.5" />
                    Group {selectedWidgets.length} widgets
                  </button>
                  {!check.ok && (
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                      {check.reason}
                    </p>
                  )}
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => onUpdateWidgets(ids, { locked: !allLocked })}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {allLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {allLocked ? 'Unlock all' : 'Lock all'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateWidgets(ids, { hidden: !allHidden })}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {allHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {allHidden ? 'Show all' : 'Hide all'}
            </button>
            <button
              type="button"
              onClick={() => onDeleteWidgets(ids)}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-red-400 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete {selectedWidgets.length} widgets
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Click one widget to inspect it alone. Shift-click toggles widgets
            in the selection; drag on empty canvas to marquee-select.
          </p>
        </div>
      </aside>
    );
  }

  const w = selectedWidget;
  const update = (patch: Partial<LcarsWidget>, recordHistory = true) =>
    onUpdateWidget(w.id, patch, recordHistory);

  const supportsSound =
    w.type === 'button' ||
    w.type === 'flatside-button' ||
    w.type === 'button-group' ||
    w.type === 'toggle' ||
    w.type === 'keypad' ||
    w.type === 'accordion';

  const supportsSecondaryColor =
    w.type === 'elbow' ||
    w.type === 'bar' ||
    w.type === 'text-bar' ||
    w.type === 'bar-panel' ||
    w.type === 'button' ||
    w.type === 'flatside-button' ||
    w.type === 'keypad' ||
    w.type === 'accordion' ||
    w.type === 'slider' ||
    w.type === 'toggle' ||
    w.type === 'readout' ||
    w.type === 'gauge' ||
    w.type === 'hero-readout' ||
    w.type === 'cascade' ||
    w.type === 'schematic' ||
    w.type === 'image-frame' ||
    w.type === 'emblem' ||
    w.type === 'clock' ||
    w.type === 'heading' ||
    w.type === 'blockquote';

  return (
    <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-[#222632] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-neutral-100 truncate">Inspector</h2>
          <p className="text-[11px] text-neutral-500 truncate capitalize">
            {w.type.replace(/-/g, ' ')} · C{w.col}:R{w.row}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
          <button
            type="button"
            title="Duplicate widget"
            onClick={() => onDuplicateWidget(w.id)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-[#1E222E] transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Delete widget"
            onClick={() => onDeleteWidgets([w.id])}
            className="p-1.5 rounded-md text-neutral-400 hover:text-red-400 hover:bg-[#1E222E] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Position & Span */}
        <div>
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Grid Geometry
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { key: 'col', label: 'Col', val: w.col, min: 1, max: config.columns },
              { key: 'row', label: 'Row', val: w.row, min: 1, max: 20 },
              { key: 'colSpan', label: 'W', val: w.colSpan, min: 1, max: config.columns },
              { key: 'rowSpan', label: 'H', val: w.rowSpan, min: 1, max: 14 },
            ].map((field) => (
              <label key={field.key} className="block">
                <span className="block text-[10px] text-neutral-500 mb-0.5">{field.label}</span>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={field.val}
                  onChange={(e) => {
                    const num = Math.max(
                      field.min,
                      Math.min(field.max, Number(e.target.value) || field.min)
                    );
                    update({ [field.key]: num });
                  }}
                  className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
                />
              </label>
            ))}
          </div>

          {/* Sub-grid note — informational, not an error: a widget sits
              off the main grid when it was placed or sized in eighth
              steps, e.g. to sit flush along an elbow sweep. One tap
              snaps it back to whole cells. */}
          {isOffMainGrid(w) && (
            <div
              className="mt-2 rounded-md border px-2.5 py-2"
              style={{
                borderColor: theme.colors.ice,
                backgroundColor: 'rgba(153, 204, 255, 0.06)',
              }}
            >
              <p className="text-[11px] leading-relaxed" style={{ color: theme.colors.ice }}>
                Sub-grid: {describeSubGridOffset(w)} — off the main grid by
                design, so it can sit flush to an elbow sweep.
              </p>
              <button
                type="button"
                onClick={() =>
                  update({ colOff: 0, rowOff: 0, colSpanOff: 0, rowSpanOff: 0 })
                }
                className="mt-1.5 text-[11px] font-semibold underline underline-offset-2 hover:opacity-80"
                style={{ color: theme.colors.ice }}
              >
                Snap to main grid
              </button>
            </div>
          )}
        </div>

        {/* Common Labels */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">Label</label>
            <input
              type="text"
              value={w.label}
              onChange={(e) => update({ label: e.target.value }, false)}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            />
          </div>

          {(w.type === 'elbow' ||
            w.type === 'bar' ||
            w.type === 'button' ||
            w.type === 'flatside-button') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                LCARS Code
              </label>
              <input
                type="text"
                value={w.code ?? ''}
                onChange={(e) => update({ code: e.target.value }, false)}
                placeholder="47-01"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {(w.type === 'button' ||
            w.type === 'flatside-button' ||
            w.type === 'keypad' ||
            w.type === 'slider' ||
            w.type === 'toggle' ||
            w.type === 'readout' ||
            w.type === 'hero-readout' ||
            w.type === 'power-node' ||
            w.type === 'gauge') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Entity ID (YAML Export)
              </label>
              <input
                type="text"
                value={w.entityId ?? ''}
                onChange={(e) => update({ entityId: e.target.value }, false)}
                placeholder="sensor.warp_core"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {/* Data binding (§5.1, Phase 6) — value widgets only. A Home
              Assistant binding mirrors its entity id into `entityId` so
              the YAML exporter keeps working. */}
          {(w.type === 'readout' ||
            w.type === 'gauge' ||
            w.type === 'hero-readout' ||
            w.type === 'power-node' ||
            w.type === 'slider') && (
            <BindingSection
              binding={w.binding}
              onChange={(next) => {
                if (next?.source === 'home-assistant') {
                  update({ binding: next, entityId: next.path });
                } else {
                  update({ binding: next });
                }
              }}
            />
          )}

          {(w.type === 'readout' || w.type === 'hero-readout' || w.type === 'power-node' || w.type === 'schematic' || w.type === 'emblem') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Sublabel{w.type === 'hero-readout' ? ' (direction word)' : ''}
              </label>
              <input
                type="text"
                value={w.sublabel ?? ''}
                onChange={(e) => update({ sublabel: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {w.type === 'heading' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Subtitle Text
              </label>
              <input
                type="text"
                value={w.bodyText ?? ''}
                onChange={(e) => update({ bodyText: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {w.type === 'blockquote' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Callout Body Text
              </label>
              <textarea
                rows={3}
                value={w.bodyText ?? ''}
                onChange={(e) => update({ bodyText: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900] resize-none"
              />
            </div>
          )}

          {(w.type === 'image-frame' || w.type === 'emblem') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">Emblem</label>
              <div className="grid grid-cols-4 gap-1.5" role="radiogroup" aria-label="Emblem variant">
                {EMBLEM_VARIANTS.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={w.emblemVariant === v.id}
                    title={`${v.name} — ${v.attribution}`}
                    onClick={() => update({ emblemVariant: v.id })}
                    className={`flex flex-col items-center gap-1 rounded-md border p-1.5 ${w.emblemVariant === v.id ? 'border-[#FF9900] bg-[#232838]' : 'border-[#252A36] bg-[#0A0C10] hover:border-neutral-500'}`}>
                    <EmblemView variant={v.id} className="h-10 w-auto max-w-full object-contain" />
                    <span className="text-[9px] leading-tight text-neutral-300 text-center">{v.name}</span>
                  </button>
                ))}
              </div>
              <p className="text-[10px] text-neutral-500 mt-1">
                {EMBLEM_VARIANTS.find((v) => v.id === w.emblemVariant)?.attribution ?? 'Custom image URL'}
              </p>
              <div className="flex items-center justify-between mb-1 mt-2">
                <label className="text-[11px] font-medium text-neutral-400">Custom Image URL</label>
                <button type="button" onClick={() => update({ emblemVariant: 'seal' })}
                  className="text-[10px] text-[#FF9900] hover:underline">Starfleet Seal</button>
              </div>
              <input type="text" value={w.emblemVariant ? '' : (w.imageUrl ?? '')}
                onChange={(e) => update({ imageUrl: e.target.value, emblemVariant: undefined }, false)}
                placeholder="https://… (overrides emblem)"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]" />
            </div>
          )}
        </div>

        {/* Typography */}
        <TypographySection
          widget={w}
          config={config}
          theme={theme}
          update={update}
        />

        {/* Visibility & Order (§4.3) */}
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Visibility &amp; Order
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => update({ locked: !w.locked })}
              title={
                w.locked
                  ? 'Locked — unlock to move, resize or edit'
                  : 'Lock — cannot move, resize or edit until unlocked'
              }
              className={`px-2 py-1.5 text-xs rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 ${
                w.locked
                  ? 'bg-[#232838] border-[#FF9900] text-white'
                  : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {w.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {w.locked ? 'Locked' : 'Lock'}
            </button>
            <button
              type="button"
              onClick={() => update({ hidden: !w.hidden })}
              title={
                w.hidden
                  ? 'Hidden — excluded from preview and exports, kept in the document'
                  : 'Hide — excluded from preview and exports, kept in the document'
              }
              className={`px-2 py-1.5 text-xs rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 ${
                w.hidden
                  ? 'bg-[#232838] border-[#FF9900] text-white'
                  : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {w.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {w.hidden ? 'Hidden' : 'Hide'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'forward')}
              title="Bring one step forward (overlaps widgets above)"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <ChevronsUp className="w-3.5 h-3.5" />
              Forward
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'backward')}
              title="Send one step backward"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <ChevronsDown className="w-3.5 h-3.5" />
              Backward
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'front')}
              title="Bring to front"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 rotate-180" />
              To Front
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'back')}
              title="Send to back"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              To Back
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
            Z-order is the widget order in the document — front widgets paint
            over the ones behind them.
          </p>
        </div>

        {/* Advanced (§4.3) — escape hatches, not the normal way to lay out */}
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Advanced
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                Padding (px)
              </label>
              <input
                type="number"
                min={0}
                max={64}
                value={w.padding ?? 0}
                onChange={(e) =>
                  update({ padding: Math.max(0, Math.min(64, Number(e.target.value) || 0)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                Opacity ({Math.round((w.opacity ?? 1) * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={w.opacity ?? 1}
                onChange={(e) => update({ opacity: Number(e.target.value) })}
                aria-label="Widget opacity"
                className="w-full accent-[#FF9900]"
              />
            </div>
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
            Inner inset and transparency for decorative widgets. Use the grid
            for layout — these are escape hatches.
          </p>
        </div>

        {/* Theme Color Pickers */}
        <ColorPickerRow
          label="Primary Color"
          value={w.color}
          theme={theme}
          onChange={(token) => update({ color: token })}
        />

        {supportsSecondaryColor && (
          <ColorPickerRow
            label="Secondary / Active Color"
            value={w.secondaryColor ?? 'accent'}
            theme={theme}
            onChange={(token) => update({ secondaryColor: token })}
          />
        )}

        {/* LCARS Sound Preset */}
        {supportsSound && (
          <div className="pt-2 border-t border-[#222632]">
            <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              LCARS Audio Effect
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={w.sound ?? theme.defaultSound}
                onChange={(e) => {
                  const preset = e.target.value as SoundPreset;
                  update({ sound: preset });
                  playLcarsTone(preset, true);
                }}
                className="flex-1 bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                {SOUND_PRESETS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Preview LCARS sound"
                onClick={() => playLcarsTone(w.sound ?? theme.defaultSound, true)}
                className="p-1.5 rounded-md bg-[#161923] border border-[#252A36] text-neutral-300 hover:text-white hover:border-[#3A4256]"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Elbow-specific */}
        {w.type === 'elbow' && (
          <ElbowSection w={w} update={update} />
        )}

        {/* Power-flow diagram */}
        {w.type === 'power-flow' && (
          <PowerFlowSection w={w} update={update} />
        )}

        {/* Generic power node */}
        {w.type === 'power-node' && (
          <PowerNodeSection w={w} update={update} />
        )}

        {/* D-pad */}
        {w.type === 'dpad' && (
          <DpadSection w={w} theme={theme} update={update} />
        )}

        {/* Alert symbol */}
        {w.type === 'alert-symbol' && (
          <AlertSymbolSection w={w} update={update} />
        )}

        {/* Flow line */}
        {w.type === 'flow-line' && (
          <FlowLineSection w={w} widgets={widgets} theme={theme} update={update} />
        )}

        {/* Group wrapper */}
        {w.type === 'group' && (
          <GroupSection
            w={w}
            widgets={widgets}
            theme={theme}
            update={update}
            onUngroupWidget={onUngroupWidget}
          />
        )}

        {/* Status strip */}
        {w.type === 'status-strip' && (
          <StatusStripSection w={w} theme={theme} update={update} />
        )}

        {/* Line / Area Chart */}
        {w.type === 'line-chart' && (
          <LineChartSection w={w} theme={theme} update={update} />
        )}

        {/* Bar Panel Notch */}
        {w.type === 'bar-panel' && (
          <div className="pt-2 border-t border-[#222632]">
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Cutout Notch Position
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['top', 'bottom'] as const).map((pos) => (
                <button
                  key={pos}
                  type="button"
                  onClick={() => update({ notchPosition: pos })}
                  className={`px-2 py-1.5 text-xs capitalize rounded-md border transition-colors ${
                    (w.notchPosition ?? 'top') === pos
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {pos} Notch
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Cap Style */}
        {(w.type === 'bar' || w.type === 'cap' || w.type === 'button' || w.type === 'button-group') && (
          <div className="pt-2 border-t border-[#222632]">
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Endcap Shape
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {CAP_STYLES.map((cap) => (
                <button
                  key={cap.value}
                  type="button"
                  onClick={() => update({ capStyle: cap.value })}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    (w.capStyle ?? 'pill') === cap.value
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {cap.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Alignment */}
        {(w.type === 'bar' || w.type === 'text-bar' || w.type === 'heading') && (
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Title Alignment
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['left', 'center', 'right'] as const).map((al) => (
                <button
                  key={al}
                  type="button"
                  onClick={() => update({ align: al })}
                  className={`px-2 py-1 text-xs capitalize rounded-md border transition-colors ${
                    (w.align ?? 'right') === al
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400'
                  }`}
                >
                  {al}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Numeric Value / Range */}
        {(w.type === 'slider' || w.type === 'gauge' || w.type === 'readout' || w.type === 'hero-readout' || w.type === 'power-node') && (
          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#222632]">
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Value</span>
              <input
                type="number"
                value={w.value ?? 0}
                onChange={(e) => update({ value: Number(e.target.value) })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Unit</span>
              <input
                type="text"
                value={w.unit ?? ''}
                onChange={(e) => update({ unit: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
              />
            </label>
            {w.type !== 'readout' && w.type !== 'hero-readout' && (
              <label className="block">
                <span className="block text-[11px] text-neutral-400 mb-1">Max</span>
                <input
                  type="number"
                  value={w.max ?? 100}
                  onChange={(e) => update({ max: Number(e.target.value) || 100 })}
                  className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
                />
              </label>
            )}
          </div>
        )}

        {/* Toggle labels */}
        {w.type === 'toggle' && (
          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222632]">
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Active Text</span>
              <input
                type="text"
                value={w.onLabel ?? 'ONLINE'}
                onChange={(e) => update({ onLabel: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Standby Text</span>
              <input
                type="text"
                value={w.offLabel ?? 'STANDBY'}
                onChange={(e) => update({ offLabel: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
              />
            </label>
          </div>
        )}

        {/* Keypad Footer Command Keys */}
        {w.type === 'keypad' && (
          <div className="space-y-2 pt-2 border-t border-[#222632]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-400">Command Keys</span>
              {w.keypadBuffer && (
                <button
                  type="button"
                  onClick={() => update({ keypadBuffer: '' })}
                  className="text-[10px] text-[#FF9900] hover:underline"
                >
                  Clear Code
                </button>
              )}
            </div>
            <div className="grid grid-cols-3 gap-1.5">
              {[0, 1, 2].map((idx) => {
                const labels = w.keypadFooterLabels ?? ['CLEAR', 'ENTER', 'LOCK'];
                return (
                  <input
                    key={idx}
                    type="text"
                    value={labels[idx] ?? ''}
                    onChange={(e) => {
                      const next = [...labels];
                      next[idx] = e.target.value;
                      update({ keypadFooterLabels: next }, false);
                    }}
                    className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code uppercase"
                  />
                );
              })}
            </div>
          </div>
        )}

        {/* Schematic Preset */}
        {w.type === 'schematic' && (
          <div className="pt-2 border-t border-[#222632]">
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Blueprint Preset
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {SCHEMATIC_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => update({ schematicPreset: preset.value })}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    (w.schematicPreset ?? 'msd') === preset.value
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Cascade options */}
        {w.type === 'cascade' && (
          <div className="space-y-2.5 pt-2 border-t border-[#222632]">
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">
                Data Columns ({w.cascadeCols ?? 5})
              </span>
              <input
                type="range"
                min={3}
                max={10}
                value={w.cascadeCols ?? 5}
                onChange={(e) => update({ cascadeCols: Number(e.target.value) })}
                className="w-full accent-[#FF9900]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
              <span>Live Data Stream</span>
              <input
                type="checkbox"
                checked={Boolean(w.animated)}
                onChange={(e) => update({ animated: e.target.checked })}
                className="accent-[#FF9900]"
              />
            </label>
            <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
              <span>Voyager Bullet Style</span>
              <input
                type="checkbox"
                checked={Boolean(w.cascadeBullets)}
                onChange={(e) => update({ cascadeBullets: e.target.checked })}
                className="accent-[#FF9900]"
              />
            </label>
          </div>
        )}

        {/* Accordion Items */}
        {w.type === 'accordion' && (
          <div className="space-y-2 pt-2 border-t border-[#222632]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-400">Accordion Sections</span>
              <button
                type="button"
                onClick={() => {
                  const items = w.accordionItems ?? [];
                  update({
                    accordionItems: [
                      ...items,
                      {
                        id: `acc-${Date.now()}`,
                        title: `SECTION 0${items.length + 1}`,
                        content: 'Subspace telemetry details and system notes.',
                        open: false,
                      },
                    ],
                  });
                }}
                className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
            <div className="space-y-2">
              {(w.accordionItems ?? []).map((item, idx) => (
                <div
                  key={item.id}
                  className="p-2 rounded-md bg-[#0A0C10] border border-[#252A36] space-y-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={item.title}
                      onChange={(e) => {
                        const next = (w.accordionItems ?? []).map((it, i) =>
                          i === idx ? { ...it, title: e.target.value } : it
                        );
                        update({ accordionItems: next }, false);
                      }}
                      className="flex-1 min-w-0 bg-[#111318] border border-[#252A36] rounded px-2 py-1 text-xs"
                    />
                    <button
                      type="button"
                      title={item.open ? 'Default open' : 'Default closed'}
                      onClick={() => {
                        const next = (w.accordionItems ?? []).map((it, i) =>
                          i === idx ? { ...it, open: !it.open } : it
                        );
                        update({ accordionItems: next });
                      }}
                      className={`px-1.5 py-0.5 rounded text-[10px] border ${
                        item.open
                          ? 'border-[#FF9900] text-[#FF9900]'
                          : 'border-[#252A36] text-neutral-500'
                      }`}
                    >
                      {item.open ? 'Open' : 'Shut'}
                    </button>
                    {(w.accordionItems?.length ?? 0) > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          update({
                            accordionItems: (w.accordionItems ?? []).filter((_, i) => i !== idx),
                          })
                        }
                        className="p-1 text-neutral-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={2}
                    value={item.content}
                    onChange={(e) => {
                      const next = (w.accordionItems ?? []).map((it, i) =>
                        i === idx ? { ...it, content: e.target.value } : it
                      );
                      update({ accordionItems: next }, false);
                    }}
                    className="w-full bg-[#111318] border border-[#252A36] rounded px-2 py-1 text-[11px] text-neutral-300 resize-none"
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Bullet List Items */}
        {w.type === 'bullet-list' && (
          <div className="space-y-2 pt-2 border-t border-[#222632]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-400">List Items</span>
              <button
                type="button"
                onClick={() => {
                  const items = w.bulletItems ?? [];
                  update({
                    bulletItems: [
                      ...items,
                      {
                        id: `bl-${Date.now()}`,
                        text: `LOG ENTRY 0${items.length + 1}`,
                        color: COLOR_TOKENS[items.length % COLOR_TOKENS.length],
                      },
                    ],
                  });
                }}
                className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add Item
              </button>
            </div>
            <div className="space-y-1.5">
              {(w.bulletItems ?? []).map((item, idx) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Cycle bullet color"
                    onClick={() => {
                      const nextTok =
                        COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
                      const next = (w.bulletItems ?? []).map((it, i) =>
                        i === idx ? { ...it, color: nextTok } : it
                      );
                      update({ bulletItems: next });
                    }}
                    className="w-4 h-6 rounded-[3px] shrink-0"
                    style={{ backgroundColor: resolveColor(theme, item.color) }}
                  />
                  <input
                    type="text"
                    value={item.text}
                    onChange={(e) => {
                      const next = (w.bulletItems ?? []).map((it, i) =>
                        i === idx ? { ...it, text: e.target.value } : it
                      );
                      update({ bulletItems: next }, false);
                    }}
                    className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                  />
                  {(w.bulletItems?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          bulletItems: (w.bulletItems ?? []).filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Button Group Orientation & Items */}
        {w.type === 'button-group' && (
          <div className="space-y-3 pt-2 border-t border-[#222632]">
            <div>
              <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Stack Direction
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {(['vertical', 'horizontal'] as const).map((dir) => (
                  <button
                    key={dir}
                    type="button"
                    onClick={() => update({ orientation: dir })}
                    className={`px-2 py-1 text-xs capitalize rounded-md border transition-colors ${
                      (w.orientation ?? 'vertical') === dir
                        ? 'bg-[#232838] border-[#FF9900] text-white'
                        : 'bg-[#0A0C10] border-[#252A36] text-neutral-400'
                    }`}
                  >
                    {dir}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px] font-medium text-neutral-400">Buttons</span>
                <button
                  type="button"
                  onClick={() => {
                    const items = w.items ?? [];
                    const nextColor = COLOR_TOKENS[items.length % COLOR_TOKENS.length];
                    update({
                      items: [
                        ...items,
                        {
                          id: `btn-${Date.now()}`,
                          label: `PANEL ${items.length + 1}`,
                          code: `0${items.length + 1}-47`,
                          color: nextColor,
                        },
                      ],
                    });
                  }}
                  className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
                >
                  <Plus className="w-3 h-3" /> Add
                </button>
              </div>
              <div className="space-y-1.5">
                {(w.items ?? []).map((item, idx) => (
                  <div key={item.id} className="flex items-center gap-1.5">
                    <button
                      type="button"
                      title="Cycle color"
                      onClick={() => {
                        const nextTok =
                          COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
                        const nextItems = (w.items ?? []).map((it, i) =>
                          i === idx ? { ...it, color: nextTok } : it
                        );
                        update({ items: nextItems });
                      }}
                      className="w-4 h-6 rounded-[3px] shrink-0"
                      style={{ backgroundColor: resolveColor(theme, item.color) }}
                    />
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const nextItems = (w.items ?? []).map((it, i) =>
                          i === idx ? { ...it, label: e.target.value } : it
                        );
                        update({ items: nextItems }, false);
                      }}
                      className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                    />
                    {(w.items?.length ?? 0) > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          update({ items: (w.items ?? []).filter((_, i) => i !== idx) })
                        }
                        className="p-1 text-neutral-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Bar Graph Channels */}
        {w.type === 'bar-graph' && (
          <div className="space-y-2 pt-2 border-t border-[#222632]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-400">Channels</span>
              <button
                type="button"
                onClick={() => {
                  const bars = w.bars ?? [];
                  update({
                    bars: [
                      ...bars,
                      {
                        label: `C${bars.length + 1}`,
                        value: 60,
                        color: COLOR_TOKENS[bars.length % COLOR_TOKENS.length],
                      },
                    ],
                  });
                }}
                className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add Bar
              </button>
            </div>
            <div className="space-y-1.5">
              {(w.bars ?? []).map((bar, idx) => (
                <div key={idx} className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={bar.label}
                    onChange={(e) => {
                      const next = (w.bars ?? []).map((b, i) =>
                        i === idx ? { ...b, label: e.target.value } : b
                      );
                      update({ bars: next }, false);
                    }}
                    className="w-14 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
                  />
                  <input
                    type="range"
                    min={5}
                    max={100}
                    value={bar.value}
                    onChange={(e) => {
                      const next = (w.bars ?? []).map((b, i) =>
                        i === idx ? { ...b, value: Number(e.target.value) } : b
                      );
                      update({ bars: next }, false);
                    }}
                    className="flex-1 accent-[#FF9900]"
                  />
                  <span className="font-code text-[10px] text-neutral-400 w-7 text-right tabular-nums">
                    {bar.value}
                  </span>
                  {(w.bars?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() => update({ bars: (w.bars ?? []).filter((_, i) => i !== idx) })}
                      className="p-1 text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Status List Items */}
        {w.type === 'status-list' && (
          <div className="space-y-2 pt-2 border-t border-[#222632]">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-medium text-neutral-400">Status Rows</span>
              <button
                type="button"
                onClick={() => {
                  const list = w.statusItems ?? [];
                  update({
                    statusItems: [
                      ...list,
                      {
                        id: `st-${Date.now()}`,
                        label: `SUBSYSTEM ${list.length + 1}`,
                        value: 'NOMINAL',
                        status: 'nominal',
                        color: COLOR_TOKENS[list.length % COLOR_TOKENS.length],
                      },
                    ],
                  });
                }}
                className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add Row
              </button>
            </div>
            <div className="space-y-1.5">
              {(w.statusItems ?? []).map((item, idx) => (
                <div key={item.id} className="space-y-1.5">
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const next = (w.statusItems ?? []).map((s, i) =>
                          i === idx ? { ...s, label: e.target.value } : s
                        );
                        update({ statusItems: next }, false);
                      }}
                      className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                    />
                    <input
                      type="text"
                      value={item.value}
                      onChange={(e) => {
                        const next = (w.statusItems ?? []).map((s, i) =>
                          i === idx ? { ...s, value: e.target.value } : s
                        );
                        update({ statusItems: next }, false);
                      }}
                      className="w-20 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
                    />
                    <button
                      type="button"
                      title={item.binding ? 'Edit data binding' : 'Bind to live data'}
                      onClick={() =>
                        setStatusBindingRow(statusBindingRow === item.id ? null : item.id)
                      }
                      className={`p-1 shrink-0 ${
                        item.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
                      }`}
                    >
                      <Link2 className="w-3 h-3" />
                    </button>
                    {(w.statusItems?.length ?? 0) > 1 && (
                      <button
                        type="button"
                        onClick={() =>
                          update({ statusItems: (w.statusItems ?? []).filter((_, i) => i !== idx) })
                        }
                        className="p-1 text-neutral-500 hover:text-red-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  {statusBindingRow === item.id && (
                    <BindingSection
                      binding={item.binding}
                      onChange={(next) => {
                        const nextItems = (w.statusItems ?? []).map((s, i) =>
                          i === idx ? { ...s, binding: next } : s,
                        );
                        update({ statusItems: nextItems });
                      }}
                    />
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </aside>
  );
};
