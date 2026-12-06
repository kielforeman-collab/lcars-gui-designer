import type {
  LcarsWidget,
  LayoutDocument,
  OpenSolarPiRenderHint,
  WidgetType,
} from '../types/lcars';

/**
 * OpenSolarPi export (Phase 8, §6.2).
 *
 * The Studio designs the layout; OpenSolarPi renders it. The contract
 * between the two is this file plus `docs/layout-schema.md`: the export
 * emits the same v2 layout JSON with a `target: 'opensolarpi'` marker and
 * a per-widget `renderHint` saying what the renderer on the other side
 * does with the widget.
 *
 * The component names here are the ones that actually exist in the PWA
 * today (`opensolarpi/web/src/lib/components/`). The plan's §6.2
 * examples — `MetricCard`, `PowerFlowDiagram` — do not exist in that
 * repo and are never used. Where no component exists the widget is
 * `unmapped`: it still ships in the export (never silently dropped) and
 * the Export modal lists it as a warning with the reason, so the
 * OpenSolarPi side knows what renderer surface is still missing.
 *
 * Chrome widgets are pure LCARS frame decoration. The renderer draws
 * them from its theme, so they need no component and are not warnings.
 * `group` is chrome too: its frame is derived from its children, and
 * the children ship as their own widgets.
 */

// PWA components verified present in
// opensolarpi/web/src/lib/components/ at Phase 8 build time.
const PWA_POWER_FLOW = 'PowerFlow';
const PWA_UPLOT_CHART = 'UplotChart';

const component = (
  componentName: string,
  note?: string,
): OpenSolarPiRenderHint => ({ kind: 'component', target: 'pwa', component: componentName, ...(note ? { note } : {}) });
const chrome = (note: string): OpenSolarPiRenderHint => ({ kind: 'chrome', note });
const unmapped = (reason: string): OpenSolarPiRenderHint => ({ kind: 'unmapped', reason });

/** Exhaustive mapping: every Studio widget type has a hint (the
 *  `Record<WidgetType, …>` type enforces this at compile time, so a
 *  widget added later cannot silently ship without one). */
export const OPENSOLARPI_RENDER_HINTS: Record<WidgetType, OpenSolarPiRenderHint> = {
  // Rendered by real PWA components.
  'power-flow': component(
    PWA_POWER_FLOW,
    'The power-flow view; WarpCoreFlow / MockupFlow are its internal diagram variants.',
  ),
  'power-node': component(
    PWA_POWER_FLOW,
    'Renders as a node inside the PowerFlow view, not as a standalone component.',
  ),
  'flow-line': component(
    PWA_POWER_FLOW,
    'Renders as a connector inside the PowerFlow view, not as a standalone component.',
  ),
  'line-chart': component(PWA_UPLOT_CHART, 'Time-series chart.'),

  // LCARS frame chrome — drawn by the renderer's theme, no warning.
  elbow: chrome('LCARS frame curve; the renderer draws it from its theme.'),
  bar: chrome('LCARS frame bar; the renderer draws it from its theme.'),
  'text-bar': chrome('LCARS frame bar with label; the renderer draws it from its theme.'),
  'bar-panel': chrome('LCARS frame panel; the renderer draws it from its theme.'),
  cap: chrome('LCARS frame end cap; the renderer draws it from its theme.'),
  emblem: chrome('Starfleet emblem image; the renderer draws it from its bundled assets.'),
  group: chrome(
    'Container frame derived from its children; the children ship as their own widgets.',
  ),

  // No OpenSolarPi component renders these yet — warnings, not drops.
  readout: unmapped(
    'No standalone metric component in the PWA yet — needs a MetricCard-style component on the OpenSolarPi side.',
  ),
  'hero-readout': unmapped(
    'No standalone metric component in the PWA yet — needs a MetricCard-style component on the OpenSolarPi side.',
  ),
  gauge: unmapped('No gauge component in the PWA.'),
  'bar-graph': unmapped(
    'No generic bar-chart component (CellChart is battery-cell specific; UplotChart is time-series).',
  ),
  slider: unmapped(
    'No per-widget control components — ControlsView is a full view, not reusable widgets.',
  ),
  toggle: unmapped(
    'No per-widget control components — ControlsView is a full view, not reusable widgets.',
  ),
  button: unmapped(
    'No per-widget control components — ControlsView is a full view, not reusable widgets.',
  ),
  'flatside-button': unmapped(
    'No per-widget control components — ControlsView is a full view, not reusable widgets.',
  ),
  'button-group': unmapped(
    'No per-widget control components — ControlsView is a full view, not reusable widgets.',
  ),
  keypad: unmapped('No keypad component in the PWA.'),
  dpad: unmapped('No D-pad component in the PWA.'),
  'alert-symbol': unmapped(
    'No alert-symbol component in the PWA — the Condition Red overlay is not built yet.',
  ),
  'status-list': unmapped('No status-list component in the PWA.'),
  'status-strip': unmapped('No status-strip component in the PWA.'),
  schematic: unmapped(
    'WarpCoreFlow renders the warp-core schematic only; the other presets have no component.',
  ),
  cascade: unmapped('No cascade component in the PWA.'),
  'bullet-list': unmapped('No bullet-list component in the PWA.'),
  accordion: unmapped('No accordion component in the PWA.'),
  heading: unmapped('No text component yet — renders as plain LCARS text once the PWA renderer lands.'),
  blockquote: unmapped('No text component yet — renders as plain LCARS text once the PWA renderer lands.'),
  clock: unmapped('No reusable clock component (KioskFlow renders one inline).'),
  'image-frame': unmapped('No image-frame component in the PWA.'),
};

