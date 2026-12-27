import { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Eye,
  FolderOpen,
  Info,
  LayoutTemplate,
  Pencil,
  Save,
} from 'lucide-react';
import { CanvasStage } from './components/builder/CanvasStage';
import { InspectorSidebar } from './components/builder/InspectorSidebar';
import { PaletteSidebar } from './components/builder/PaletteSidebar';
import { WorkspaceToolbar } from './components/builder/WorkspaceToolbar';

const AboutModal = lazy(() =>
  import('./components/builder/AboutModal').then((m) => ({ default: m.AboutModal })),
);
const DataSourceModal = lazy(() =>
  import('./components/builder/DataSourceModal').then((m) => ({ default: m.DataSourceModal })),
);
const ExportModal = lazy(() =>
  import('./components/builder/ExportModal').then((m) => ({ default: m.ExportModal })),
);
const LayoutsModal = lazy(() =>
  import('./components/builder/LayoutsModal').then((m) => ({ default: m.LayoutsModal })),
);
const TemplatesModal = lazy(() =>
  import('./components/builder/TemplatesModal').then((m) => ({ default: m.TemplatesModal })),
);
import { resolveTheme } from './data/themes';
import type { LcarsThemeId, WidgetType } from './types/lcars';
import { APP_BUILD_LABEL, APP_BUILD_TITLE } from './utils/buildInfo';
import { isFileSyncSupported } from './utils/fileSync';
import {
  discardLinkedChangesMessage,
  hasUnsavedChanges,
  savedSnapshot,
} from './utils/saveState';
import { LcarsTone, playLcarsTone } from './utils/sound';
import {
  loadPanelPrefs,
  savePanelPrefs,
  type PanelPrefs,
} from './utils/panelVisibility';
import {
  loadDataSourceSettings,
  saveDataSourceSettings,
  useLiveData,
  type DataSourceSettings,
} from './utils/dataSources';
import { useKeyboardShortcuts } from './hooks/useKeyboardShortcuts';
import { useLinkedFileSync } from './hooks/useLinkedFileSync';
import { useWidgetActions } from './hooks/useWidgetActions';
import { useWorkspaceHistory } from './hooks/useWorkspaceHistory';

