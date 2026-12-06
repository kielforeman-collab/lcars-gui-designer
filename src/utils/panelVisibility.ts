/**
 * Collapsible side panels: the Components palette (left) and the
 * Inspector (right) auto-hide into the screen edge and slide out on
 * hover, with a pin toggle to keep either one open. The pin state is
 * editor-only UI chrome — it lives in localStorage, never in the
 * layout file — following the Phase 6 data-source settings pattern.
 */

export interface PanelPrefs {
  /** Keep the Components palette docked open instead of auto-hiding. */
  palettePinned: boolean;
  /** Keep the Inspector docked open instead of auto-hiding. */
  inspectorPinned: boolean;
}

export const PANEL_PREFS_KEY = 'lcards_studio_panels_v1';

/** Default: both panels auto-hide (hover-to-reveal). */
export const DEFAULT_PANEL_PREFS: PanelPrefs = {
  palettePinned: false,
  inspectorPinned: false,
};

export function loadPanelPrefs(): PanelPrefs {
  try {
    const raw = localStorage.getItem(PANEL_PREFS_KEY);
    if (!raw) return { ...DEFAULT_PANEL_PREFS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_PANEL_PREFS };
    const p = parsed as Partial<PanelPrefs>;
    return {
      palettePinned: p.palettePinned === true,
      inspectorPinned: p.inspectorPinned === true,
    };
  } catch {
    return { ...DEFAULT_PANEL_PREFS };
  }
}

export function savePanelPrefs(prefs: PanelPrefs): void {
  try {
    localStorage.setItem(PANEL_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage full or blocked — the preference just doesn't persist.
  }
}