export function getOpenSolarPiRenderHint(type: WidgetType): OpenSolarPiRenderHint {
  return OPENSOLARPI_RENDER_HINTS[type];
}

export interface OpenSolarPiWarning {
  widgetId: string;
  widgetLabel: string;
  widgetType: WidgetType;
  reason: string;
}

/**
 * The widgets in this document that have no OpenSolarPi rendering yet.
 * Hidden widgets are excluded — they do not ship in the export, so they
 * do not warn either (same rule as the HTML/YAML exports).
 */
export function getOpenSolarPiWarnings(doc: LayoutDocument): OpenSolarPiWarning[] {
  return doc.widgets
    .filter((w) => !w.hidden)
    .map((w) => ({ widget: w, hint: getOpenSolarPiRenderHint(w.type) }))
    .filter((entry): entry is { widget: LcarsWidget; hint: { kind: 'unmapped'; reason: string } } => entry.hint.kind === 'unmapped')
    .map(({ widget, hint }) => ({
      widgetId: widget.id,
      widgetLabel: widget.label,
      widgetType: widget.type,
      reason: hint.reason,
    }));
}

export interface OpenSolarPiExportSummary {
  total: number;
  mapped: number;
  chrome: number;
  unmapped: number;
}

export function summarizeOpenSolarPiExport(doc: LayoutDocument): OpenSolarPiExportSummary {
  const shipped = doc.widgets.filter((w) => !w.hidden);
  let mapped = 0;
  let chromeCount = 0;
  let unmappedCount = 0;
  for (const w of shipped) {
    const hint = getOpenSolarPiRenderHint(w.type);
    if (hint.kind === 'component') mapped += 1;
    else if (hint.kind === 'chrome') chromeCount += 1;
    else unmappedCount += 1;
  }
  return { total: shipped.length, mapped, chrome: chromeCount, unmapped: unmappedCount };
}

/**
 * Build the OpenSolarPi export document (§6.2): the same v2 layout JSON
 * plus a `target: 'opensolarpi'` marker and a `renderHint` on every
 * widget. Hidden widgets are omitted, like the HTML/YAML exports — a
 * hidden widget is not part of the published screen. The input document
 * is not mutated.
 */
export function exportToOpenSolarPi(doc: LayoutDocument): LayoutDocument {
  return {
    version: 2,
    target: 'opensolarpi',
    config: doc.config,
    widgets: doc.widgets
      .filter((w) => !w.hidden)
      .map((w) => ({ ...w, renderHint: getOpenSolarPiRenderHint(w.type) })),
  };
}
