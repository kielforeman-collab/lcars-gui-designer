import type { LayoutDocument, LayoutStore } from '../types/lcars';
import { parseLayoutJson } from './layoutSchema';

/**
 * Named-layout store (Phase 4, §4.4). A versioned map of name → document
 * in localStorage, replacing the single `lcards_studio_layout_v1` key.
 *
 * - The store is the unit that persists; the editor holds the active
 *   layout's document. Switching layouts swaps the active document.
 * - The legacy single layout migrates automatically on first run: it
 *   becomes a layout named after its own title (or "My Layout").
 * - File save/load (`.lcars.json`) writes/reads the same document shape,
 *   so a layout can live in a repo next to the code that renders it —
 *   the bridge the MCP server (§7) and the OpenSolarPi workflow (§6)
 *   both stand on. Files keep hidden widgets: they are part of the
 *   document, only excluded from preview and HTML/YAML export.
 */

export const LAYOUT_STORE_KEY = 'lcards_studio_layouts_v2';
export const LEGACY_LAYOUT_KEY = 'lcards_studio_layout_v1';
export const LAYOUT_FILE_EXTENSION = '.lcars.json';

/** Minimal storage surface, so tests can pass a fake. */
export interface LayoutStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

function browserStorage(): LayoutStorage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Storage unavailable (private mode, SSR) — callers fall back.
  }
  return null;
}

/** A layout name with whitespace trimmed; empty names are rejected by callers. */
export function sanitizeLayoutName(name: string): string {
  return name.trim().replace(/\s+/g, ' ');
}

/** A name that does not collide with an existing layout ("Name", "Name 2", …). */
export function uniqueLayoutName(store: LayoutStore, base: string): string {
  const clean = sanitizeLayoutName(base) || 'Untitled Layout';
  if (!store.layouts[clean]) return clean;
  let n = 2;
  while (store.layouts[`${clean} ${n}`]) n += 1;
  return `${clean} ${n}`;
}

function isValidStoreShape(value: unknown): value is LayoutStore {
  if (typeof value !== 'object' || value === null) return false;
  const v = value as Record<string, unknown>;
  return (
    v.version === 2 &&
    typeof v.activeName === 'string' &&
    typeof v.layouts === 'object' &&
    v.layouts !== null
  );
}

/**
 * Read the legacy single-layout key and validate it. Returns null when
 * there is nothing to migrate (no key, or unparseable).
 */
export function readLegacyLayout(
  storage: LayoutStorage | null = browserStorage(),
): LayoutDocument | null {
  if (!storage) return null;
  const raw = storage.getItem(LEGACY_LAYOUT_KEY);
  if (!raw) return null;
  try {
    return parseLayoutJson(raw);
  } catch {
    return null;
  }
}

/**
 * Load the store. Falls back, in order: the v2 store (dropping any entry
 * that fails validation), the legacy single layout migrated in, then the
 * supplied fallback document as "My Layout".
 */
export function loadLayoutStore(
  fallback: LayoutDocument,
  storage: LayoutStorage | null = browserStorage(),
): LayoutStore {
  if (storage) {
    try {
      const raw = storage.getItem(LAYOUT_STORE_KEY);
      if (raw) {
        const parsed: unknown = JSON.parse(raw);
        if (isValidStoreShape(parsed)) {
          const layouts: Record<string, LayoutDocument> = {};
          for (const [name, doc] of Object.entries(parsed.layouts)) {
            try {
              layouts[name] = parseLayoutJson(JSON.stringify(doc));
            } catch {
              // Drop corrupt entries; the layout is gone, the store survives.
            }
          }
          const names = Object.keys(layouts);
          if (names.length > 0) {
            const activeName = names.includes(parsed.activeName)
              ? parsed.activeName
              : names[0];
            return { version: 2, activeName, layouts };
          }
        }
      }
    } catch {
      // Corrupt store JSON — fall through to migration / fallback.
    }
    const legacy = readLegacyLayout(storage);
    if (legacy) {
      const name = sanitizeLayoutName(legacy.config.title) || 'My Layout';
      const store: LayoutStore = {
        version: 2,
        activeName: name,
        layouts: { [name]: legacy },
      };
      saveLayoutStore(store, storage);
      storage.removeItem(LEGACY_LAYOUT_KEY);
      return store;
    }
  }
  return {
    version: 2,
    activeName: 'My Layout',
    layouts: { 'My Layout': fallback },
  };
}

