import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { describe, expect, it } from 'vitest';
import { LayoutFileStore, sanitizeLayoutFileName } from '../src/store.js';

function tempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'lcars-mcp-store-'));
}

describe('sanitizeLayoutFileName', () => {
  it('accepts a plain .lcars.json name', () => {
    expect(sanitizeLayoutFileName('power-flow.lcars.json')).toBe('power-flow.lcars.json');
  });

  it('rejects traversal, absolute paths, and wrong extensions', () => {
    expect(() => sanitizeLayoutFileName('../escape.lcars.json')).toThrow();
    expect(() => sanitizeLayoutFileName('/etc/passwd')).toThrow();
    expect(() => sanitizeLayoutFileName('layout.json')).toThrow();
    expect(() => sanitizeLayoutFileName('.lcars.json')).toThrow();
  });
});

describe('LayoutFileStore', () => {
  it('seeds an empty folder from the first template', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    expect(store.activeFileName).toBe('current.lcars.json');
    expect(fs.existsSync(path.join(dir, 'current.lcars.json'))).toBe(true);
    expect(store.layout.widgets.length).toBeGreaterThan(0);
    expect(store.layout.version).toBe(2);
  });

  it('lists files and opens another one', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    const other = JSON.stringify({
      version: 2,
      config: {
        title: 'Other',
        columns: 12,
        rows: 10,
        rowHeight: 52,
        gap: 6,
        themeId: 'picard',
      },
      widgets: [],
    });
    fs.writeFileSync(path.join(dir, 'other.lcars.json'), other);
    expect(store.listFiles()).toEqual(['current.lcars.json', 'other.lcars.json']);
    const doc = store.open('other.lcars.json');
    expect(doc.config.title).toBe('Other');
    expect(store.activeFileName).toBe('other.lcars.json');
  });

  it('rejects an invalid file on open and keeps the current document', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    fs.writeFileSync(path.join(dir, 'bad.lcars.json'), '{ not json');
    expect(() => store.open('bad.lcars.json')).toThrow(/Invalid layout file/);
    expect(store.activeFileName).toBe('current.lcars.json');
  });

  it('apply() validates before writing — a bad mutation leaves the file untouched', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    const before = fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8');
    expect(() =>
      store.apply((doc) => {
        // columns: 0 is outside the schema (min 1).
        doc.config.columns = 0;
      }),
    ).toThrow();
    expect(fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8')).toBe(before);
    expect(store.layout.config.columns).not.toBe(0);
  });

  it('apply() persists a good mutation to disk', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    store.apply((doc) => {
      doc.config.title = 'Renamed by MCP';
    });
    const onDisk = JSON.parse(
      fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8'),
    ) as { config: { title: string } };
    expect(onDisk.config.title).toBe('Renamed by MCP');
    expect(store.layout.config.title).toBe('Renamed by MCP');
  });

  it('writes a .bak before a destructive replace', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    const before = fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8');
    store.replace({
      version: 2,
      config: {
        title: 'Replaced',
        columns: 12,
        rows: 10,
        rowHeight: 52,
        gap: 6,
        themeId: 'classic',
      },
      widgets: [],
    });
    expect(fs.readFileSync(path.join(dir, 'current.lcars.json.bak'), 'utf8')).toBe(before);
    expect(store.layout.config.title).toBe('Replaced');
  });

  it('syncFromDisk() picks up an external edit (the Studio writing the file)', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    const doc = JSON.parse(
      fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8'),
    ) as { config: { title: string } };
    doc.config.title = 'Edited in the Studio';
    // Force a different mtime (same-second writes can share a stamp).
    const later = new Date(Date.now() + 2000);
    fs.writeFileSync(path.join(dir, 'current.lcars.json'), JSON.stringify(doc, null, 2));
    fs.utimesSync(path.join(dir, 'current.lcars.json'), later, later);
    const { reloaded } = store.syncFromDisk();
    expect(reloaded).toBe(true);
    expect(store.layout.config.title).toBe('Edited in the Studio');
  });

  it('syncFromDisk() refuses a broken on-disk file and keeps the good document', () => {
    const dir = tempDir();
    const store = new LayoutFileStore(dir);
    const goodTitle = store.layout.config.title;
    fs.writeFileSync(path.join(dir, 'current.lcars.json'), '{ broken');
    const later = new Date(Date.now() + 2000);
    fs.utimesSync(path.join(dir, 'current.lcars.json'), later, later);
    expect(() => store.syncFromDisk()).toThrow(/no longer parses/);
    expect(store.layout.config.title).toBe(goodTitle);
  });
});
