import React from 'react';
import {
  ChevronsDown,
  ChevronsUp,
  Copy,
  Eye,
  EyeOff,
  Lock,
  Trash2,
  Unlock,
  Volume2,
} from 'lucide-react';
import type {
  CanvasConfig,
  LcarsThemePalette,
  LcarsWidget,
  SoundPreset,
} from '../../types/lcars';
import { playLcarsTone } from '../../utils/sound';
import {
  describeSubGridOffset,
  isOffMainGrid,
  type AlignMode,
  type DistributeAxis,
} from '../../utils/grid';
import { PanelPinButton } from './PanelPinButton';
import { EMBLEM_VARIANTS } from '../../utils/emblemArt';
import { EmblemView } from '../lcars/emblems';
import {
  ColorPickerRow,
  SOUND_PRESETS,
} from './inspector/shared';
import {
  BindingSection,
  TypographySection,
} from './inspector/TypographyAndTheme';
import {
  FlowLineSection,
  GroupSection,
  PowerFlowSection,
  PowerNodeSection,
} from './inspector/PowerSections';
import {
  AlertSymbolSection,
  DpadSection,
  ElbowSection,
  LineChartSection,
  StatusStripSection,
} from './inspector/WidgetSections';
import {
  CanvasSettingsPanel,
  MultiSelectionPanel,
} from './inspector/CanvasAndMultiPanels';
import { ListAndFormSections } from './inspector/ListAndFormSections';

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
  if (!selectedWidget) {
    return (
      <CanvasSettingsPanel
        config={config}
        theme={theme}
        widgetCount={widgetCount}
        onUpdateConfig={onUpdateConfig}
        pinned={pinned}
        onTogglePin={onTogglePin}
      />
    );
  }

  // Multi-selection panel (§4.3): align / distribute / lock / hide /
  // delete for the whole selection. The last-selected widget is the one
  // the single-widget Inspector below would show.
  if (selectedWidgets.length > 1) {
    return (
      <MultiSelectionPanel
        selectedWidgets={selectedWidgets}
        widgets={widgets}
        onAlignWidgets={onAlignWidgets}
        onDistributeWidgets={onDistributeWidgets}
        onGroupWidgets={onGroupWidgets}
        onUpdateWidgets={onUpdateWidgets}
        onDeleteWidgets={onDeleteWidgets}
        pinned={pinned}
        onTogglePin={onTogglePin}
      />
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

        <ListAndFormSections w={w} theme={theme} update={update} />
      </div>
    </aside>
  );
};
