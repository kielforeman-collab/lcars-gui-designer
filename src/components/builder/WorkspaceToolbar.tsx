import React from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  Database,
  Grid3X3,
  Link2,
  Magnet,
  Redo2,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { LCARS_THEME_LIST } from '../../data/themes';
import type { CanvasConfig, LayoutDocument, LcarsThemeId } from '../../types/lcars';
import type { LiveData } from '../../utils/bindings';
import type { DataSourceMode, DataSourceSettings } from '../../utils/dataSources';
import type { AlignMode, DistributeAxis } from '../../utils/grid';
import type { LcarsTone } from '../../utils/sound';

interface WorkspaceToolbarProps {
  doc: LayoutDocument;
  selectedCount: number;
  isPreview: boolean;
  snapOn: boolean;
  showGrid: boolean;
  zoom: number;
  soundEnabled: boolean;
  canUndo: boolean;
  canRedo: boolean;
  linkedFile: { name: string } | null;
  linkedFileDirty: boolean;
  dataSources: DataSourceSettings;
  liveData: LiveData;
  onSaveLinkedFile: () => void;
  onAlignWidgets: (mode: AlignMode) => void;
  onDistributeWidgets: (axis: DistributeAxis) => void;
  onUpdateConfig: (patch: Partial<CanvasConfig>) => void;
  onTriggerTone: (tone: LcarsTone) => void;
  onUndo: () => void;
  onRedo: () => void;
  onToggleGrid: () => void;
  onChangeZoom: (zoom: number) => void;
  onToggleSound: () => void;
  onOpenDataSources: () => void;
  onChangeDataSourceMode: (mode: DataSourceMode) => void;
  onClearCanvas: () => void;
}

