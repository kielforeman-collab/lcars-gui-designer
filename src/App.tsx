import { useCallback, useEffect, useState } from 'react';
import {
  Code2,
  Eye,
  Grid3X3,
  LayoutTemplate,
  Pencil,
  Redo2,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CanvasStage } from './components/builder/CanvasStage';
import { ExportModal } from './components/builder/ExportModal';
import { InspectorSidebar } from './components/builder/InspectorSidebar';
import { PaletteSidebar } from './components/builder/PaletteSidebar';
import { TemplatesModal } from './components/builder/TemplatesModal';
import { getCatalogItem } from './data/catalog';
import { LAYOUT_TEMPLATES } from './data/templates';
import { LCARS_THEME_LIST, LCARS_THEMES } from './data/themes';
import {
  CanvasConfig,
  LcarsThemeId,
  LcarsWidget,
  LayoutDocument,
  WidgetType,
} from './types/lcars';
import { clampRect, createWidgetId, findOpenSlot } from './utils/grid';
import { parseLayoutJson } from './utils/layoutSchema';
import { LcarsTone, playLcarsTone } from './utils/sound';

const STORAGE_KEY = 'lcards_studio_layout_v1';

function loadInitialDocument(): LayoutDocument {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved) {
      // Validates and migrates v1 layouts to v2; corrupt saves fall through
      // to the default template below.
      return parseLayoutJson(saved);
    }
  } catch {
    // Ignore storage errors
  }
  return JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as LayoutDocument;
}

