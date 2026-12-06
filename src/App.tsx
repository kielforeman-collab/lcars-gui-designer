import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import {
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ChevronLeft,
  ChevronRight,
  Code2,
  Database,
  Eye,
  Grid3X3,
  LayoutTemplate,
  Link2,
  Magnet,
  Pencil,
  Redo2,
  Save,
  Trash2,
  Undo2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { CanvasStage } from './components/builder/CanvasStage';
import { InspectorSidebar } from './components/builder/InspectorSidebar';
import { PaletteSidebar } from './components/builder/PaletteSidebar';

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
import { getCatalogItem } from './data/catalog';
import { LAYOUT_TEMPLATES } from './data/templates';
import { LCARS_THEME_LIST, resolveTheme } from './data/themes';
import {
  CanvasConfig,
  LcarsThemeId,
  LcarsWidget,
  LayoutDocument,
  LayoutStore,
  WidgetType,
} from './types/lcars';
import { alignRects, clampRect, createWidgetId, distributeRects, duplicateOffsetSlot, findOpenSlot, mergeRect, shiftRectEighths } from './utils/grid';
import {
  canGroupSelection,
  createGroupWidget,
  duplicateGroupWidgets,
  remapPastedGroupChildren,
} from './utils/groups';
import {APP_BUILD_LABEL, APP_BUILD_TITLE} from './utils/buildInfo';
import {
  hasExternalChange,
  isFileSyncSupported,
  pickLayoutFile,
  readLinkedFile,
  serializeLayout,
  writeLinkedFile,
  type LinkedFileHandle,
} from './utils/fileSync';
import {
  createLayout,
  deleteLayout,
  duplicateLayout,
  loadLayoutStore,
  parseLayoutFileText,
  renameLayout,
  saveLayoutStore,
} from './utils/layoutStore';
import { LayoutImportError } from './utils/layoutSchema';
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
  type DataSourceMode,
  type DataSourceSettings,
} from './utils/dataSources';
import type { AlignMode, DistributeAxis } from './utils/grid';