export const WorkspaceToolbar: React.FC<WorkspaceToolbarProps> = ({
  doc,
  selectedCount,
  isPreview,
  snapOn,
  showGrid,
  zoom,
  soundEnabled,
  canUndo,
  canRedo,
  linkedFile,
  linkedFileDirty,
  dataSources,
  liveData,
  onSaveLinkedFile,
  onAlignWidgets,
  onDistributeWidgets,
  onUpdateConfig,
  onTriggerTone,
  onUndo,
  onRedo,
  onToggleGrid,
  onChangeZoom,
  onToggleSound,
  onOpenDataSources,
  onChangeDataSourceMode,
  onClearCanvas,
}) => (
  <div className="h-11 shrink-0 px-4 bg-[#111318] border-b border-[#222632] flex items-center justify-between gap-4 overflow-x-auto">
    <div className="flex items-center gap-2 shrink-0">
      <span className="text-xs font-medium text-neutral-200 truncate max-w-[200px]">
        {doc.config.title}
      </span>
      <span className="text-neutral-600" aria-hidden="true">
        ·
      </span>
      <span className="text-xs text-neutral-400 tabular-nums whitespace-nowrap">
        {doc.widgets.length} widgets
      </span>
      {linkedFile && (
        <>
          <span className="text-neutral-600" aria-hidden="true">
            ·
          </span>
          <span
            className="text-xs text-neutral-400 truncate max-w-[180px] whitespace-nowrap inline-flex items-center gap-1"
            title={`Linked file: ${linkedFile.name}${linkedFileDirty ? ' — unsaved changes' : ''}`}
          >
            <Link2 className="w-3 h-3 shrink-0" />
            {linkedFile.name}
            {linkedFileDirty ? ' •' : ''}
          </span>
          {linkedFileDirty && (
            <button
              type="button"
              onClick={onSaveLinkedFile}
              title="Write the current layout back to the linked file"
              className="px-2 py-0.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 whitespace-nowrap"
            >
              Save to file
            </button>
          )}
        </>
      )}
      {selectedCount > 1 && (
        <>
          <span className="text-neutral-600" aria-hidden="true">
            ·
          </span>
          <span className="text-xs text-[#FF9900] tabular-nums whitespace-nowrap">
            {selectedCount} selected
          </span>
        </>
      )}
    </div>

    <div className="flex items-center gap-2 shrink-0">
      {/* Align / distribute (§4.3) — visible with a multi-selection */}
      {!isPreview && selectedCount >= 2 && (
        <>
          <div className="flex items-center gap-0.5" role="toolbar" aria-label="Align and distribute">
            <button type="button" title="Align left" onClick={() => onAlignWidgets('left')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignStartVertical className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Align centre horizontally" onClick={() => onAlignWidgets('center-x')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignCenterVertical className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Align right" onClick={() => onAlignWidgets('right')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignEndVertical className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Align top" onClick={() => onAlignWidgets('top')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignStartHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Align middle vertically" onClick={() => onAlignWidgets('middle')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignCenterHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Align bottom" onClick={() => onAlignWidgets('bottom')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignEndHorizontal className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Distribute horizontally (equal spacing)" onClick={() => onDistributeWidgets('horizontal')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
            </button>
            <button type="button" title="Distribute vertically (equal spacing)" onClick={() => onDistributeWidgets('vertical')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
              <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="w-px h-4 bg-[#262B38]" />
        </>
      )}

      {/* Theme Switcher */}
      <label className="inline-flex items-center gap-1.5 text-xs text-neutral-400">
        <span className="hidden sm:inline">Theme</span>
        <select
          value={doc.config.themeId}
          onChange={(e) => {
            onUpdateConfig({ themeId: e.target.value as LcarsThemeId | 'custom' });
            onTriggerTone('beep');
          }}
          aria-label="LCARS Theme"
          className="bg-[#181B24] border border-[#282E3D] rounded-md px-2.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          {LCARS_THEME_LIST.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
          {doc.config.customTheme && (
            <option value="custom">{doc.config.customTheme.name}</option>
          )}
        </select>
      </label>

      <div className="w-px h-4 bg-[#262B38]" />

      {/* Undo / Redo */}
      <button
        type="button"
        disabled={!canUndo}
        onClick={onUndo}
        title="Undo (Ctrl+Z)"
        className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none transition-colors"
      >
        <Undo2 className="w-3.5 h-3.5" />
      </button>
      <button
        type="button"
        disabled={!canRedo}
        onClick={onRedo}
        title="Redo (Ctrl+Shift+Z)"
        className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none transition-colors"
      >
        <Redo2 className="w-3.5 h-3.5" />
      </button>

      <div className="w-px h-4 bg-[#262B38]" />

      {/* Snap-to-grid Toggle (§4.3, on by default) */}
      {!isPreview && (
        <button
          type="button"
          onClick={() => onUpdateConfig({ snapToGrid: !snapOn })}
          title={snapOn ? 'Snap-to-grid on — drag jumps cell to cell' : 'Snap-to-grid off — drag follows the pointer, snaps on release'}
          className={`px-2 py-1 rounded-md text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            snapOn
              ? 'bg-[#1D2230] text-neutral-100'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <Magnet className="w-3.5 h-3.5" />
          Snap
        </button>
      )}

      {/* Grid Guidelines Toggle */}
      {!isPreview && (
        <button
          type="button"
          onClick={onToggleGrid}
          title="Toggle grid overlay"
          className={`px-2 py-1 rounded-md text-xs inline-flex items-center gap-1.5 transition-colors whitespace-nowrap ${
            showGrid
              ? 'bg-[#1D2230] text-neutral-100'
              : 'text-neutral-400 hover:text-neutral-200'
          }`}
        >
          <Grid3X3 className="w-3.5 h-3.5" />
          Grid
        </button>
      )}

      {/* Canvas Zoom (editor only, 50–150%) */}
      {!isPreview && (
        <label
          className="inline-flex items-center gap-1.5 text-xs text-neutral-400"
          title="Canvas zoom — editor only, never affects the layout"
        >
          <span className="hidden sm:inline">Zoom</span>
          <input
            type="range"
            min={0.5}
            max={1.5}
            step={0.1}
            value={zoom}
            onChange={(e) => onChangeZoom(Number(e.target.value))}
            aria-label="Canvas zoom"
            className="w-20 accent-[#FF9900]"
          />
          <span className="text-neutral-300 tabular-nums w-9">
            {Math.round(zoom * 100)}%
          </span>
        </label>
      )}

      {/* LCARS Audio Feedback Toggle */}
      <button
        type="button"
        onClick={onToggleSound}
        title={soundEnabled ? 'Mute LCARS key tones' : 'Enable LCARS key tones'}
        className={`p-1.5 rounded-md transition-colors ${
          soundEnabled
            ? 'text-[#FF9900] bg-[#1D2230]'
            : 'text-neutral-400 hover:text-neutral-200'
        }`}
      >
        {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
      </button>

      <div className="w-px h-4 bg-[#262B38]" />

      {/* Live data (§5.2, Phase 6): source settings, preview
          source switch, and connection status chip. */}
      <button
        type="button"
        onClick={onOpenDataSources}
        title="Live data sources — where Live Preview gets its values"
        className="px-2 py-1 rounded-md text-xs inline-flex items-center gap-1.5 text-neutral-300 hover:bg-[#1E222E] transition-colors whitespace-nowrap"
      >
        <Database className="w-3.5 h-3.5" />
        Data Sources
      </button>
      {isPreview && (
        <>
          <div
            className="flex items-center rounded-md border border-[#282E3D] overflow-hidden"
            role="group"
            aria-label="Live preview source"
          >
            {(
              [
                ['demo', 'Demo'],
                ['opensolarpi', 'OpenSolarPi'],
                ['home-assistant', 'Home Assistant'],
              ] as [DataSourceMode, string][]
            ).map(([mode, label]) => (
              <button
                key={mode}
                type="button"
                onClick={() => onChangeDataSourceMode(mode)}
                aria-pressed={dataSources.mode === mode}
                className={`px-2 py-1 text-xs whitespace-nowrap transition-colors ${
                  dataSources.mode === mode
                    ? 'bg-[#FF9900] text-black font-semibold'
                    : 'text-neutral-300 hover:bg-[#1E222E]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <span
            className={`px-2 py-1 rounded-md text-xs font-semibold whitespace-nowrap ${
              liveData.status === 'live'
                ? 'bg-[#12351F] text-[#7ED492]'
                : liveData.status === 'stale'
                  ? 'bg-[#2A2113] text-[#FFC46B]'
                  : liveData.status === 'error'
                    ? 'bg-[#2A1414] text-[#FF8A8A]'
                    : 'bg-[#1D2230] text-neutral-300'
            }`}
            title={
              liveData.status === 'error' && liveData.error
                ? liveData.error.message
                : `Source: ${dataSources.mode} · status: ${liveData.status}`
            }
          >
            {liveData.mode === 'demo'
              ? 'DEMO'
              : liveData.status === 'live'
                ? '● LIVE'
                : liveData.status === 'stale'
                  ? 'STALE'
                  : liveData.status === 'error'
                    ? 'NO CONNECTION'
                    : 'IDLE'}
          </span>
        </>
      )}

      {/* Clear Canvas */}
      {!isPreview && (
        <button
          type="button"
          onClick={onClearCanvas}
          disabled={doc.widgets.length === 0}
          title="Clear all widgets"
          className="px-2 py-1 rounded-md text-xs text-neutral-400 hover:text-red-400 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center gap-1 whitespace-nowrap transition-colors"
        >
          <Trash2 className="w-3.5 h-3.5" />
          Clear
        </button>
      )}
    </div>
  </div>
);