export default function App() {
  const [doc, setDoc] = useState<LayoutDocument>(loadInitialDocument);
  const [past, setPast] = useState<LayoutDocument[]>([]);
  const [future, setFuture] = useState<LayoutDocument[]>([]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [isPreview, setIsPreview] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1); // editor-only zoom, 0.5–1.5
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showExport, setShowExport] = useState(false);
  const [showTemplates, setShowTemplates] = useState(false);
  const [draggingCatalogType, setDraggingCatalogType] = useState<WidgetType | null>(null);
  const [previousThemeBeforeAlert, setPreviousThemeBeforeAlert] = useState<LcarsThemeId>('classic');

  const theme = LCARS_THEMES[doc.config.themeId] ?? LCARS_THEMES.classic;
  const selectedWidget = doc.widgets.find((w) => w.id === selectedId) ?? null;

  // Persist layout automatically
  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(doc));
    } catch {
      // Ignore quota errors
    }
  }, [doc]);

  const triggerTone = useCallback(
    (tone: LcarsTone) => {
      playLcarsTone(tone, soundEnabled);
    },
    [soundEnabled]
  );

  const commitDocument = useCallback((next: LayoutDocument, recordHistory = true) => {
    setDoc((prev) => {
      if (recordHistory) {
        setPast((h) => [...h.slice(-39), prev]);
        setFuture([]);
      }
      return next;
    });
  }, []);

  const handleUndo = useCallback(() => {
    setPast((prevPast) => {
      if (prevPast.length === 0) return prevPast;
      const previous = prevPast[prevPast.length - 1];
      setFuture((f) => [doc, ...f.slice(0, 39)]);
      setDoc(previous);
      return prevPast.slice(0, -1);
    });
  }, [doc]);

  const handleRedo = useCallback(() => {
    setFuture((prevFuture) => {
      if (prevFuture.length === 0) return prevFuture;
      const next = prevFuture[0];
      setPast((p) => [...p.slice(-39), doc]);
      setDoc(next);
      return prevFuture.slice(1);
    });
  }, [doc]);

  const handleUpdateConfig = useCallback(
    (patch: Partial<CanvasConfig>) => {
      commitDocument({
        ...doc,
        config: { ...doc.config, ...patch },
      });
    },
    [doc, commitDocument]
  );

  const handleUpdateWidget = useCallback(
    (id: string, patch: Partial<LcarsWidget>, recordHistory = true) => {
      setDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          if (w.id !== id) return w;
          const merged = { ...w, ...patch };
          const clamped = clampRect(merged, prev.config);
          return { ...merged, ...clamped };
        });
        const nextDoc: LayoutDocument = { ...prev, widgets: nextWidgets };
        if (recordHistory) {
          setPast((h) => [...h.slice(-39), prev]);
          setFuture([]);
        }
        return nextDoc;
      });
    },
    []
  );

  const handleDropNewWidget = useCallback(
    (type: WidgetType, col: number, row: number) => {
      const catalog = getCatalogItem(type);
      const id = createWidgetId(type);
      const raw = catalog.createDefault(id, col, row);
      const clamped = clampRect(raw, doc.config);
      const created: LcarsWidget = { ...raw, ...clamped };
      commitDocument({
        ...doc,
        widgets: [...doc.widgets, created],
      });
      setSelectedId(id);
      triggerTone('drop');
    },
    [doc, commitDocument, triggerTone]
  );

  const handleQuickAdd = useCallback(
    (type: WidgetType) => {
      const catalog = getCatalogItem(type);
      const slot = findOpenSlot(
        doc.widgets,
        catalog.defaultColSpan,
        catalog.defaultRowSpan,
        doc.config
      );
      handleDropNewWidget(type, slot.col, slot.row);
    },
    [doc.widgets, doc.config, handleDropNewWidget]
  );

  const handleDuplicateWidget = useCallback(
    (id: string) => {
      const source = doc.widgets.find((w) => w.id === id);
      if (!source) return;
      const slot = findOpenSlot(doc.widgets, source.colSpan, source.rowSpan, doc.config);
      const newId = createWidgetId(source.type);
      const clone: LcarsWidget = {
        ...JSON.parse(JSON.stringify(source)),
        id: newId,
        col: slot.col,
        row: slot.row,
      };
      commitDocument({
        ...doc,
        widgets: [...doc.widgets, clone],
      });
      setSelectedId(newId);
      triggerTone('confirm');
    },
    [doc, commitDocument, triggerTone]
  );

  const handleDeleteWidget = useCallback(
    (id: string) => {
      commitDocument({
        ...doc,
        widgets: doc.widgets.filter((w) => w.id !== id),
      });
      setSelectedId((cur) => (cur === id ? null : cur));
      triggerTone('tick');
    },
    [doc, commitDocument, triggerTone]
  );

  const handleClearCanvas = useCallback(() => {
    if (doc.widgets.length === 0) return;
    commitDocument({
      ...doc,
      widgets: [],
    });
    setSelectedId(null);
  }, [doc, commitDocument]);

  const handleTriggerRedAlert = useCallback(() => {
    setDoc((prev) => {
      if (prev.config.themeId === 'red-alert') {
        return {
          ...prev,
          config: { ...prev.config, themeId: previousThemeBeforeAlert },
        };
      }
      setPreviousThemeBeforeAlert(prev.config.themeId);
      return {
        ...prev,
        config: { ...prev.config, themeId: 'red-alert' },
      };
    });
  }, [previousThemeBeforeAlert]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable);

      if (isEditingText) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) {
          handleRedo();
        } else {
          handleUndo();
        }
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selectedId && !isPreview) {
        e.preventDefault();
        handleDuplicateWidget(selectedId);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId && !isPreview) {
        e.preventDefault();
        handleDeleteWidget(selectedId);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedId(null);
        return;
      }

      if (selectedWidget && !isPreview) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleUpdateWidget(selectedWidget.id, { col: selectedWidget.col - 1 });
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleUpdateWidget(selectedWidget.id, { col: selectedWidget.col + 1 });
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleUpdateWidget(selectedWidget.id, { row: selectedWidget.row - 1 });
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleUpdateWidget(selectedWidget.id, { row: selectedWidget.row + 1 });
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedId,
    selectedWidget,
    isPreview,
    handleUndo,
    handleRedo,
    handleDuplicateWidget,
    handleDeleteWidget,
    handleUpdateWidget,
  ]);

  return (
    <div className="h-screen w-screen flex flex-col bg-[#0A0B0E] text-[#E6E9F0] overflow-hidden">
      {/* Top Bar: Clean 3-Zone Contract */}
      <header className="h-13 shrink-0 px-5 border-b border-[#222632] bg-[#111318] flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Wordmark */}
        <div className="font-lcars text-xl font-bold tracking-wider whitespace-nowrap shrink-0 text-[#FF9900]">
          LCARdS Studio
        </div>

        {/* Zone 2: Concise Navigation Controls */}
        <nav className="flex items-center gap-6 text-xs font-medium text-neutral-300">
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
              setSelectedId(null);
              triggerTone('confirm');
            }}
            className={`transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5 ${
              isPreview ? 'text-[#FF9900]' : 'hover:text-white'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Live Preview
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
        {!isPreview && (
          <PaletteSidebar
            theme={theme}
            onQuickAdd={handleQuickAdd}
            onStartCatalogDrag={(type) => setDraggingCatalogType(type)}
            onEndCatalogDrag={() => setDraggingCatalogType(null)}
          />
        )}

        <main className="flex-1 min-w-0 flex flex-col overflow-hidden">
          {/* Contextual Workspace Toolbar */}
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
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Theme Switcher */}
              <label className="inline-flex items-center gap-1.5 text-xs text-neutral-400">
                <span className="hidden sm:inline">Theme</span>
                <select
                  value={doc.config.themeId}
                  onChange={(e) => {
                    handleUpdateConfig({ themeId: e.target.value as LcarsThemeId });
                    triggerTone('beep');
                  }}
                  aria-label="LCARS Theme"
                  className="bg-[#181B24] border border-[#282E3D] rounded-md px-2.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
                >
                  {LCARS_THEME_LIST.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="w-px h-4 bg-[#262B38]" />

              {/* Undo / Redo */}
              <button
                type="button"
                disabled={past.length === 0}
                onClick={handleUndo}
                title="Undo (Ctrl+Z)"
                className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={future.length === 0}
                onClick={handleRedo}
                title="Redo (Ctrl+Shift+Z)"
                className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] disabled:opacity-35 disabled:pointer-events-none transition-colors"
              >
                <Redo2 className="w-3.5 h-3.5" />
              </button>

              <div className="w-px h-4 bg-[#262B38]" />

              {/* Grid Guidelines Toggle */}
              {!isPreview && (
                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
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
                    onChange={(e) => setZoom(Number(e.target.value))}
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
                onClick={() => setSoundEnabled((s) => !s)}
                title={soundEnabled ? 'Mute LCARS key tones' : 'Enable LCARS key tones'}
                className={`p-1.5 rounded-md transition-colors ${
                  soundEnabled
                    ? 'text-[#FF9900] bg-[#1D2230]'
                    : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {soundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>

              {/* Clear Canvas */}
              {!isPreview && (
                <button
                  type="button"
                  onClick={handleClearCanvas}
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

          <CanvasStage
            config={doc.config}
            widgets={doc.widgets}
            theme={theme}
            selectedId={selectedId}
            isPreview={isPreview}
            showGrid={showGrid}
            zoom={zoom}
            draggingCatalogType={draggingCatalogType}
            onSelectWidget={setSelectedId}
            onDropNewWidget={handleDropNewWidget}
            onUpdateWidget={handleUpdateWidget}
            onDuplicateWidget={handleDuplicateWidget}
            onDeleteWidget={handleDeleteWidget}
            onPlayTone={triggerTone}
            onTriggerRedAlert={handleTriggerRedAlert}
            onOpenTemplates={() => setShowTemplates(true)}
            onClearCatalogDrag={() => setDraggingCatalogType(null)}
          />
        </main>

        {!isPreview && (
          <InspectorSidebar
            config={doc.config}
            theme={theme}
            selectedWidget={selectedWidget}
            widgetCount={doc.widgets.length}
            onUpdateConfig={handleUpdateConfig}
            onUpdateWidget={handleUpdateWidget}
            onDuplicateWidget={handleDuplicateWidget}
            onDeleteWidget={handleDeleteWidget}
          />
        )}
      </div>

      {showExport && (
        <ExportModal
          document={doc}
          onClose={() => setShowExport(false)}
          onImportDocument={(imported) => {
            commitDocument(imported);
            setSelectedId(null);
            triggerTone('confirm');
          }}
        />
      )}

      {showTemplates && (
        <TemplatesModal
          onClose={() => setShowTemplates(false)}
          onSelectTemplate={(tplDoc) => {
            commitDocument(tplDoc);
            setSelectedId(null);
            triggerTone('confirm');
          }}
        />
      )}
    </div>
  );
}
