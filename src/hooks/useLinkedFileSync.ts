import { useCallback, useEffect, useRef, useState } from 'react';
import type { LayoutDocument } from '../types/lcars';
import {
  hasExternalChange,
  pickLayoutFile,
  readLinkedFile,
  serializeLayout,
  writeLinkedFile,
  type LinkedFileHandle,
} from '../utils/fileSync';
import { LayoutImportError } from '../utils/layoutSchema';
import { parseLayoutFileText } from '../utils/layoutStore';
import type { LcarsTone } from '../utils/sound';

interface UseLinkedFileSyncOptions {
  activeLayoutName: string;
  doc: LayoutDocument;
  commitDocument: (next: LayoutDocument, recordHistory?: boolean) => void;
  onClearSelection: () => void;
  triggerTone: (tone: LcarsTone) => void;
}

export interface LinkedFileState {
  handle: LinkedFileHandle;
  name: string;
  lastModified: number;
}

/**
 * File-backed layout sync (§7.3, Phase 5) using the File System Access API.
 * Polls `getFile().lastModified` on a ~1 s interval while the tab is focused
 * and never auto-reloads over unsaved user edits.
 */
export function useLinkedFileSync({
  activeLayoutName,
  doc,
  commitDocument,
  onClearSelection,
  triggerTone,
}: UseLinkedFileSyncOptions) {
  const [linkedFile, setLinkedFile] = useState<LinkedFileState | null>(null);
  const [linkedFileChanged, setLinkedFileChanged] = useState(false);
  const [linkedFileDirty, setLinkedFileDirty] = useState(false);
  const [linkedFileError, setLinkedFileError] = useState<string | null>(null);
  const lastSavedJsonRef = useRef<string | null>(null);
  const prevActiveNameRef = useRef(activeLayoutName);

  // The link belongs to the active layout: switching layouts drops it
  // (the file itself is untouched on disk).
  useEffect(() => {
    if (prevActiveNameRef.current === activeLayoutName) return;
    prevActiveNameRef.current = activeLayoutName;
    setLinkedFile(null);
    setLinkedFileChanged(false);
    setLinkedFileDirty(false);
    setLinkedFileError(null);
    lastSavedJsonRef.current = null;
  }, [activeLayoutName]);

  // Dirty tracking: the document differs from what the linked file holds.
  useEffect(() => {
    if (!linkedFile || lastSavedJsonRef.current === null) {
      setLinkedFileDirty(false);
      return;
    }
    setLinkedFileDirty(serializeLayout(doc) !== lastSavedJsonRef.current);
  }, [doc, linkedFile]);

  // Watch polling: ~1 s while the tab is focused.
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
      if (!picked) return;
      const text = await picked.file.text();
      const loaded = parseLayoutFileText(text);
      commitDocument(loaded);
      onClearSelection();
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
  }, [commitDocument, onClearSelection, triggerTone]);

  /** Write the document to the linked file; true only when it landed. */
  const handleSaveLinkedFile = useCallback(async (): Promise<boolean> => {
    if (!linkedFile) return false;
    try {
      const text = serializeLayout(doc);
      const lastModified = await writeLinkedFile(linkedFile.handle, text);
      lastSavedJsonRef.current = text;
      setLinkedFile({ ...linkedFile, lastModified });
      setLinkedFileDirty(false);
      setLinkedFileError(null);
      triggerTone('confirm');
      return true;
    } catch {
      setLinkedFileError(`Could not write to "${linkedFile.name}".`);
      return false;
    }
  }, [linkedFile, doc, triggerTone]);

  const handleReloadLinkedFile = useCallback(async () => {
    if (!linkedFile) return;
    try {
      const { text, lastModified } = await readLinkedFile(linkedFile.handle);
      const loaded = parseLayoutFileText(text);
      commitDocument(loaded);
      onClearSelection();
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
  }, [linkedFile, commitDocument, onClearSelection, triggerTone]);

  const handleUnlinkFile = useCallback(() => {
    setLinkedFile(null);
    setLinkedFileChanged(false);
    setLinkedFileDirty(false);
    setLinkedFileError(null);
    lastSavedJsonRef.current = null;
  }, []);

  return {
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
  };
}
