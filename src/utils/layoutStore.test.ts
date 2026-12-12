import { describe, expect, it } from 'vitest';
import type { LayoutDocument, LayoutStore } from '../types/lcars';
import {
  LAYOUT_FILE_EXTENSION,
  createLayout,
  deleteLayout,
  duplicateLayout,
  layoutFileName,
  loadLayoutStore,
  readLegacyLayout,
  renameLayout,
  saveLayoutStore,
  uniqueLayoutName,
  type LayoutStorage,
} from './layoutStore';

function doc(title = 'Test'): LayoutDocument {
  return {
    version: 2,
    config: {
      title,
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [],
  };
}

function memoryStorage(initial: Record<string, string> = {}): LayoutStorage {
  const map = new Map(Object.entries(initial));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => {
      map.set(k, v);
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

function storeWith(names: string[]): LayoutStore {
  const layouts: Record<string, LayoutDocument> = {};
  for (const name of names) layouts[name] = doc(name);
  return { version: 2, activeName: names[0], layouts };
}

describe('loadLayoutStore', () => {
  it('falls back to the supplied document as "My Layout" when storage is empty', () => {
    const store = loadLayoutStore(doc('Fallback'), memoryStorage());
    expect(store.activeName).toBe('My Layout');
    expect(store.layouts['My Layout'].config.title).toBe('Fallback');
  });

  it('loads a valid v2 store and keeps the active layout', () => {
    const saved = storeWith(['Alpha', 'Beta']);
    saved.activeName = 'Beta';
    const storage = memoryStorage({
      lcards_studio_layouts_v2: JSON.stringify(saved),
    });
    const loaded = loadLayoutStore(doc(), storage);
    expect(loaded.activeName).toBe('Beta');
    expect(Object.keys(loaded.layouts)).toEqual(['Alpha', 'Beta']);
  });

  it('drops corrupt entries and falls back to the first good layout', () => {
    const storage = memoryStorage({
      lcards_studio_layouts_v2: JSON.stringify({
        version: 2,
        activeName: 'Broken',
        layouts: {
          Broken: { version: 2, config: { title: 'x' }, widgets: [] },
          Good: doc('Good'),
        },
      }),
    });
    const loaded = loadLayoutStore(doc('Fallback'), storage);
    expect(Object.keys(loaded.layouts)).toEqual(['Good']);
    expect(loaded.activeName).toBe('Good');
  });

  it('migrates the legacy single layout on first run', () => {
    const legacy = doc('Old Title');
    const storage = memoryStorage({
      lcards_studio_layout_v1: JSON.stringify(legacy),
    });
    const loaded = loadLayoutStore(doc('Fallback'), storage);
    expect(loaded.activeName).toBe('Old Title');
    expect(loaded.layouts['Old Title'].config.title).toBe('Old Title');
    // The legacy key is consumed, the v2 store written.
    expect(storage.getItem('lcards_studio_layout_v1')).toBeNull();
    expect(storage.getItem('lcards_studio_layouts_v2')).not.toBeNull();
  });

  it('ignores an unparseable legacy layout and falls back', () => {
    const storage = memoryStorage({ lcards_studio_layout_v1: '{not json' });
    expect(readLegacyLayout(storage)).toBeNull();
    const loaded = loadLayoutStore(doc('Fallback'), storage);
    expect(loaded.activeName).toBe('My Layout');
  });

  it('survives a corrupt v2 store by falling back', () => {
    const storage = memoryStorage({ lcards_studio_layouts_v2: '{corrupt' });
    const loaded = loadLayoutStore(doc('Fallback'), storage);
    expect(loaded.activeName).toBe('My Layout');
  });
});

describe('createLayout / renameLayout / duplicateLayout / deleteLayout', () => {
  it('creates a layout under a collision-free name and activates it', () => {
    const store = storeWith(['Alpha']);
    const next = createLayout(store, 'Beta', doc('Beta'));
    expect(next.activeName).toBe('Beta');
    expect(next.layouts['Beta'].config.title).toBe('Beta');
    const again = createLayout(next, 'Beta', doc('Beta'));
    expect(again.activeName).toBe('Beta 2');
  });

  it('renames, keeping the active pointer when the active layout is renamed', () => {
    const store = storeWith(['Alpha', 'Beta']);
    const next = renameLayout(store, 'Alpha', 'Gamma');
    expect(Object.keys(next.layouts)).toEqual(['Gamma', 'Beta']);
    expect(next.activeName).toBe('Gamma');
  });

  it('refuses an empty name or a name that is taken', () => {
    const store = storeWith(['Alpha', 'Beta']);
    expect(() => renameLayout(store, 'Alpha', '   ')).toThrow('empty');
    expect(() => renameLayout(store, 'Alpha', 'Beta')).toThrow('already exists');
  });

  it('duplicates under "<name> copy" and activates the copy', () => {
    const store = storeWith(['Alpha']);
    const next = duplicateLayout(store, 'Alpha');
    expect(next.activeName).toBe('Alpha copy');
    expect(next.layouts['Alpha copy'].config.title).toBe('Alpha');
    const again = duplicateLayout(next, 'Alpha');
    expect(again.activeName).toBe('Alpha copy 2');
  });

  it('deletes a non-active layout and keeps the active one', () => {
    const store = storeWith(['Alpha', 'Beta']);
    const next = deleteLayout(store, 'Beta');
    expect(Object.keys(next.layouts)).toEqual(['Alpha']);
    expect(next.activeName).toBe('Alpha');
  });

  it('deleting the active layout activates the first remaining one', () => {
    const store = storeWith(['Alpha', 'Beta']);
    const next = deleteLayout(store, 'Alpha');
    expect(next.activeName).toBe('Beta');
  });

  it('refuses to delete the only layout', () => {
    const store = storeWith(['Alpha']);
    expect(() => deleteLayout(store, 'Alpha')).toThrow('only layout');
  });
});

describe('saveLayoutStore result', () => {
  it('returns true when the write lands', () => {
    const storage = memoryStorage();
    expect(saveLayoutStore(storeWith(['Alpha']), storage)).toBe(true);
  });

  it('returns false when storage is unavailable', () => {
    expect(saveLayoutStore(storeWith(['Alpha']), null)).toBe(false);
  });

  it('returns false when the write throws (quota)', () => {
    const storage: LayoutStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('QuotaExceededError');
      },
      removeItem: () => {},
    };
    expect(saveLayoutStore(storeWith(['Alpha']), storage)).toBe(false);
  });
});

describe('uniqueLayoutName / layoutFileName', () => {
  it('numbers colliding names', () => {
    const store = storeWith(['A', 'A 2']);
    expect(uniqueLayoutName(store, 'A')).toBe('A 3');
    expect(uniqueLayoutName(store, 'B')).toBe('B');
  });

  it('slugifies the title for the .lcars.json file name', () => {
    expect(layoutFileName(doc('Power Flow Dashboard'))).toBe(
      `power-flow-dashboard${LAYOUT_FILE_EXTENSION}`,
    );
    expect(layoutFileName(doc('!!!'))).toBe(`lcars-layout${LAYOUT_FILE_EXTENSION}`);
  });
});
