import { useEffect } from 'react';
import type { LcarsWidget, LayoutDocument } from '../types/lcars';

interface UseKeyboardShortcutsOptions {
  doc: LayoutDocument;
  selectedIds: string[];
  selectedWidgets: LcarsWidget[];
  isPreview: boolean;
  setSelectedIds: (ids: string[]) => void;
  handleUndo: () => void;
  handleRedo: () => void;
  handleDuplicateWidgets: (ids: string[]) => void;
  handleDeleteWidgets: (ids: string[]) => void;
  handleGroupWidgets: (ids: string[]) => void;
  handleCopyWidgets: (ids: string[]) => Promise<void>;
  handlePasteWidgets: () => Promise<void>;
  handleMoveWidgets: (ids: string[], dColEighths: number, dRowEighths: number) => void;
}

/**
 * Global keyboard shortcuts for the Studio editor (Undo/Redo, Copy/Paste,
 * Select All, Duplicate, Group, Delete, Escape, and 1/8-cell Arrow nudge).
 */
export function useKeyboardShortcuts({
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
}: UseKeyboardShortcutsOptions): void {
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
    setSelectedIds,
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
}
