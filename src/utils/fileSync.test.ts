import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../data/templates';
import type { LayoutDocument } from '../types/lcars';
import {
  hasExternalChange,
  isFileSyncSupported,
  parseLinkedFileText,
  serializeLayout,
} from './fileSync';

function seedDoc(): LayoutDocument {
  return JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as LayoutDocument;
}

describe('fileSync (MCP file sync — Phase 5, §4.4)', () => {
  it('isFileSyncSupported is false without a browser picker (node/jsdom)', () => {
    // The File System Access API is Chromium-only; in a test env there
    // is no showOpenFilePicker, so the Studio falls back to download/upload.
    expect(isFileSyncSupported()).toBe(false);
  });

  it('serializeLayout round-trips through parseLinkedFileText', () => {
    const doc = seedDoc();
    const text = serializeLayout(doc);
    expect(text.endsWith('\n')).toBe(false);
    const parsed = parseLinkedFileText(text);
    expect(parsed.config.title).toBe(doc.config.title);
    expect(parsed.widgets.length).toBe(doc.widgets.length);
    expect(parsed.widgets[0].id).toBe(doc.widgets[0].id);
  });

  it('parse→serialize is idempotent once parsed (zod re-orders keys to schema order)', () => {
    const doc = seedDoc();
    const once = serializeLayout(parseLinkedFileText(serializeLayout(doc)));
    const twice = serializeLayout(parseLinkedFileText(once));
    expect(twice).toBe(once);
    // Same content as the original, even though key order may differ.
    expect(parseLinkedFileText(once)).toEqual(parseLinkedFileText(serializeLayout(doc)));
  });

  it('parseLinkedFileText rejects invalid JSON and invalid documents', () => {
    expect(() => parseLinkedFileText('not json')).toThrow();
    expect(() => parseLinkedFileText('{"version": 2}')).toThrow();
    expect(() => parseLinkedFileText('{"version": 1, "config": {}, "widgets": []}')).toThrow();
  });

  it('parseLinkedFileText accepts a v1 document by migrating it', () => {
    const v1 = JSON.stringify({
      version: 1,
      config: {
        title: 'V1 Layout',
        columns: 12,
        rows: 11,
        gap: 4,
        rowHeight: 48,
        themeId: 'picard',
      },
      widgets: [],
    });
    const parsed = parseLinkedFileText(v1);
    expect(parsed.version).toBe(2);
    expect(parsed.config.title).toBe('V1 Layout');
  });

  it('hasExternalChange detects a changed stamp and ignores an unchanged one', () => {
    expect(hasExternalChange(100, 100)).toBe(false);
    expect(hasExternalChange(100, 101)).toBe(true);
    expect(hasExternalChange(100, 99)).toBe(true);
  });
});