export default function App() {
  // Named-layout store (§4.4) + undo/redo history kept in one atomic state
  // so document mutations and history updates stay pure under StrictMode.
  const [workspace, setWorkspace] = useState<{
    store: LayoutStore;
    past: LayoutDocument[];
    future: LayoutDocument[];
  }>(() => ({
    store: loadLayoutStore(
      JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as LayoutDocument,
    ),
    past: [],
    future: [],
  }));
  const { store, past, future } = workspace;
  const doc: LayoutDocument =
    store.layouts[store.activeName] ?? Object.values(store.layouts)[0];

  // Multi-select (§4.3). The Inspector shows the last-selected widget;
  // `selectedWidgets` is the full set. Kept in selection order.
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const selectedId = selectedIds.length > 0 ? selectedIds[selectedIds.length - 1] : null;
  const selectedWidget = doc.widgets.find((w) => w.id === selectedId) ?? null;
  const selectedWidgets = doc.widgets.filter((w) => selectedIds.includes(w.id));

  const [isPreview, setIsPreview] = useState(false);
  const [showGrid, setShowGrid] = useState(true);
  const [zoom, setZoom] = useState(1); // editor-only zoom, 0.5–1.5
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [showExport, setShowExport] = useState(false);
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

  // Linked file (§7.3, Phase 5): a `.lcars.json` opened with the File
  // System Access API, watched for external changes (the MCP server
  // writing it) and written back on explicit Save. Null when no file is
  // linked, or the browser has no File System Access API.
  const [linkedFile, setLinkedFile] = useState<{
    handle: LinkedFileHandle;
    name: string;
    lastModified: number;
  } | null>(null);
  const [linkedFileChanged, setLinkedFileChanged] = useState(false);
  const [linkedFileDirty, setLinkedFileDirty] = useState(false);
  const [linkedFileError, setLinkedFileError] = useState<string | null>(null);
  const lastSavedJsonRef = useRef<string | null>(null);
  const [draggingCatalogType, setDraggingCatalogType] = useState<WidgetType | null>(null);
  const [previousThemeBeforeAlert, setPreviousThemeBeforeAlert] = useState<LcarsThemeId>('classic');

  // Copy/paste buffer (§4.3): clipboard text plus an in-memory fallback
  // for browsers that block clipboard access.
  const clipboardRef = useRef<LcarsWidget[] | null>(null);

  const theme = resolveTheme(doc.config);

  // Persist the whole store automatically (migration included).
  useEffect(() => {
    saveLayoutStore(store);
  }, [store]);

  const triggerTone = useCallback(
    (tone: LcarsTone) => {
      playLcarsTone(tone, soundEnabled);
    },
    [soundEnabled]
  );

  const updateDoc = useCallback(
    (updater: (prev: LayoutDocument) => LayoutDocument, recordHistory = true) => {
      setWorkspace((ws) => {
        const prevDoc = ws.store.layouts[ws.store.activeName];
        const nextDoc = updater(prevDoc);
        return {
          store: {
            ...ws.store,
            layouts: { ...ws.store.layouts, [ws.store.activeName]: nextDoc },
          },
          past: recordHistory ? [...ws.past.slice(-39), prevDoc] : ws.past,
          future: recordHistory ? [] : ws.future,
        };
      });
    },
    [],
  );

  const commitDocument = useCallback(
    (next: LayoutDocument, recordHistory = true) => {
      updateDoc(() => next, recordHistory);
    },
    [updateDoc],
  );

  const handleUndo = useCallback(() => {
    setWorkspace((ws) => {
      if (ws.past.length === 0) return ws;
      const current = ws.store.layouts[ws.store.activeName];
      const previous = ws.past[ws.past.length - 1];
      return {
        store: {
          ...ws.store,
          layouts: { ...ws.store.layouts, [ws.store.activeName]: previous },
        },
        past: ws.past.slice(0, -1),
        future: [current, ...ws.future.slice(0, 39)],
      };
    });
  }, []);

  const handleRedo = useCallback(() => {
    setWorkspace((ws) => {
      if (ws.future.length === 0) return ws;
      const current = ws.store.layouts[ws.store.activeName];
      const next = ws.future[0];
      return {
        store: {
          ...ws.store,
          layouts: { ...ws.store.layouts, [ws.store.activeName]: next },
        },
        past: [...ws.past.slice(-39), current],
        future: ws.future.slice(1),
      };
    });
  }, []);

  const handleUpdateConfig = useCallback(
    (patch: Partial<CanvasConfig>) => {
      updateDoc((prev) => ({
        ...prev,
        config: { ...prev.config, ...patch },
      }));
    },
    [updateDoc],
  );

  const handleUpdateWidget = useCallback(
    (id: string, patch: Partial<LcarsWidget>, recordHistory = true) => {
      updateDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          if (w.id !== id) return w;
          const merged = { ...w, ...patch };
          return mergeRect(merged, clampRect(merged, prev.config));
        });
        return { ...prev, widgets: nextWidgets };
      }, recordHistory);
    },
    [updateDoc],
  );

  /** Apply one patch to several widgets in a single history entry (§4.3). */
  const handleUpdateWidgets = useCallback(
    (ids: string[], patch: Partial<LcarsWidget>, recordHistory = true) => {
      updateDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          if (!ids.includes(w.id)) return w;
          const merged = { ...w, ...patch };
          return mergeRect(merged, clampRect(merged, prev.config));
        });
        return { ...prev, widgets: nextWidgets };
      }, recordHistory);
    },
    [updateDoc],
  );

  /** Move several widgets by the same delta, in sub-grid eighth-steps,
   *  skipping locked ones (§4.3). Each widget keeps its own sub-grid
   *  placement — the whole group shifts by the same eighths. */
  const handleMoveWidgets = useCallback(
    (ids: string[], dColEighths: number, dRowEighths: number) => {
      if (dColEighths === 0 && dRowEighths === 0) return;
      updateDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          if (!ids.includes(w.id) || w.locked) return w;
          return mergeRect(
            w,
            clampRect(shiftRectEighths(w, dColEighths, dRowEighths), prev.config),
          );
        });
        return { ...prev, widgets: nextWidgets };
      });
    },
    [updateDoc],
  );

  const handleAlignWidgets = useCallback(
    (mode: AlignMode) => {
      const rects = alignRects(doc.widgets, selectedIds, mode, doc.config);
      if (rects.size === 0) return;
      updateDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          const r = rects.get(w.id);
          return r ? { ...w, ...r } : w;
        });
        return { ...prev, widgets: nextWidgets };
      });
      triggerTone('tick');
    },
    [doc, selectedIds, updateDoc, triggerTone],
  );

  const handleDistributeWidgets = useCallback(
    (axis: DistributeAxis) => {
      const rects = distributeRects(doc.widgets, selectedIds, axis, doc.config);
      if (rects.size === 0) return;
      updateDoc((prev) => {
        const nextWidgets = prev.widgets.map((w) => {
          const r = rects.get(w.id);
          return r ? { ...w, ...r } : w;
        });
        return { ...prev, widgets: nextWidgets };
      });
      triggerTone('tick');
    },
    [doc, selectedIds, updateDoc, triggerTone],
  );

  /** Z-order (§4.3): paint order is the widgets array order. */
  const handleReorderWidget = useCallback(
    (id: string, direction: 'forward' | 'backward' | 'front' | 'back') => {
      const idx = doc.widgets.findIndex((w) => w.id === id);
      if (idx < 0) return;
      const widgets = [...doc.widgets];
      const [item] = widgets.splice(idx, 1);
      if (direction === 'forward') widgets.splice(Math.min(widgets.length, idx + 1), 0, item);
      else if (direction === 'backward') widgets.splice(Math.max(0, idx - 1), 0, item);
      else if (direction === 'front') widgets.push(item);
      else widgets.unshift(item);
      commitDocument({ ...doc, widgets });
      triggerTone('tick');
    },
    [doc, commitDocument, triggerTone]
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
      setSelectedIds([id]);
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

  /** Duplicate-with-offset (§4.3): one cell down-right when free, else the first open slot.
   *  Duplicating a group clones the frame and every child with it,
   *  remapping flow-line endpoints inside the clone (Phase 3). */
  const handleDuplicateWidget = useCallback(
    (id: string) => {
      const source = doc.widgets.find((w) => w.id === id);
      if (!source) return;
      if (source.type === 'group') {
        const { clones, newGroupId } = duplicateGroupWidgets(
          source,
          doc.widgets,
          doc.config,
        );
        commitDocument({
          ...doc,
          widgets: [...doc.widgets, ...clones],
        });
        setSelectedIds([newGroupId]);
        triggerTone('confirm');
        return;
      }
      const slot = duplicateOffsetSlot(doc.widgets, source, doc.config);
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
      setSelectedIds([newId]);
      triggerTone('confirm');
    },
    [doc, commitDocument, triggerTone]
  );

  const handleDuplicateWidgets = useCallback(
    (ids: string[]) => {
      let nextDoc = doc;
      const newIds: string[] = [];
      // Children of a group duplicated in this same call are cloned
      // with the group — duplicating them again would fork the
      // membership, leaving two groups pointing at different copies.
      const skipAsGroupChild = new Set<string>();
      for (const id of ids) {
        if (skipAsGroupChild.has(id)) continue;
        const source = nextDoc.widgets.find((w) => w.id === id);
        if (!source) continue;
        if (source.type === 'group') {
          const { clones, newGroupId } = duplicateGroupWidgets(
            source,
            nextDoc.widgets,
            nextDoc.config,
          );
          for (const cid of source.groupChildren ?? []) skipAsGroupChild.add(cid);
          nextDoc = { ...nextDoc, widgets: [...nextDoc.widgets, ...clones] };
          newIds.push(newGroupId);
          continue;
        }
        const slot = duplicateOffsetSlot(nextDoc.widgets, source, nextDoc.config);
        const newId = createWidgetId(source.type);
        const clone: LcarsWidget = {
          ...JSON.parse(JSON.stringify(source)),
          id: newId,
          col: slot.col,
          row: slot.row,
        };
        nextDoc = { ...nextDoc, widgets: [...nextDoc.widgets, clone] };
        newIds.push(newId);
      }
      if (newIds.length === 0) return;
      commitDocument(nextDoc);
      setSelectedIds(newIds);
      triggerTone('confirm');
    },
    [doc, commitDocument, triggerTone]
  );

  const handleDeleteWidgets = useCallback(
    (ids: string[]) => {
      if (ids.length === 0) return;
      // Deleting a group deletes the frame only — its children stay on
      // the canvas at their current positions (Ungroup does the same
      // without deleting). Deleting a child also drops it from its
      // parent's child list, so no group is left pointing at a
      // missing widget.
      const nextWidgets = doc.widgets
        .filter((w) => !ids.includes(w.id))
        .map((w) =>
          w.type === 'group' && w.groupChildren
            ? {
                ...w,
                groupChildren: w.groupChildren.filter((cid) => !ids.includes(cid)),
              }
            : w,
        );
      commitDocument({
        ...doc,
        widgets: nextWidgets,
      });
      setSelectedIds((cur) => cur.filter((id) => !ids.includes(id)));
      triggerTone('tick');
    },
    [doc, commitDocument, triggerTone]
  );

  /** Group the selection (mini-plan Phase 3): a new group widget whose
   *  children are the selected widgets. The Inspector disables the
   *  button when the selection can't group, so the guard here is a
   *  backstop for the Ctrl+G shortcut. */
  const handleGroupWidgets = useCallback(
    (ids: string[]) => {
      const check = canGroupSelection(doc.widgets, ids);
      if (!check.ok) return;
      const id = createWidgetId('group');
      const group = createGroupWidget(id, 'GROUP', ids, doc.widgets, doc.config);
      commitDocument({
        ...doc,
        widgets: [...doc.widgets, group],
      });
      setSelectedIds([id]);
      triggerTone('confirm');
    },
    [doc, commitDocument, triggerTone]
  );

  /** Ungroup: the frame goes away, the children stay exactly where
   *  they are — then they are the selection, so they can be regrouped
   *  or moved on. */
  const handleUngroupWidget = useCallback(
    (id: string) => {
      const group = doc.widgets.find((w) => w.id === id);
      if (!group || group.type !== 'group') return;
      const children = [...(group.groupChildren ?? [])].filter((cid) =>
        doc.widgets.some((w) => w.id === cid),
      );
      commitDocument({
        ...doc,
        widgets: doc.widgets.filter((w) => w.id !== id),
      });
      setSelectedIds(children);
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
    setSelectedIds([]);
  }, [doc, commitDocument]);

  /** Copy the selection as JSON (§4.3) — clipboard plus in-memory fallback. */
  const handleCopyWidgets = useCallback(
    async (ids: string[]) => {
      const widgets = doc.widgets.filter((w) => ids.includes(w.id));
      if (widgets.length === 0) return;
      clipboardRef.current = JSON.parse(JSON.stringify(widgets));
      try {
        await navigator.clipboard.writeText(
          JSON.stringify({ lcarsWidgets: widgets }, null, 2),
        );
      } catch {
        // Clipboard blocked — the in-memory buffer still pastes.
      }
      triggerTone('tick');
    },
    [doc, triggerTone]
  );

  /** Paste copied widgets, offset as a group into the first open slot. */
  const handlePasteWidgets = useCallback(async () => {
    let widgets: LcarsWidget[] | null = clipboardRef.current;
    if (!widgets) {
      try {
        const text = await navigator.clipboard.readText();
        const parsed: unknown = JSON.parse(text);
        if (
          parsed &&
          typeof parsed === 'object' &&
          Array.isArray((parsed as { lcarsWidgets?: unknown }).lcarsWidgets)
        ) {
          widgets = (parsed as { lcarsWidgets: LcarsWidget[] }).lcarsWidgets;
        }
      } catch {
        widgets = null;
      }
    }
    if (!widgets || widgets.length === 0) return;
    const idMap = new Map<string, string>();
    const clones: LcarsWidget[] = widgets.map((w) => {
      const newId = createWidgetId(w.type);
      idMap.set(w.id, newId);
      return {
        ...JSON.parse(JSON.stringify(w)),
        id: newId,
      };
    });
    // A pasted group's children point at the pasted clones, not the
    // originals (Phase 3) — children that were not in the pasted set
    // are dropped from the group.
    const remapped = remapPastedGroupChildren(clones, idMap);
    const minCol = Math.min(...remapped.map((w) => w.col));
    const minRow = Math.min(...remapped.map((w) => w.row));
    const spanCol = Math.max(...remapped.map((w) => w.col + w.colSpan - 1)) - minCol + 1;
    const spanRow = Math.max(...remapped.map((w) => w.row + w.rowSpan - 1)) - minRow + 1;
    const slot = findOpenSlot(doc.widgets, spanCol, spanRow, doc.config);
    const placed = remapped.map((w) => ({
      ...w,
      col: slot.col + (w.col - minCol),
      row: slot.row + (w.row - minRow),
    }));
    commitDocument({
      ...doc,
      widgets: [...doc.widgets, ...placed],
    });
    setSelectedIds(placed.map((w) => w.id));
    triggerTone('confirm');
  }, [doc, commitDocument, triggerTone]);

  const handleTriggerRedAlert = useCallback(() => {
    if (doc.config.themeId === 'red-alert') {
      updateDoc(
        (prev) => ({
          ...prev,
          config: { ...prev.config, themeId: previousThemeBeforeAlert },
        }),
        false,
      );
    } else {
      setPreviousThemeBeforeAlert(doc.config.themeId as LcarsThemeId);
      updateDoc(
        (prev) => ({
          ...prev,
          config: { ...prev.config, themeId: 'red-alert' },
        }),
        false,
      );
    }
  }, [doc.config.themeId, previousThemeBeforeAlert, updateDoc]);

  // --- Named layouts (§4.4) -------------------------------------------------

  const handleSwitchLayout = useCallback((name: string) => {
    setWorkspace((ws) => ({
      store: ws.store.layouts[name] ? { ...ws.store, activeName: name } : ws.store,
      past: [],
      future: [],
    }));
    setSelectedIds([]);
  }, []);

  const handleCreateLayout = useCallback((name: string) => {
    setWorkspace((ws) => ({
      store: createLayout(ws.store, name, ws.store.layouts[ws.store.activeName]),
      past: [],
      future: [],
    }));
    setSelectedIds([]);
  }, []);

  const handleRenameLayout = useCallback((oldName: string, newName: string) => {
    setWorkspace((ws) => ({
      ...ws,
      store: renameLayout(ws.store, oldName, newName),
    }));
  }, []);

  const handleDuplicateLayout = useCallback((name: string) => {
    setWorkspace((ws) => ({
      store: duplicateLayout(ws.store, name),
      past: [],
      future: [],
    }));
    setSelectedIds([]);
  }, []);

  const handleDeleteLayout = useCallback((name: string) => {
    setWorkspace((ws) => ({
      store: deleteLayout(ws.store, name),
      past: [],
      future: [],
    }));
    setSelectedIds([]);
  }, []);

  const handleLoadLayoutDocument = useCallback((name: string, loaded: LayoutDocument) => {
    setWorkspace((ws) => ({
      store: createLayout(ws.store, name, loaded),
      past: [],
      future: [],
    }));
    setSelectedIds([]);
  }, []);

  // --- Linked file (§7.3, Phase 5) -----------------------------------------
  // The link belongs to the active layout: switching layouts drops it
  // (the file itself is untouched on disk).

  useEffect(() => {
    setLinkedFile(null);
    setLinkedFileChanged(false);
    setLinkedFileDirty(false);
    setLinkedFileError(null);
    lastSavedJsonRef.current = null;
  }, [store.activeName]);

  // Dirty tracking: the document differs from what the linked file holds.
  useEffect(() => {
    if (!linkedFile || lastSavedJsonRef.current === null) {
      setLinkedFileDirty(false);
      return;
    }
    setLinkedFileDirty(serializeLayout(doc) !== lastSavedJsonRef.current);
  }, [doc, linkedFile]);

  // Watch polling: ~1 s while the tab is focused. `FileSystemObserver`
  // is still experimental, so polling `getFile().lastModified` is the
  // mechanism the plan specifies. Never auto-reloads — the user may have
  // unsaved edits, so an external change only raises the banner.
  useEffect(() => {
    if (!linkedFile) return;
    const timer = window.setInterval(() => {
      if (document.hidden) return;
      void linkedFile.handle
        .getFile()
        .then((file) => {
          if (hasExternalChange(linkedFile.lastModified, file.lastModified)) {
            setLinkedFileChanged(true);
          }
        })
        .catch(() => {
          setLinkedFileError(
            `Could not read the linked file "${linkedFile.name}" — it may have been moved or deleted.`,
          );
          setLinkedFile(null);
        });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [linkedFile]);

  const handleLinkFile = useCallback(async () => {
    try {
      const picked = await pickLayoutFile();
      if (!picked) return; // picker unavailable or user cancelled
      const text = await picked.file.text();
      const loaded = parseLayoutFileText(text);
      commitDocument(loaded);
      setSelectedIds([]);
      lastSavedJsonRef.current = text;
      setLinkedFile({
        handle: picked.handle,
        name: picked.handle.name,
        lastModified: picked.file.lastModified,
      });
      setLinkedFileChanged(false);
      setLinkedFileError(null);
      triggerTone('confirm');
    } catch (err) {
      if (err instanceof LayoutImportError) {
        setLinkedFileError(
          `Invalid layout file: ${err.issues.slice(0, 3).join('; ')}`,
        );
      } else {
        setLinkedFileError('Could not open that file as a layout.');
      }
    }
  }, [commitDocument, triggerTone]);

  const handleSaveLinkedFile = useCallback(async () => {
    if (!linkedFile) return;
    try {
      const text = serializeLayout(doc);
      const lastModified = await writeLinkedFile(linkedFile.handle, text);
      lastSavedJsonRef.current = text;
      setLinkedFile({ ...linkedFile, lastModified });
      setLinkedFileDirty(false);
      setLinkedFileError(null);
      triggerTone('confirm');
    } catch {
      setLinkedFileError(`Could not write to "${linkedFile.name}".`);
    }
  }, [linkedFile, doc, triggerTone]);

  const handleReloadLinkedFile = useCallback(async () => {
    if (!linkedFile) return;
    try {
      const { text, lastModified } = await readLinkedFile(linkedFile.handle);
      const loaded = parseLayoutFileText(text);
      commitDocument(loaded);
      setSelectedIds([]);
      lastSavedJsonRef.current = text;
      setLinkedFile({ ...linkedFile, lastModified });
      setLinkedFileChanged(false);
      setLinkedFileError(null);
      triggerTone('confirm');
    } catch (err) {
      if (err instanceof LayoutImportError) {
        setLinkedFileError(
          `The file on disk is no longer a valid layout: ${err.issues.slice(0, 3).join('; ')}`,
        );
      } else {
        setLinkedFileError(`Could not read "${linkedFile.name}".`);
      }
    }
  }, [linkedFile, commitDocument, triggerTone]);

  const handleUnlinkFile = useCallback(() => {
    setLinkedFile(null);
    setLinkedFileChanged(false);
    setLinkedFileDirty(false);
    setLinkedFileError(null);
    lastSavedJsonRef.current = null;
  }, []);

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
      if (mod && e.key.toLowerCase() === 'c' && selectedIds.length > 0 && !isPreview) {
        e.preventDefault();
        void handleCopyWidgets(selectedIds);
        return;
      }
      if (mod && e.key.toLowerCase() === 'v' && !isPreview) {
        e.preventDefault();
        void handlePasteWidgets();
        return;
      }
      if (mod && e.key.toLowerCase() === 'a' && !isPreview) {
        e.preventDefault();
        setSelectedIds(doc.widgets.map((w) => w.id));
        return;
      }
      if (mod && e.key.toLowerCase() === 'd' && selectedIds.length > 0 && !isPreview) {
        e.preventDefault();
        handleDuplicateWidgets(selectedIds);
        return;
      }
      if (mod && e.key.toLowerCase() === 'g' && selectedIds.length > 1 && !isPreview) {
        // Group the selection (mini-plan Phase 3). The handler itself
        // refuses selections that can't group (a group, or an
        // already-grouped widget), so this is a no-op there.
        e.preventDefault();
        handleGroupWidgets(selectedIds);
        return;
      }
      if ((e.key === 'Delete' || e.key === 'Backspace') && selectedIds.length > 0 && !isPreview) {
        e.preventDefault();
        handleDeleteWidgets(selectedIds);
        return;
      }
      if (e.key === 'Escape') {
        setSelectedIds([]);
        return;
      }

      if (selectedWidgets.length > 0 && !isPreview) {
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleMoveWidgets(selectedIds, -1, 0);
        } else if (e.key === 'ArrowRight') {
          e.preventDefault();
          handleMoveWidgets(selectedIds, 1, 0);
        } else if (e.key === 'ArrowUp') {
          e.preventDefault();
          handleMoveWidgets(selectedIds, 0, -1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          handleMoveWidgets(selectedIds, 0, 1);
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    selectedIds,
    selectedWidgets,
    isPreview,
    handleUndo,
    handleRedo,
    handleDuplicateWidgets,
    handleDeleteWidgets,
    handleGroupWidgets,
    handleCopyWidgets,
    handlePasteWidgets,
    handleMoveWidgets,
    doc,
  ]);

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
            onClick={() => setShowLayouts(true)}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 inline-flex items-center gap-1.5"
          >
            <Save className="w-3.5 h-3.5 text-neutral-400" />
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
                      onClick={() => void handleSaveLinkedFile()}
                      title="Write the current layout back to the linked file"
                      className="px-2 py-0.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 whitespace-nowrap"
                    >
                      Save to file
                    </button>
                  )}
                </>
              )}
              {selectedIds.length > 1 && (
                <>
                  <span className="text-neutral-600" aria-hidden="true">
                    ·
                  </span>
                  <span className="text-xs text-[#FF9900] tabular-nums whitespace-nowrap">
                    {selectedIds.length} selected
                  </span>
                </>
              )}
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {/* Align / distribute (§4.3) — visible with a multi-selection */}
              {!isPreview && selectedIds.length >= 2 && (
                <>
                  <div className="flex items-center gap-0.5" role="toolbar" aria-label="Align and distribute">
                    <button type="button" title="Align left" onClick={() => handleAlignWidgets('left')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignStartVertical className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Align centre horizontally" onClick={() => handleAlignWidgets('center-x')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignCenterVertical className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Align right" onClick={() => handleAlignWidgets('right')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignEndVertical className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Align top" onClick={() => handleAlignWidgets('top')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignStartHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Align middle vertically" onClick={() => handleAlignWidgets('middle')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignCenterHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Align bottom" onClick={() => handleAlignWidgets('bottom')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignEndHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Distribute horizontally (equal spacing)" onClick={() => handleDistributeWidgets('horizontal')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
                      <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                    </button>
                    <button type="button" title="Distribute vertically (equal spacing)" onClick={() => handleDistributeWidgets('vertical')} className="p-1.5 rounded-md text-neutral-300 hover:bg-[#1E222E] transition-colors">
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
                    handleUpdateConfig({ themeId: e.target.value as LcarsThemeId | 'custom' });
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
                  {doc.config.customTheme && (
                    <option value="custom">{doc.config.customTheme.name}</option>
                  )}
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

              {/* Snap-to-grid Toggle (§4.3, on by default) */}
              {!isPreview && (
                <button
                  type="button"
                  onClick={() => handleUpdateConfig({ snapToGrid: !snapOn })}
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

              <div className="w-px h-4 bg-[#262B38]" />

              {/* Live data (§5.2, Phase 6): source settings, preview
                  source switch, and connection status chip. */}
              <button
                type="button"
                onClick={() => setShowDataSources(true)}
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
                        onClick={() => setDataSources((d) => ({ ...d, mode }))}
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
            onSwitchLayout={handleSwitchLayout}
            onCreateLayout={handleCreateLayout}
            onRenameLayout={handleRenameLayout}
            onDuplicateLayout={handleDuplicateLayout}
            onDeleteLayout={handleDeleteLayout}
            onLoadLayoutDocument={handleLoadLayoutDocument}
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
