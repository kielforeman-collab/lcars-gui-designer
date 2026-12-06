import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DEFAULT_PANEL_PREFS,
  PANEL_PREFS_KEY,
  loadPanelPrefs,
  savePanelPrefs,
} from './panelVisibility';

/**
 * Collapsible side panels: pin-state persistence. The panels
 * auto-hide (hover-to-reveal) by default; pinning either one open
 * is stored in localStorage, never in the layout file.
 */

function installLocalStorageStub() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('load/savePanelPrefs', () => {
  it('returns auto-hide defaults when nothing is stored', () => {
    installLocalStorageStub();
    expect(loadPanelPrefs()).toEqual(DEFAULT_PANEL_PREFS);
    expect(DEFAULT_PANEL_PREFS).toEqual({
      palettePinned: false,
      inspectorPinned: false,
    });
  });

  it('round-trips a pinned panel', () => {
    const store = installLocalStorageStub();
    savePanelPrefs({ palettePinned: true, inspectorPinned: false });
    expect(store.get(PANEL_PREFS_KEY)).toBe(
      JSON.stringify({ palettePinned: true, inspectorPinned: false }),
    );
    expect(loadPanelPrefs()).toEqual({
      palettePinned: true,
      inspectorPinned: false,
    });
  });

  it('returns defaults for corrupt JSON or non-object values', () => {
    const store = installLocalStorageStub();
    store.set(PANEL_PREFS_KEY, '{not json');
    expect(loadPanelPrefs()).toEqual(DEFAULT_PANEL_PREFS);
    store.set(PANEL_PREFS_KEY, JSON.stringify('a string'));
    expect(loadPanelPrefs()).toEqual(DEFAULT_PANEL_PREFS);
    store.set(PANEL_PREFS_KEY, JSON.stringify({ palettePinned: 'yes' }));
    expect(loadPanelPrefs()).toEqual(DEFAULT_PANEL_PREFS);
  });
});
