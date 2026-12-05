import type { LayoutDocument } from '../types/lcars';
import { parseLayoutFileText } from './layoutStore';

/**
 * File sync for the MCP server (§7.3, Phase 5).
 *
 * The Studio is a static SPA whose state lives in localStorage; the MCP
 * server cannot reach into that. The bridge is the `.lcars.json` file:
 *
 * - The user opens a layout file with "Link File" (File System Access
 *   API, Chromium-only). The Studio keeps the file handle.
 * - While the tab is focused, the Studio polls `getFile().lastModified`
 *   about once a second (`FileSystemObserver` is still experimental, so
 *   polling is the honest mechanism). When the file changes on disk —
 *   because the MCP server wrote it — the Studio offers to reload
 *   instead of silently clobbering the user's edits.
 * - When the user edits in the Studio, nothing is written automatically;
 *   "Save to file" writes the current document back on explicit Save.
 *   (Auto-write on every edit would race the MCP server's writes.)
 *
 * Safari/Firefox have no File System Access API: there the modal falls
 * back to the existing download/upload flow (Load File / Download), with
 * no watch.
 */

// The File System Access API is not in this project's TS lib.dom, so the
// picker shape is declared here (Chromium-only; feature-detected at
// runtime via isFileSyncSupported()).
declare global {
  interface Window {
    showOpenFilePicker?: (options?: {
      types?: {
        description: string;
        accept: Record<string, string[]>;
      }[];
      excludeAcceptAllOption?: boolean;
      multiple?: boolean;
    }) => Promise<FileSystemFileHandle[]>;
  }
}

/** Minimal structural shape of a FileSystemFileHandle. */
export interface LinkedFileHandle {
  readonly name: string;
  getFile(): Promise<File>;
  createWritable(): Promise<FileSystemWritableFileStream>;
}

/** True when the browser can open a file and keep a handle to it. */
export function isFileSyncSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.showOpenFilePicker === 'function'
  );
}

/**
 * Ask the user to pick a `.lcars.json` file and keep its handle.
 * Returns null when the picker is unavailable or the user cancels.
 */
export async function pickLayoutFile(): Promise<{
  handle: LinkedFileHandle;
  file: File;
} | null> {
  if (!isFileSyncSupported()) return null;
  const picker = window.showOpenFilePicker;
  if (!picker) return null;
  const handles = await picker({
    types: [
      {
        description: 'LCARS layout',
        accept: { 'application/json': ['.lcars.json'] },
      },
    ],
    excludeAcceptAllOption: false,
    multiple: false,
  });
  const handle = handles[0] as unknown as LinkedFileHandle | undefined;
  if (!handle) return null;
  return { handle, file: await handle.getFile() };
}

/** Read a linked file's text and its last-modified stamp. */
export async function readLinkedFile(
  handle: LinkedFileHandle,
): Promise<{ text: string; lastModified: number }> {
  const file = await handle.getFile();
  return { text: await file.text(), lastModified: file.lastModified };
}

/** Write the layout back to a linked file; returns the new stamp. */
export async function writeLinkedFile(
  handle: LinkedFileHandle,
  text: string,
): Promise<number> {
  const writable = await handle.createWritable();
  await writable.write(text);
  await writable.close();
  return (await handle.getFile()).lastModified;
}

/** The on-disk text for a layout document (same shape as the download). */
export function serializeLayout(doc: LayoutDocument): string {
  return JSON.stringify(doc, null, 2);
}

/** Parse linked-file text into a validated v2 document. */
export function parseLinkedFileText(text: string): LayoutDocument {
  return parseLayoutFileText(text);
}

/** True when the file on disk is newer/different than the stamp we know. */
export function hasExternalChange(
  knownLastModified: number,
  currentLastModified: number,
): boolean {
  return currentLastModified !== knownLastModified;
}
