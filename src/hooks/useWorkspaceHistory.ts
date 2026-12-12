import { useCallback, useEffect, useState } from 'react';
import { LAYOUT_TEMPLATES } from '../data/templates';
import type { LayoutDocument, LayoutStore } from '../types/lcars';
import {
  createLayout,
  deleteLayout,
  duplicateLayout,
  loadLayoutStore,
  renameLayout,
  saveLayoutStore,
} from '../utils/layoutStore';

interface WorkspaceState {
  store: LayoutStore;
  past: LayoutDocument[];
  future: LayoutDocument[];
}

/**
 * Atomic named-layout store + undo/redo history hook.
 * Keeping `{ store, past, future }` in one state object guarantees that
 * document mutations and history updates stay pure under React 19 StrictMode.
 */
export function useWorkspaceHistory(onClearSelection: () => void) {
  const [workspace, setWorkspace] = useState<WorkspaceState>(() => ({
    store: loadLayoutStore(
      JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as LayoutDocument,
    ),
    past: [],
    future: [],
  }));

  const { store, past, future } = workspace;
  const doc: LayoutDocument =
    store.layouts[store.activeName] ?? Object.values(store.layouts)[0];

  useEffect(() => {
    saveLayoutStore(store);
  }, [store]);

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

  const handleSwitchLayout = useCallback(
    (name: string) => {
      setWorkspace((ws) => ({
        store: ws.store.layouts[name] ? { ...ws.store, activeName: name } : ws.store,
        past: [],
        future: [],
      }));
      onClearSelection();
    },
    [onClearSelection],
  );

  const handleCreateLayout = useCallback(
    (name: string) => {
      setWorkspace((ws) => ({
        store: createLayout(ws.store, name, ws.store.layouts[ws.store.activeName]),
        past: [],
        future: [],
      }));
      onClearSelection();
    },
    [onClearSelection],
  );

  const handleRenameLayout = useCallback((oldName: string, newName: string) => {
    setWorkspace((ws) => ({
      ...ws,
      store: renameLayout(ws.store, oldName, newName),
    }));
  }, []);

  const handleDuplicateLayout = useCallback(
    (name: string) => {
      setWorkspace((ws) => ({
        store: duplicateLayout(ws.store, name),
        past: [],
        future: [],
      }));
      onClearSelection();
    },
    [onClearSelection],
  );

  const handleDeleteLayout = useCallback(
    (name: string) => {
      setWorkspace((ws) => ({
        store: deleteLayout(ws.store, name),
        past: [],
        future: [],
      }));
      onClearSelection();
    },
    [onClearSelection],
  );

  /** Explicit save: persist the store now; true only when the write landed. */
  const saveStoreNow = useCallback((): boolean => saveLayoutStore(store), [store]);

  const handleLoadLayoutDocument = useCallback(
    (name: string, loaded: LayoutDocument) => {
      setWorkspace((ws) => ({
        store: createLayout(ws.store, name, loaded),
        past: [],
        future: [],
      }));
      onClearSelection();
    },
    [onClearSelection],
  );

  return {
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
  };
}