/**
 * Persist the whole store. Returns true only when the write landed, so
 * explicit-save feedback never claims success on unavailable storage or
 * a quota error. Autosave callers may ignore the result.
 */
export function saveLayoutStore(
  store: LayoutStore,
  storage: LayoutStorage | null = browserStorage(),
): boolean {
  if (!storage) return false;
  try {
    storage.setItem(LAYOUT_STORE_KEY, JSON.stringify(store));
    return true;
  } catch {
    // Quota errors etc. — the in-memory store is still the source of truth.
    return false;
  }
}

/** Add a layout under a collision-free name and make it active. */
export function createLayout(
  store: LayoutStore,
  name: string,
  doc: LayoutDocument,
): LayoutStore {
  const clean = uniqueLayoutName(store, name);
  return {
    version: 2,
    activeName: clean,
    layouts: { ...store.layouts, [clean]: JSON.parse(JSON.stringify(doc)) },
  };
}

/** Rename a layout. Throws on an empty or already-taken new name. */
export function renameLayout(
  store: LayoutStore,
  oldName: string,
  newName: string,
): LayoutStore {
  const clean = sanitizeLayoutName(newName);
  if (!clean) throw new Error('Layout name cannot be empty.');
  if (clean !== oldName && store.layouts[clean]) {
    throw new Error(`A layout named "${clean}" already exists.`);
  }
  if (!store.layouts[oldName]) throw new Error(`No layout named "${oldName}".`);
  const layouts: Record<string, LayoutDocument> = {};
  for (const [name, doc] of Object.entries(store.layouts)) {
    layouts[name === oldName ? clean : name] = doc;
  }
  return {
    version: 2,
    activeName: store.activeName === oldName ? clean : store.activeName,
    layouts,
  };
}

/** Duplicate a layout under "<name> copy" (numbered if taken) and make it active. */
export function duplicateLayout(store: LayoutStore, name: string): LayoutStore {
  const doc = store.layouts[name];
  if (!doc) throw new Error(`No layout named "${name}".`);
  return createLayout(store, `${name} copy`, doc);
}

/**
 * Delete a layout. Refuses when it is the only one (the editor always
 * has a layout open). Deleting the active layout activates the first
 * remaining one.
 */
export function deleteLayout(store: LayoutStore, name: string): LayoutStore {
  const names = Object.keys(store.layouts);
  if (names.length <= 1) {
    throw new Error('Cannot delete the only layout.');
  }
  if (!store.layouts[name]) throw new Error(`No layout named "${name}".`);
  const layouts = { ...store.layouts };
  delete layouts[name];
  return {
    version: 2,
    activeName:
      store.activeName === name ? Object.keys(layouts)[0] : store.activeName,
    layouts,
  };
}

/** File name for a layout download, e.g. "power-flow-dashboard.lcars.json". */
export function layoutFileName(doc: LayoutDocument): string {
  const slug = doc.config.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return `${slug || 'lcars-layout'}${LAYOUT_FILE_EXTENSION}`;
}

/** Download the layout as a `.lcars.json` file (browser only). */
export function downloadLayoutFile(doc: LayoutDocument): void {
  const blob = new Blob([JSON.stringify(doc, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = window.document.createElement('a');
  a.href = url;
  a.download = layoutFileName(doc);
  a.click();
  URL.revokeObjectURL(url);
}

/** Parse a `.lcars.json` file's text. Throws LayoutImportError on bad input. */
export function parseLayoutFileText(raw: string): LayoutDocument {
  return parseLayoutJson(raw);
}
