import * as fs from 'node:fs';
import * as path from 'node:path';
import { LAYOUT_TEMPLATES } from '../../src/data/templates';
import type { LayoutDocument } from '../../src/types/lcars';
import {
  LayoutImportError,
  parseLayoutDocument,
  parseLayoutJson,
} from '../../src/utils/layoutSchema';
import { layoutFileName } from '../../src/utils/layoutStore';

/**
 * File-backed layout store for the MCP server (§7.3).
 *
 * The server is a stdio child process of the user's AI client; it can only
 * touch files inside the configured layouts folder. It holds one active
 * layout document in memory and persists it to `<active>.lcars.json` on
 * every successful mutation. The Studio (if open on the same file) picks
 * the change up through its file-watch polling; the server likewise
 * re-reads the file when its mtime moves, so Studio edits flow back.
 *
 * Safety (§7.4):
 * - All file access is confined to the layouts folder (names, never
 *   paths — `..` and absolute paths are rejected).
 * - Every mutation re-validates the whole document against the v2 schema
 *   before anything is written; a rejected write leaves the document
 *   untouched.
 * - Destructive operations (import, apply-template, remove-widget) write
 *   a `.bak` of the previous on-disk state first.
 */

export const DEFAULT_ACTIVE_FILE = 'current.lcars.json';
export const LAYOUTS_DIR_ENV = 'LCARS_LAYOUTS_DIR';

export function resolveLayoutsDir(cliArg?: string): string {
  const raw = cliArg ?? process.env[LAYOUTS_DIR_ENV] ?? './layouts';
  return path.resolve(raw);
}

/** A file name inside the layouts folder — no paths, no traversal. */
export function sanitizeLayoutFileName(name: string): string {
  const trimmed = name.trim();
  // Reject anything that is not a bare file name before basename() gets
  // a chance to silently strip a traversal (path.basename('../x') === 'x').
  if (
    !trimmed ||
    trimmed.startsWith('.') ||
    trimmed.includes('/') ||
    trimmed.includes('\\') ||
    trimmed !== path.basename(trimmed) ||
    !trimmed.endsWith('.lcars.json')
  ) {
    throw new Error(
      `Invalid layout file name "${name}": expected a ".lcars.json" file name inside the layouts folder.`,
    );
  }
  return trimmed;
}

export interface LayoutSummary {
  file: string;
  title: string;
  widgetCount: number;
  themeId: string;
  columns: number;
  rows: number;
}

export function summarizeLayout(file: string, doc: LayoutDocument): LayoutSummary {
  return {
    file,
    title: doc.config.title,
    widgetCount: doc.widgets.length,
    themeId: doc.config.themeId,
    columns: doc.config.columns,
    rows: doc.config.rows,
  };
}

export class LayoutFileStore {
  readonly dir: string;
  private activeFile: string;
  private doc: LayoutDocument;
  /** mtime of the active file as last loaded/saved by this process. */
  private lastMtimeMs = 0;

  constructor(dir: string) {
    this.dir = dir;
    fs.mkdirSync(dir, { recursive: true });
    this.activeFile = DEFAULT_ACTIVE_FILE;
    const activePath = this.activePath();
    if (fs.existsSync(activePath)) {
      this.doc = this.readFile(this.activeFile);
    } else {
      // First run: seed the folder from the first built-in template so
      // the server always has a layout open. The Studio can open the
      // same file and watch it.
      this.doc = JSON.parse(
        JSON.stringify(LAYOUT_TEMPLATES[0].document),
      ) as LayoutDocument;
      this.writeFile(this.activeFile, this.doc);
    }
    this.lastMtimeMs = this.statMtimeMs(activePath);
  }

  get activeFileName(): string {
    return this.activeFile;
  }

  get layout(): LayoutDocument {
    return this.doc;
  }

  get summary(): LayoutSummary {
    return summarizeLayout(this.activeFile, this.doc);
  }

  activePath(): string {
    return path.join(this.dir, this.activeFile);
  }

