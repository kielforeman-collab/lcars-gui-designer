import type { LayoutDocument } from '../types/lcars';
import { serializeLayout } from './fileSync';

/**
 * Explicit-save state for the Studio toolbar Save button.
 *
 * The layout store autosaves to localStorage on every change, so an
 * explicit Save is a checkpoint: it persists the store on demand and,
 * when a file is linked, writes the layout back to that file. "Dirty"
 * means the document differs from the last explicit-save snapshot —
 * undoing back to the saved state reads clean again.
 */

/** Snapshot string an explicit save records for later dirty comparison. */
export function savedSnapshot(doc: LayoutDocument): string {
  return serializeLayout(doc);
}

/** True when the document differs from the last explicit-save snapshot. */
export function hasUnsavedChanges(
  snapshot: string | null,
  doc: LayoutDocument,
): boolean {
  if (snapshot === null) return false;
  return serializeLayout(doc) !== snapshot;
}

/**
 * Warning shown before an action that drops the linked file (switching,
 * creating, duplicating, deleting, or loading a layout) while the file
 * on disk is stale. Only linked-file edits can actually be lost this
 * way; the localStorage store autosaves everything else.
 */
export function discardLinkedChangesMessage(fileName: string): string {
  return `"${fileName}" has unsaved changes that have not been written to disk. Continue and discard them?`;
}