export default function App() {
  // Multi-select (§4.3). The Inspector shows the last-selected widget;
  // `selectedWidgets` is the full set. Kept in selection order.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const clearSelection = useCallback(() => setSelectedIds([]), []);

  const {
    store,
    doc,
    past,
    future,
    updateDoc,
    commitDocument,
    handleUndo,
    handleRedo,
    handleSwitchLayout,
    handleCreateLayout,
    handleRenameLayout,
    handleDuplicateLayout,
    handleDeleteLayout,
    handleLoadLayoutDocument,
    saveStoreNow,
  } = useWorkspaceHistory(clearSelection);

  const selectedId = selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null;
  const selectedWidget = doc.widgets.find((w) => w.id === selectedId) ?? null;
  const selectedWidgets = doc.widgets.filter((w) => selectedIds.includes(w.id));

  const [isPreview, setIsPreview] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1); // editor-only zoom, 0.5–1.5
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showExport, setShowExport] = useState(false);
  const [showAbout, setShowAbout] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [showLayouts, setShowLayouts] = useState(false);

  // Collapsible side panels: the Components palette and the Inspector
  // auto-hide into the screen edge and slide out on hover; pin either
  // one open to keep it docked. Pin state is editor-only UI chrome,
  // persisted in localStorage — never in the layout file.
  const [panelPrefs, setPanelPrefs] = useState<PanelPrefs>(() => loadPanelPrefs());
  useEffect(() => {
    savePanelPrefs(panelPrefs);
  }, [panelPrefs]);
  const [paletteHoverOpen, setPaletteHoverOpen] = useState(false);
  const [inspectorHoverOpen, setInspectorHoverOpen] = useState(false);
  const panelCloseTimerRef = useRef<number | null>(null);
  const cancelPanelClose = useCallback(() => {
    if (panelCloseTimerRef.current !== null) {
      window.clearTimeout(panelCloseTimerRef.current);
      panelCloseTimerRef.current = null;
    }
  }, []);
  // Short delay so a brief pointer excursion doesn't slam the panel shut.
  const schedulePanelClose = useCallback(
    (side: 'palette' | 'inspector') => {
      cancelPanelClose();
      panelCloseTimerRef.current = window.setTimeout(() => {
        if (side === 'palette') setPaletteHoverOpen(false);
        else setInspectorHoverOpen(false);
        panelCloseTimerRef.current = null;
      }, 250);
    },
    [cancelPanelClose],
  );

  // Live data (§5.2, Phase 6): where Live Preview gets its values.
  // Stored in localStorage only — never in the layout file.
  const [dataSources, setDataSources] = useState<DataSourceSettings>(() =>
    loadDataSourceSettings(),
  );
  const [showDataSources, setShowDataSources] = useState(false);
  const liveData = useLiveData(dataSources, isPreview);
  useEffect(() => {
    saveDataSourceSettings(dataSources);
  }, [dataSources]);

  const [draggingCatalogType, setDraggingCatalogType] = useState<WidgetType | null>(null);
  const [previousThemeBeforeAlert, setPreviousThemeBeforeAlert] = useState<LcarsThemeId>('classic');

  // Copy/paste buffer (§4.3): clipboard text plus an in-memory fallback
  // for browsers that block clipboard access.
  const theme = resolveTheme(doc.config);

  const triggerTone = useCallback(
    (tone: LcarsTone) => {
      playLcarsTone(tone, soundEnabled);
    },
    [soundEnabled],
  );

  const {
    linkedFile,
    linkedFileChanged,
    setLinkedFileChanged,
    linkedFileDirty,
    linkedFileError,
    setLinkedFileError,
    handleLinkFile,
    handleSaveLinkedFile,
    handleReloadLinkedFile,
    handleUnlinkFile,
  } = useLinkedFileSync({
    activeLayoutName: store.activeName,
    doc,
    commitDocument,
    onClearSelection: clearSelection,
    triggerTone,
  });

  // Explicit Save (toolbar button / Ctrl+S). The store autosaves to
  // localStorage on every change; Save is the checkpoint Kiel asked
  // for — it persists the store on demand and, when a file is linked,
  // writes the layout back to that file. Dirty = differs from the last
  // explicit-save snapshot, or the linked file is stale.
  const [saveSnapshot, setSaveSnapshot] = useState<string>(() => savedSnapshot(doc));
  const [saveFeedback, setSaveFeedback] = useState<
    { kind: 'saved'; at: Date } | { kind: 'error'; message: string } | null
  >(null);
  const saveFeedbackTimerRef = useRef<number | null>(null);
  const unsavedChanges = useMemo(
    () => hasUnsavedChanges(saveSnapshot, doc),
    [saveSnapshot, doc],
  );
  const isDirty = unsavedChanges || linkedFileDirty;

  // Switching layouts starts a fresh checkpoint for the newly active
  // document (the previous one stays autosaved in the store).
  const prevActiveNameForSaveRef = useRef(store.activeName);
  useEffect(() => {
    if (prevActiveNameForSaveRef.current === store.activeName) return;
    prevActiveNameForSaveRef.current = store.activeName;
    setSaveSnapshot(savedSnapshot(doc));
    setSaveFeedback(null);
  }, [store.activeName, doc]);

  // A clean linked file is a saved state: linking or reloading syncs
  // the checkpoint so the button doesn't read dirty against the file.
  useEffect(() => {
    if (linkedFile && !linkedFileDirty) {
      setSaveSnapshot(savedSnapshot(doc));
    }
  }, [linkedFile, linkedFileDirty, doc]);

  const handleSave = useCallback(async () => {
    const storeOk = saveStoreNow();
    const fileOk = linkedFile ? await handleSaveLinkedFile() : true;
    if (saveFeedbackTimerRef.current !== null) {
      window.clearTimeout(saveFeedbackTimerRef.current);
      saveFeedbackTimerRef.current = null;
    }
    if (storeOk && fileOk) {
      setSaveSnapshot(savedSnapshot(doc));
      setSaveFeedback({ kind: 'saved', at: new Date() });
      triggerTone('confirm');
      saveFeedbackTimerRef.current = window.setTimeout(
        () => setSaveFeedback(null),
        4000,
      );
    } else {
      setSaveFeedback({
        kind: 'error',
        message: !storeOk
          ? 'Save failed — browser storage is unavailable or full.'
          : `Save failed — could not write to "${linkedFile?.name}".`,
      });
      triggerTone('alert');
    }
  }, [saveStoreNow, linkedFile, handleSaveLinkedFile, doc, triggerTone]);

  // Closing the tab with a stale linked file loses those edits for
  // real; everything else is autosaved, so only warn then.
  useEffect(() => {
    if (!linkedFileDirty) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [linkedFileDirty]);

  // Layout actions that drop the linked file ask first when it is stale.
  const confirmDiscardLinked = useCallback((): boolean => {
    if (!linkedFile || !linkedFileDirty) return true;
    return window.confirm(discardLinkedChangesMessage(linkedFile.name));
  }, [linkedFile, linkedFileDirty]);

  const guardedSwitchLayout = useCallback(
    (name: string) => {
      if (name !== store.activeName && !confirmDiscardLinked()) return;
      handleSwitchLayout(name);
    },
    [store.activeName, confirmDiscardLinked, handleSwitchLayout],
  );
  const guardedCreateLayout = useCallback(
    (name: string) => {
      if (!confirmDiscardLinked()) return;
      handleCreateLayout(name);
    },
    [confirmDiscardLinked, handleCreateLayout],
  );
  const guardedDuplicateLayout = useCallback(
    (name: string) => {
      if (!confirmDiscardLinked()) return;
      handleDuplicateLayout(name);
    },
    [confirmDiscardLinked, handleDuplicateLayout],
  );
  const guardedDeleteLayout = useCallback(
    (name: string) => {
      if (name === store.activeName && !confirmDiscardLinked()) return;
      handleDeleteLayout(name);
    },
    [store.activeName, confirmDiscardLinked, handleDeleteLayout],
  );
  const guardedLoadLayoutDocument = useCallback(
    (name: string, loaded: Parameters<typeof handleLoadLayoutDocument>[1]) => {
      if (!confirmDiscardLinked()) return;
      handleLoadLayoutDocument(name, loaded);
    },
    [confirmDiscardLinked, handleLoadLayoutDocument],
  );

  const {
    handleUpdateConfig,
    handleUpdateWidget,
    handleUpdateWidgets,
    handleMoveWidgets,
    handleAlignWidgets,
    handleDistributeWidgets,
    handleReorderWidget,
    handleDropNewWidget,
    handleQuickAdd,
    handleDuplicateWidget,
    handleDuplicateWidgets,
    handleDeleteWidgets,
    handleGroupWidgets,
    handleUngroupWidget,
    handleClearCanvas,
    handleCopyWidgets,
    handlePasteWidgets,
    handleTriggerRedAlert,
  } = useWidgetActions({
    doc,
    selectedIds,
    setSelectedIds,
    updateDoc,
    commitDocument,
    triggerTone,
    previousThemeBeforeAlert,
    setPreviousThemeBeforeAlert,
  });

  useKeyboardShortcuts({
    doc,
    selectedIds,
    selectedWidgets,
    isPreview,
    setSelectedIds,
    handleUndo,
    handleRedo,
    handleDuplicateWidgets,
    handleDeleteWidgets,
    handleGroupWidgets,
    handleCopyWidgets,
    handlePasteWidgets,
    handleMoveWidgets,
    handleSave: () => void handleSave(),
  });

  const snapOn = doc.config.snapToGrid !== false;

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0A0B0E] text-[#E6E9F0] overflow-hidden">
      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="h-13 shrink-0 px-5 border-b border-[#222632] bg-[#111318] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <div className="font-lcars text-xl font-bold tracking-wider whitespace-nowrap shrink-0 text-[#FF9900]">
          LCARdS Studio
          <span
            title={APP_BUILD_TITLE}
            className="ml-3 align-middle font-mono text-[11px] font-normal tracking-normal text-neutral-500"
          >
            {APP_BUILD_LABEL}
          </span>
        </div>

        {/* Zone 2: Concise Navigation Controls */}
        <nav className="flex items-center gap-6 text-xs font-medium text-neutral-300">
          <button
            type="button"
            onClick={() => void handleSave()}
            aria-label={isDirty ? 'Save layout (unsaved changes)' : 'Save layout'}
            title={
              linkedFile
                ? `Save layout to "${linkedFile.name}" (Ctrl+S)`
                : 'Save layout (Ctrl+S)'
            }
            className={`transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              isDirty ? 'text-[#FF9900]' : 'hover:text-white'
            }`}
          >
            {saveFeedback?.kind === 'saved' && !isDirty ? (
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <Save className="w-3.5 h-3.5" />
            )}
            Save
            {isDirty && (
              <span
                aria-hidden="true"
                className="w-1.5 h-1.5 rounded-full bg-[#FF9900]"
              />
            )}
          </button>
          {saveFeedback?.kind === 'saved' && !isDirty && (
            <span className="text-[11px] text-neutral-500 whitespace-nowrap shrink-0 -ml-4" role="status">
              Saved{' '}
              {saveFeedback.at.toLocaleTimeString([], {
                hour: '2-digit',
                minute: '2-digit',
              })}
            </span>
          )}
          {saveFeedback?.kind === 'error' && (
            <span className="text-[11px] text-red-300 whitespace-nowrap shrink-0 -ml-4" role="alert">
              {saveFeedback.message}
            </span>
          )}
          <button
            type="button"
            onClick={() => setShowLayouts(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <FolderOpen className="w-3.5 h-3.5 text-neutral-400" />
            Layouts
          </button>
          <button
            type="button"
            onClick={() => setShowTemplates(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <LayoutTemplate className="w-3.5 h-3.5 text-neutral-400" />
            Templates
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPreview(false);
              triggerTone('tick');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              !isPreview ? 'text-[#FF9900]' : 'hover:text-white'
            }`}
          >
            <Pencil className="w-3.5 h-3.5" />
            Editor
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPreview(true);
              setSelectedIds([]);
              triggerTone('confirm');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              isPreview ? 'text-[#FF9900]' : 'hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Live Preview
          </button>
          <button
            type="button"
            onClick={() => setShowAbout(true)}
            title="About LCARdS Studio — credits and licence"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <Info className="w-3.5 h-3.5 text-neutral-400" />
            About
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="shrink-0">
          <button
            type="button"
            onClick={() => setShowExport(true)}
            className="px-4 py-1.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 transition-all inline-flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Code2 className="w-3.5 h-3.5" />
            Export Layout
          </button>
        </div>
      </header>

      {/* Main Studio Workspace */}
      <div className="flex-1 min-h-0 flex overflow-hidden">
        {!isPreview && panelPrefs.palettePinned && (
          <PaletteSidebar
            theme={theme}
            onQuickAdd={handleQuickAdd}
            onStartCatalogDrag={(type) => setDraggingCatalogType(type)}
            onEndCatalogDrag={() => setDraggingCatalogType(null)}
            pinned
            onTogglePin={() =>
              setPanelPrefs((p) => ({ ...p, palettePinned: false }))
            }
          />
        )}
        {!isPreview && !panelPrefs.palettePinned && (
          <div
            className="relative shrink-0"
            onMouseEnter={() => {
              cancelPanelClose();
              setPaletteHoverOpen(true);
            }}
            onMouseLeave={() => {
              // Don't close mid-drag: the panel is the drag source.
              if (draggingCatalogType) return;
              schedulePanelClose('palette');
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setPaletteHoverOpen(false);
            }}
          >
            {/* Edge tab: the only thing visible while auto-hidden. */}
            <button
              type="button"
              aria-label="Show components panel"
              title="Components — hover to reveal"
              onClick={() => setPaletteHoverOpen(true)}
              onFocus={() => {
                cancelPanelClose();
                setPaletteHoverOpen(true);
              }}
              className="absolute left-0 top-0 bottom-0 z-30 w-3 bg-[#111318] border-r border-[#222632] hover:bg-[#1D2230] flex items-center justify-center text-neutral-500 hover:text-[#FF9900] transition-colors"
            >
              <ChevronRight className="w-3 h-3" />
            </button>
            {/* Slide-out panel: overlays the canvas while open. */}
            <div
              aria-hidden={!paletteHoverOpen}
              className={`absolute left-0 top-0 bottom-0 z-40 shadow-2xl transition-transform duration-200 ease-out ${
                paletteHoverOpen ? 'translate-x-0' : '-translate-x-full pointer-events-none'
              }`}
            >
              <PaletteSidebar
                theme={theme}
                onQuickAdd={handleQuickAdd}
                onStartCatalogDrag={(type) => setDraggingCatalogType(type)}
                onEndCatalogDrag={() => setDraggingCatalogType(null)}
                pinned={false}
                onTogglePin={() => {
                  setPaletteHoverOpen(false);
                  setPanelPrefs((p) => ({ ...p, palettePinned: true }));
                }}
              />
            </div>
          </div>
        )}

        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Linked-file banner (§7.3, Phase 5): the file changed on disk
              (the MCP server wrote it) or the link broke. Never auto-reloads. */}
          {linkedFileChanged && linkedFile && (
            <div className="shrink-0 px-4 py-2 bg-[#2A2113] border-b border-[#FF9900]/40 flex items-center gap-3 text-xs" role="alert">
              <span className="text-neutral-100">
                <span className="font-semibold">“{linkedFile.name}” changed on disk</span>
                {' '}— the MCP server may have edited it. Reload to see the changes, or keep editing (your unsaved edits will be lost on reload).
              </span>
              <button
                type="button"
                onClick={() => void handleReloadLinkedFile()}
                className="ml-auto px-2.5 py-1 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 whitespace-nowrap"
              >
                Reload file
              </button>
              <button
                type="button"
                onClick={() => setLinkedFileChanged(false)}
                className="px-2.5 py-1 text-xs text-neutral-300 hover:text-white whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}
          {linkedFileError && (
            <div className="shrink-0 px-4 py-2 bg-[#2A1414] border-b border-red-500/40 flex items-center gap-3 text-xs" role="alert">
              <span className="text-red-200">{linkedFileError}</span>
              <button
                type="button"
                onClick={() => setLinkedFileError(null)}
                className="ml-auto px-2.5 py-1 text-xs text-neutral-300 hover:text-white whitespace-nowrap"
              >
                Dismiss
              </button>
            </div>
          )}

          {/* Contextual Workspace Toolbar */}
          <WorkspaceToolbar
            doc={doc}
            selectedCount={selectedIds.length}
            isPreview={isPreview}
            snapOn={snapOn}
            showGrid={showGrid}
            zoom={zoom}
            soundEnabled={soundEnabled}
            canUndo={past.length > 0}
            canRedo={future.length > 0}
            linkedFile={linkedFile}
            linkedFileDirty={linkedFileDirty}
            dataSources={dataSources}
            liveData={liveData}
            onSaveLinkedFile={() => void handleSaveLinkedFile()}
            onAlignWidgets={handleAlignWidgets}
            onDistributeWidgets={handleDistributeWidgets}
            onUpdateConfig={handleUpdateConfig}
            onTriggerTone={triggerTone}
            onUndo={handleUndo}
            onRedo={handleRedo}
            onToggleGrid={() => setShowGrid((g) => !g)}
            onChangeZoom={setZoom}
            onToggleSound={() => setSoundEnabled((s) => !s)}
            onOpenDataSources={() => setShowDataSources(true)}
            onChangeDataSourceMode={(mode) => setDataSources((d) => ({ ...d, mode }))}
            onClearCanvas={handleClearCanvas}
          />

          {/* Live data error (§5.2, Phase 6): shown in preview when the
              source can't be reached. Bound widgets show —, never a
              frozen number. */}
          {isPreview && liveData.status === 'error' && liveData.error && (
            <div
              className="shrink-0 px-4 py-2 bg-[#2A1414] border-b border-red-500/40 flex items-center gap-3 text-xs"
              role="alert"
            >
              <span className="text-red-200">
                Live data unavailable: {liveData.error.message}
              </span>
              <button
                type="button"
                onClick={() => setShowDataSources(true)}
                className="ml-auto px-2.5 py-1 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 whitespace-nowrap"
              >
                Data Sources
              </button>
            </div>
          )}

          <CanvasStage
            config={doc.config}
            widgets={doc.widgets}
            theme={theme}
            selectedIds={selectedIds}
            isPreview={isPreview}
            liveData={isPreview ? liveData : undefined}
            showGrid={showGrid}
            zoom={zoom}
            draggingCatalogType={draggingCatalogType}
            onSelectWidgets={setSelectedIds}
            onDropNewWidget={handleDropNewWidget}
            onUpdateWidget={handleUpdateWidget}
            onUpdateWidgets={handleUpdateWidgets}
            onMoveWidgets={handleMoveWidgets}
            onDuplicateWidget={handleDuplicateWidget}
            onDeleteWidgets={handleDeleteWidgets}
            onPlayTone={triggerTone}
            onTriggerRedAlert={handleTriggerRedAlert}
            onOpenTemplates={() => setShowTemplates(true)}
            onClearCatalogDrag={() => setDraggingCatalogType(null)}
          />
        </main>

        {!isPreview && panelPrefs.inspectorPinned && (
          <InspectorSidebar
            config={doc.config}
            theme={theme}
            selectedWidget={selectedWidget}
            selectedWidgets={selectedWidgets}
            widgets={doc.widgets}
            widgetCount={doc.widgets.length}
            onUpdateConfig={handleUpdateConfig}
            onUpdateWidget={handleUpdateWidget}
            onUpdateWidgets={handleUpdateWidgets}
            onDuplicateWidget={handleDuplicateWidget}
            onDeleteWidgets={handleDeleteWidgets}
            onAlignWidgets={handleAlignWidgets}
            onDistributeWidgets={handleDistributeWidgets}
            onReorderWidget={handleReorderWidget}
            onGroupWidgets={handleGroupWidgets}
            onUngroupWidget={handleUngroupWidget}
            pinned
            onTogglePin={() =>
              setPanelPrefs((p) => ({ ...p, inspectorPinned: false }))
            }
          />
        )}
        {!isPreview && !panelPrefs.inspectorPinned && (
          <div
            className="relative shrink-0"
            onMouseEnter={() => {
              cancelPanelClose();
              setInspectorHoverOpen(true);
            }}
            onMouseLeave={() => schedulePanelClose('inspector')}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setInspectorHoverOpen(false);
            }}
          >
            {/* Edge tab: the only thing visible while auto-hidden. */}
            <button
              type="button"
              aria-label="Show inspector panel"
              title="Inspector — hover to reveal"
              onClick={() => setInspectorHoverOpen(true)}
              onFocus={() => {
                cancelPanelClose();
                setInspectorHoverOpen(true);
              }}
              className="absolute right-0 top-0 bottom-0 z-30 w-3 bg-[#111318] border-l border-[#222632] hover:bg-[#1D2230] flex items-center justify-center text-neutral-500 hover:text-[#FF9900] transition-colors"
            >
              <ChevronLeft className="w-3 h-3" />
            </button>
            {/* Slide-out panel: overlays the canvas while open. */}
            <div
              aria-hidden={!inspectorHoverOpen}
              className={`absolute right-0 top-0 bottom-0 z-40 shadow-2xl transition-transform duration-200 ease-out ${
                inspectorHoverOpen ? 'translate-x-0' : 'translate-x-full pointer-events-none'
              }`}
            >
              <InspectorSidebar
                config={doc.config}
                theme={theme}
                selectedWidget={selectedWidget}
                selectedWidgets={selectedWidgets}
                widgets={doc.widgets}
                widgetCount={doc.widgets.length}
                onUpdateConfig={handleUpdateConfig}
                onUpdateWidget={handleUpdateWidget}
                onUpdateWidgets={handleUpdateWidgets}
                onDuplicateWidget={handleDuplicateWidget}
                onDeleteWidgets={handleDeleteWidgets}
                onAlignWidgets={handleAlignWidgets}
                onDistributeWidgets={handleDistributeWidgets}
                onReorderWidget={handleReorderWidget}
                onGroupWidgets={handleGroupWidgets}
                onUngroupWidget={handleUngroupWidget}
                pinned={false}
                onTogglePin={() => {
                  setInspectorHoverOpen(false);
                  setPanelPrefs((p) => ({ ...p, inspectorPinned: true }));
                }}
              />
            </div>
          </div>
        )}
      </div>

      <Suspense fallback={null}>
        {showAbout && <AboutModal onClose={() => setShowAbout(false)} />}

        {showDataSources && (
          <DataSourceModal
            settings={dataSources}
            onChange={setDataSources}
            onClose={() => setShowDataSources(false)}
          />
        )}

        {showExport && (
          <ExportModal
            document={doc}
            onClose={() => setShowExport(false)}
            onImportDocument={(imported) => {
              commitDocument(imported);
              setSelectedIds([]);
              triggerTone('confirm');
            }}
          />
        )}

        {showTemplates && (
          <TemplatesModal
            onClose={() => setShowTemplates(false)}
            onSelectTemplate={(tplDoc) => {
              commitDocument(tplDoc);
              setSelectedIds([]);
              triggerTone('confirm');
            }}
          />
        )}

        {showLayouts && (
          <LayoutsModal
            store={store}
            onClose={() => setShowLayouts(false)}
            onSwitchLayout={guardedSwitchLayout}
            onCreateLayout={guardedCreateLayout}
            onRenameLayout={handleRenameLayout}
            onDuplicateLayout={guardedDuplicateLayout}
            onDeleteLayout={guardedDeleteLayout}
            onLoadLayoutDocument={guardedLoadLayoutDocument}
            onPlayTone={triggerTone}
            linkedFile={linkedFile}
            fileSyncSupported={isFileSyncSupported()}
            linkedFileDirty={linkedFileDirty}
            linkedFileChanged={linkedFileChanged}
            onLinkFile={() => void handleLinkFile()}
            onSaveLinkedFile={() => void handleSaveLinkedFile()}
            onReloadLinkedFile={() => void handleReloadLinkedFile()}
            onUnlinkFile={handleUnlinkFile}
          />
        )}
      </Suspense>
    </div>
  );
}