  /** `.lcars.json` files in the layouts folder, sorted. */
  listFiles(): string[] {
    return fs
      .readdirSync(this.dir)
      .filter((f) => f.endsWith('.lcars.json'))
      .sort();
  }

  /** Switch the active layout to another file in the folder. */
  open(fileName: string): LayoutDocument {
    const safe = sanitizeLayoutFileName(fileName);
    const doc = this.readFile(safe);
    this.activeFile = safe;
    this.doc = doc;
    this.lastMtimeMs = this.statMtimeMs(this.activePath());
    return this.doc;
  }

  /**
   * Re-read the active file when something else (the Studio) changed it
   * on disk. Called at the start of every tool call. Throws a named error
   * when the on-disk file no longer parses — the in-memory document is
   * kept, so nothing is lost.
   */
  syncFromDisk(): { reloaded: boolean } {
    const p = this.activePath();
    if (!fs.existsSync(p)) return { reloaded: false };
    const mtime = this.statMtimeMs(p);
    if (mtime === this.lastMtimeMs) return { reloaded: false };
    try {
      this.doc = this.readFile(this.activeFile);
    } catch (err) {
      throw new Error(
        `The layout file "${this.activeFile}" changed on disk but no longer parses: ${
          err instanceof Error ? err.message : 'invalid layout'
        }. The server kept the last good document in memory; fix the file or re-import it.`,
      );
    }
    this.lastMtimeMs = mtime;
    return { reloaded: true };
  }

  /**
   * Apply a mutation to a cloned document, re-validate the whole thing
   * against the v2 schema, and only then persist it. A rejected mutation
   * leaves the document (in memory and on disk) untouched.
   */
  apply(
    mutate: (doc: LayoutDocument) => void,
    options: { destructive?: boolean } = {},
  ): LayoutDocument {
    const next = JSON.parse(JSON.stringify(this.doc)) as LayoutDocument;
    mutate(next);
    const validated = parseLayoutDocument(next);
    if (options.destructive) this.backup();
    this.writeFile(this.activeFile, validated);
    this.doc = validated;
    return this.doc;
  }

  /** Replace the whole document (import / template). Destructive: backs up first. */
  replace(doc: LayoutDocument): LayoutDocument {
    const validated = parseLayoutDocument(
      JSON.parse(JSON.stringify(doc)) as unknown,
    );
    this.backup();
    this.writeFile(this.activeFile, validated);
    this.doc = validated;
    return this.doc;
  }

  /** Write `<file>.bak` with the current on-disk content (or the in-memory doc). */
  backup(): void {
    const p = this.activePath();
    const bakPath = `${p}.bak`;
    try {
      if (fs.existsSync(p)) {
        fs.copyFileSync(p, bakPath);
        return;
      }
    } catch {
      // Fall through to writing the in-memory document.
    }
    fs.writeFileSync(bakPath, JSON.stringify(this.doc, null, 2), 'utf8');
  }

  private statMtimeMs(p: string): number {
    try {
      return fs.statSync(p).mtimeMs;
    } catch {
      return 0;
    }
  }

  private readFile(fileName: string): LayoutDocument {
    const p = path.join(this.dir, fileName);
    let raw: string;
    try {
      raw = fs.readFileSync(p, 'utf8');
    } catch {
      throw new Error(`Cannot read layout file "${fileName}".`);
    }
    try {
      return parseLayoutJson(raw);
    } catch (err) {
      if (err instanceof LayoutImportError) {
        throw new Error(
          `Invalid layout file "${fileName}": ${err.issues.join('; ')}`,
        );
      }
      throw err;
    }
  }

  private writeFile(fileName: string, doc: LayoutDocument): void {
    const p = path.join(this.dir, fileName);
    fs.writeFileSync(p, JSON.stringify(doc, null, 2), 'utf8');
    this.lastMtimeMs = this.statMtimeMs(p);
  }
}

/** Default file name for a document, for tools that create a new file. */
export function defaultFileNameFor(doc: LayoutDocument): string {
  return layoutFileName(doc);
}
