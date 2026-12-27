import { useCallback, useRef, type Dispatch, type SetStateAction } from 'react';
import { getCatalogItem } from '../data/catalog';
import type {
  CanvasConfig,
  LayoutDocument,
  LcarsThemeId,
  LcarsWidget,
  WidgetType,
} from '../types/lcars';
import {
  type AlignMode,
  type DistributeAxis,
  alignRects,
  clampRect,
  createWidgetId,
  distributeRects,
  duplicateOffsetSlot,
  findOpenSlot,
  mergeRect,
  shiftRectEighths,
} from '../utils/grid';
import {
  canGroupSelection,
  createGroupWidget,
  duplicateGroupWidgets,
  remapPastedGroupChildren,
} from '../utils/groups';
import { applyInverterModel } from '../utils/powerFlow';
import type { LcarsTone } from '../utils/sound';

interface UseWidgetActionsArgs {
  doc: LayoutDocument;
  selectedIds: string[];
  setSelectedIds: Dispatch<SetStateAction<string[]>>;
  updateDoc: (updater: (prev: LayoutDocument) => LayoutDocument, recordHistory?: boolean) => void;
  commitDocument: (next: LayoutDocument) => void;
  triggerTone: (tone: LcarsTone) => void;
  previousThemeBeforeAlert: LcarsThemeId;
  setPreviousThemeBeforeAlert: Dispatch<SetStateAction<LcarsThemeId>>;
}

export function useWidgetActions({
  doc,
  selectedIds,
  setSelectedIds,
  updateDoc,
  commitDocument,
  triggerTone,
  previousThemeBeforeAlert,
  setPreviousThemeBeforeAlert,
}: UseWidgetActionsArgs) {
  const clipboardRef = useRef<LcarsWidget[] | null>(null);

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
        const target = prev.widgets.find((w) => w.id === id);
        // Inverter model switch: resize connected solar strings to
        // the model's MPPT count in the same history entry.
        if (
          target?.type === 'power-node' &&
          target.powerNodeKind === 'inverter' &&
          patch.powerNodeModel != null &&
          patch.powerNodeModel !== target.powerNodeModel
        ) {
          return {
            ...prev,
            widgets: applyInverterModel(prev.widgets, id, patch.powerNodeModel),
          };
        }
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
    [doc, commitDocument, triggerTone],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
  );

  const handleQuickAdd = useCallback(
    (type: WidgetType) => {
      const catalog = getCatalogItem(type);
      const slot = findOpenSlot(
        doc.widgets,
        catalog.defaultColSpan,
        catalog.defaultRowSpan,
        doc.config,
      );
      handleDropNewWidget(type, slot.col, slot.row);
    },
    [doc.widgets, doc.config, handleDropNewWidget],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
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
    [doc, commitDocument, setSelectedIds, triggerTone],
  );

  const handleClearCanvas = useCallback(() => {
    if (doc.widgets.length === 0) return;
    commitDocument({
      ...doc,
      widgets: [],
    });
    setSelectedIds([]);
  }, [doc, commitDocument, setSelectedIds]);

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
    [doc, triggerTone],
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
  }, [doc, commitDocument, setSelectedIds, triggerTone]);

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
  }, [doc.config.themeId, previousThemeBeforeAlert, setPreviousThemeBeforeAlert, updateDoc]);

  return {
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
  };
}
