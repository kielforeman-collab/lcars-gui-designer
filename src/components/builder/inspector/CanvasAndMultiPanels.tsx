import React from 'react';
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
  Eye,
  EyeOff,
  Group,
  Lock,
  Trash2,
  Unlock,
} from 'lucide-react';
import { LCARS_THEME_LIST } from '../../../data/themes';
import type {
  CanvasConfig,
  LcarsColorToken,
  LcarsThemeId,
  LcarsThemePalette,
  LcarsWidget,
  TypeScale,
} from '../../../types/lcars';
import { canGroupSelection } from '../../../utils/groups';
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
} from '../../../utils/typography';
import type { AlignMode, DistributeAxis } from '../../../utils/grid';
import { PanelPinButton } from '../PanelPinButton';
import { CustomThemeEditor } from './TypographyAndTheme';

interface CanvasSettingsPanelProps {
  config: CanvasConfig;
  theme: LcarsThemePalette;
  widgetCount: number;
  onUpdateConfig: (patch: Partial<CanvasConfig>) => void;
  pinned?: boolean;
  onTogglePin?: () => void;
}

export const CanvasSettingsPanel: React.FC<CanvasSettingsPanelProps> = ({
  config,
  theme,
  widgetCount,
  onUpdateConfig,
  pinned = true,
  onTogglePin,
}) => {
  const typeScale = getTypeScale(config);
  const typeSteps = getTypeSteps(typeScale);
  const contrastIssues = getThemeContrastIssues(theme);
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
};

interface MultiSelectionPanelProps {
  selectedWidgets: LcarsWidget[];
  widgets: LcarsWidget[];
  onAlignWidgets: (mode: AlignMode) => void;
  onDistributeWidgets: (axis: DistributeAxis) => void;
  onGroupWidgets: (ids: string[]) => void;
  onUpdateWidgets: (ids: string[], patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onDeleteWidgets: (ids: string[]) => void;
  pinned?: boolean;
  onTogglePin?: () => void;
}

export const MultiSelectionPanel: React.FC<MultiSelectionPanelProps> = ({
  selectedWidgets,
  widgets,
  onAlignWidgets,
  onDistributeWidgets,
  onGroupWidgets,
  onUpdateWidgets,
  onDeleteWidgets,
  pinned = true,
  onTogglePin,
}) => {
  const ids = selectedWidgets.map((w) => w.id);
  const allLocked = selectedWidgets.every((w) => w.locked);
  const allHidden = selectedWidgets.every((w) => w.hidden);
  const check = canGroupSelection(widgets, ids);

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
};
