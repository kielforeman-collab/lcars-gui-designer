import { z } from 'zod';
import type { LayoutDocument } from '../types/lcars';

/**
 * Layout JSON schema — version 2 (Phase 0).
 *
 * This schema covers the EXISTING fields only. It grows incrementally: each
 * later phase extends it as its fields land (typography in Phase 1, elbow
 * curves in Phase 2, new widgets in Phase 3, bindings in Phase 6, …).
 * Unbuilt widget/binding shapes are deliberately NOT frozen here.
 *
 * Versioning:
 * - v1 documents have no `version` field (or `version: 1`). They load
 *   unchanged; migration stamps them `version: 2`.
 * - v2 documents carry `version: 2`.
 * - Any other version is rejected with a named error.
 *
 * Unknown keys are stripped on parse (zod's default), so a document written
 * by a newer Studio still imports — only fields this schema knows about are
 * validated.
 */

export const LAYOUT_VERSION = 2 as const;

export class LayoutImportError extends Error {
  readonly issues: string[];

  constructor(message: string, issues: string[] = []) {
    super(message);
    this.name = 'LayoutImportError';
    this.issues = issues;
  }
}

const colorTokenSchema = z.enum([
  'primary',
  'secondary',
  'accent',
  'info',
  'highlight',
  'muted',
  'ice',
  'alert',
]);

const themeIdSchema = z.enum([
  'classic',
  'picard',
  'voyager',
  'lower-decks',
  'lower-decks-padd',
  'nemesis-blue',
  'red-alert',
  'custom',
]);

// Custom theme (Phase 4, §4.5): a full palette stored on the document so
// a layout is self-contained. Token names must match the built-ins
// (primary, secondary, accent, info, highlight, muted, ice, alert) so
// OpenSolarPi and the Studio can share a theme file.
const hexColorSchema = z
  .string()
  .regex(/^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/, 'expected a #rrggbb hex colour');


const widgetTypeSchema = z.enum([
  'elbow',
  'bar',
  'text-bar',
  'bar-panel',
  'cap',
  'button',
  'flatside-button',
  'button-group',
  'keypad',
  'slider',
  'toggle',
  'accordion',
  'readout',
  'bar-graph',
  'gauge',
  'cascade',
  'status-list',
  'bullet-list',
  'schematic',
  'image-frame',
  'emblem',
  'clock',
  'heading',
  'blockquote',
  'power-flow',
  'power-node',
  'flow-line',
  'dpad',
  'alert-symbol',
  'group',
  'hero-readout',
  'status-strip',
  'line-chart',
]);

const elbowCornerSchema = z.enum([
  'top-left',
  'top-right',
  'bottom-left',
  'bottom-right',
  'header-contained',
  'footer-contained',
  'header-open',
  'footer-open',
  'diagonal-cap-left',
  'diagonal-cap-right',
  'diagonal-cap-footer-left',
  'diagonal-cap-footer-right',
]);
const elbowStyleSchema = z.enum(['simple', 'segmented']);
const capStyleSchema = z.enum(['pill', 'left', 'right', 'square']);
const schematicPresetSchema = z.enum(['msd', 'warp-core', 'sensors', 'deck-plan']);
const soundPresetSchema = z.enum(['beep1', 'beep2', 'beep3', 'beep4', 'picard-key']);

// Custom theme schema (Phase 4, §4.5). Declared here, after
// soundPresetSchema, so the defaultSound field resolves.
const customThemeSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  era: z.string(),
  background: hexColorSchema,
  textOnDark: hexColorSchema,
  textOnBlock: hexColorSchema,
  defaultSound: soundPresetSchema,
  colors: z.object({
    primary: hexColorSchema,
    secondary: hexColorSchema,
    accent: hexColorSchema,
    info: hexColorSchema,
    highlight: hexColorSchema,
    muted: hexColorSchema,
    ice: hexColorSchema,
    alert: hexColorSchema,
  }),
  colorLabels: z.object({
    primary: z.string(),
    secondary: z.string(),
    accent: z.string(),
    info: z.string(),
    highlight: z.string(),
    muted: z.string(),
    ice: z.string(),
    alert: z.string(),
  }),
});

const buttonGroupItemSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  code: z.string(),
  color: colorTokenSchema,
  active: z.boolean().optional(),
});

const barGraphDatumSchema = z.object({
  label: z.string(),
  value: z.number(),
  color: colorTokenSchema,
});

// Structured live-data binding (§5.1, Phase 6). `path` is a dot-path
// into the source snapshot (`totals.pv_power_w` for OpenSolarPi, an
// entity id for Home Assistant, a demo-snapshot key for `demo`).
// Thresholds drive the widget's status colour; there is no hard
// readability floor anywhere — warnings only, per the Phase 1 rule.
const bindingSchema = z.object({
  source: z.enum(['home-assistant', 'opensolarpi', 'demo']),
  path: z.string().min(1),
  format: z.enum(['number', 'percent', 'word']).optional(),
  unit: z.string().optional(),
  decimals: z.number().int().min(0).max(6).optional(),
  scale: z.number().positive().optional(),
  thresholds: z
    .object({
      warn: z.number().optional(),
      alert: z.number().optional(),
    })
    .optional(),
});

const statusListItemSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  value: z.string(),
  status: z.enum(['nominal', 'caution', 'alert']),
  color: colorTokenSchema,
  // Live binding (§5.1, Phase 6): the value follows the data source in
  // Live Preview; the static `value` is the demo value.
  binding: bindingSchema.optional(),
});

const accordionItemSchema = z.object({
  id: z.string().min(1),
  title: z.string(),
  content: z.string(),
  open: z.boolean().optional(),
});

const bulletItemSchema = z.object({
  id: z.string().min(1),
  text: z.string(),
  color: colorTokenSchema,
});

// Power-flow schematic (Phase 3, §3.1). Node positions are relative (0–1);
// values are watts; `unit` is the stored unit ('W' today). Edges carry no
// power of their own — flow is the source node's value.
const powerFlowNodeKindSchema = z.enum([
  'solar',
  'battery',
  'inverter',
  'generator',
  'load',
  'grid',
]);
const powerFlowNodeStateSchema = z.enum(['active', 'idle', 'standby', 'fault']);

const powerFlowNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  sublabel: z.string().optional(),
  kind: powerFlowNodeKindSchema,
  value: z.number(),
  unit: z.string().optional(),
  secondaryValue: z.number().optional(),
  secondaryUnit: z.string().optional(),
  state: powerFlowNodeStateSchema,
  // Structured binding (§5.1, Phase 6). A plain string is the legacy
  // Phase 3/5 free-text path — accepted here and migrated to
  // `{ source: 'demo', path }` in migrateLayoutDocument below.
  binding: z.union([bindingSchema, z.string()]).optional(),
  // Inverter model (e.g. 'RX-12K') — drives the taller node's spec
  // lines and mini pictogram. Optional; old documents load unchanged.
  model: z.string().optional(),
  x: z.number().min(0).max(1),
  y: z.number().min(0).max(1),
});

const powerFlowEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  label: z.string().optional(),
  animated: z.boolean().optional(),
});

const powerFlowPresetSchema = z.enum(['solar-home', 'solar-battery', 'grid-tied', 'opensolarpi-schematic']);

// Alert symbol (borrowed from LCARdS — see src/utils/alertSymbol.ts).
// The six LCARdS condition presets; speed is the sweep multiplier
// (0.25–4×, unset = 1×). All optional and additive — old documents
// load unchanged.
const alertConditionSchema = z.enum([
  'red',
  'yellow',
  'blue',
  'green',
  'gray',
  'black',
]);

// D-pad (borrowed from LCARdS — see src/utils/dpad.ts). Nine fixed
// segments; the array holds at most nine, and the renderer fills any
// missing segment with its default. `action` is a stored tap-action
// name for the YAML export — the Studio never executes it.
const dpadSegmentIdSchema = z.enum([
  'up',
  'down',
  'left',
  'right',
  'up-left',
  'up-right',
  'down-left',
  'down-right',
  'center',
]);

const dpadSegmentSchema = z.object({
  id: dpadSegmentIdSchema,
  label: z.string(),
  active: z.boolean().optional(),
  color: colorTokenSchema.optional(),
  inactiveColor: colorTokenSchema.optional(),
  binding: bindingSchema.optional(),
  action: z.string().optional(),
});

// Status strip (Phase 3, §3.4): at most 4 items, reusing the status-list
// row shape; showClock adds a live clock as the last strip cell.
const statusStripItemSchema = statusListItemSchema;
const STATUS_STRIP_MAX_ITEMS = 4;

// Line / Area Chart (Phase 7, §3.5): at most 4 series, each with a
// label, a colour token, an optional demo history (at most 288 points
// — 24 points per day over 12 days, well above the 24-point default)
// and an optional live binding. The time range sets the x-axis labels
// only; the plotted points are each series' own history.
const LINE_CHART_MAX_SERIES = 4;
const lineChartTimeRangeSchema = z.enum(['1h', '6h', '24h', '7d']);

const lineChartSeriesSchema = z.object({
  id: z.string().min(1),
  label: z.string(),
  color: colorTokenSchema,
  values: z.array(z.number()).max(288).optional(),
  binding: bindingSchema.optional(),
});

// OpenSolarPi render hint (Phase 8, §6.2). Export metadata attached by
// `exportToOpenSolarPi` — see src/utils/openSolarPiExport.ts for the
// mapping table. Optional and additive: a plain save has no renderHint,
// and an OpenSolarPi export re-imported here keeps its hints.
const openSolarPiRenderHintSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('component'),
    target: z.literal('pwa'),
    component: z.string().min(1),
    note: z.string().optional(),
  }),
  z.object({ kind: z.literal('chrome'), note: z.string() }),
  z.object({ kind: z.literal('unmapped'), reason: z.string() }),
]);

const widgetSchema = z.object({
  id: z.string().min(1),
  type: widgetTypeSchema,
  col: z.number().int().min(1),
  row: z.number().int().min(1),
  colSpan: z.number().int().min(1),
  rowSpan: z.number().int().min(1),
  // Sub-grid offsets (eighths of a cell, 0–7). Optional: absent = on
  // the main grid, so v2 documents written before the sub-grid load
  // unchanged and validate exactly as before.
  colOff: z.number().int().min(0).max(7).optional(),
  rowOff: z.number().int().min(0).max(7).optional(),
  colSpanOff: z.number().int().min(0).max(7).optional(),
  rowSpanOff: z.number().int().min(0).max(7).optional(),
  label: z.string(),
  sublabel: z.string().optional(),
  code: z.string().optional(),
  entityId: z.string().optional(),
  // Structured live-data binding (§5.1, Phase 6). `entityId` is kept
  // for the Home Assistant YAML export and older documents.
  binding: bindingSchema.optional(),
  color: colorTokenSchema,
  secondaryColor: colorTokenSchema.optional(),
  sound: soundPresetSchema.optional(),

  // Editing options (Phase 4, §4.3). Padding is an inner inset in px
  // (0–64); opacity is a 0–1 multiplier (0.05 keeps the widget findable).
  locked: z.boolean().optional(),
  hidden: z.boolean().optional(),
  padding: z.number().int().min(0).max(64).optional(),
  opacity: z.number().min(0.05).max(1).optional(),

  // Structural options
  corner: elbowCornerSchema.optional(),
  elbowBarSize: z.number().int().min(1).optional(),
  elbowPillarSize: z.number().int().min(1).optional(),
  // True two-arc elbow options (Phase 2, §3.2). All optional; unset falls
  // back to the classic LCARS proportions. Curves are px (0 = square),
  // gap is px (LCARdS allows 0–50), angle is degrees (LCARdS allows 0–90).
  elbowStyle: elbowStyleSchema.optional(),
  elbowOuterCurve: z.number().min(0).max(500).optional(),
  elbowInnerCurve: z.number().min(0).max(500).optional(),
  elbowGap: z.number().int().min(0).max(50).optional(),
  elbowDiagonalAngle: z.number().min(0).max(90).optional(),
  capStyle: capStyleSchema.optional(),
  orientation: z.enum(['horizontal', 'vertical']).optional(),
  align: z.enum(['left', 'center', 'right']).optional(),
  notchPosition: z.enum(['top', 'bottom']).optional(),

  // Interactive options
  active: z.boolean().optional(),
  value: z.number().optional(),
  min: z.number().optional(),
  max: z.number().optional(),
  unit: z.string().optional(),
  onLabel: z.string().optional(),
  offLabel: z.string().optional(),
  items: z.array(buttonGroupItemSchema).optional(),
  accordionItems: z.array(accordionItemSchema).optional(),
  keypadFooterLabels: z.array(z.string()).optional(),
  keypadBuffer: z.string().optional(),

  // Telemetry / Display options
  bars: z.array(barGraphDatumSchema).optional(),
  statusItems: z.array(statusListItemSchema).optional(),
  bulletItems: z.array(bulletItemSchema).optional(),
  schematicPreset: schematicPresetSchema.optional(),
  animated: z.boolean().optional(),
  cascadeCols: z.number().int().min(1).optional(),
  cascadeBullets: z.boolean().optional(),
  bodyText: z.string().optional(),
  imageUrl: z.string().optional(),
  emblemVariant: z.enum(['seal','plain','tng','alt-future','future-imperfect','kelvin','tos']).optional(),

  // Power-flow schematic (Phase 3, §3.1)
  powerFlowPreset: powerFlowPresetSchema.optional(),
  nodes: z.array(powerFlowNodeSchema).optional(),
  edges: z.array(powerFlowEdgeSchema).optional(),
  // Power-flow flow lines + per-string graphs (sub-grid follow-up):
  // all optional, so old documents load unchanged.
  flowWidthExtra: z.number().min(0).max(32).optional(),
  flowAlternateColors: z.boolean().optional(),
  flowShowArrow: z.boolean().optional(),
  stringGraphs: z.boolean().optional(),
  hiddenStrings: z.array(z.number().int().min(0).max(15)).optional(),

  // Generic power node (mini-plan Phase 1): a standalone node widget.
  // All optional and additive — old documents load unchanged.
  powerNodeKind: powerFlowNodeKindSchema.optional(),
  powerNodeRole: z.enum(['source', 'sink', 'storage', 'converter']).optional(),
  powerNodeState: powerFlowNodeStateSchema.optional(),
  powerNodeModel: z.string().optional(),
  powerNodeSpecLines: z.array(z.string()).optional(),
  powerNodeSecondaryValue: z.number().optional(),
  powerNodeSecondaryUnit: z.string().optional(),
  powerNodeShowIcon: z.boolean().optional(),
  powerNodeShowSecondary: z.boolean().optional(),
  powerNodeShowStrings: z.boolean().optional(),
  powerNodeShowGraph: z.boolean().optional(),
  powerNodeShowState: z.boolean().optional(),

  // Flow line (mini-plan Phase 2): a standalone line connecting two
  // widgets by id, attached to a connector face on each. All optional
  // and additive — old documents load unchanged. Width extra is px
  // (0–32, step 2 in the Inspector, same range as the old widget's
  // flowWidthExtra); duration is
  // the animation cycle in seconds (0.2–10, unset = derive from power);
  // speed is the animation speed multiplier (0.25–4×, unset = 1×).
  flowLineFrom: z.string().optional(),
  flowLineTo: z.string().optional(),
  flowLineFromFace: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  flowLineToFace: z.enum(['top', 'bottom', 'left', 'right']).optional(),
  flowLineWidthExtra: z.number().min(0).max(32).optional(),
  flowLineDuration: z.number().min(0.2).max(10).optional(),
  flowLineSpeed: z.number().min(0.25).max(4).optional(),
  flowLineColor: colorTokenSchema.optional(),
  flowLineAltColor: colorTokenSchema.optional(),
  flowLineAlternateColors: z.boolean().optional(),
  flowLineShowArrow: z.boolean().optional(),

  // D-pad: nine fixed segments + a labels toggle. All optional and
  // additive — old documents load unchanged.
  dpadSegments: z.array(dpadSegmentSchema).max(9).optional(),
  dpadShowLabels: z.boolean().optional(),

  // Alert symbol: condition preset + cavity texts + sweep speed.
  // All optional and additive — old documents load unchanged.
  alertCondition: alertConditionSchema.optional(),
  alertText: z.string().optional(),
  subText: z.string().optional(),
  alertSpeed: z.number().min(0.25).max(4).optional(),
  alertDisplay: z.enum(['symbol', 'band']).optional(),
  alertBandGrow: z.number().min(1).max(4).optional(),
  alertBandStyle: z.enum(['sweep', 'crawl']).optional(),

  // Group wrapper (mini-plan Phase 3): the ids of the widgets inside
  // the group. All optional and additive — old documents load
  // unchanged. A group with no resolvable children renders at its
  // stored rect; dangling ids are warnings, never errors.
  groupChildren: z.array(z.string().min(1)).optional(),
  // Show the group's dotted frame + label tab in Live Preview and
  // exports. Default off (unset = hidden) — the frame is an editing
  // aid; the editor canvas always shows it regardless.
  showFrameInPreview: z.boolean().optional(),

  // Status strip (Phase 3, §3.4)
  stripItems: z.array(statusStripItemSchema).max(STATUS_STRIP_MAX_ITEMS).optional(),
  showClock: z.boolean().optional(),

  // Line / Area Chart (Phase 7, §3.5). All optional and additive —
  // old documents load unchanged.
  chartSeries: z.array(lineChartSeriesSchema).max(LINE_CHART_MAX_SERIES).optional(),
  chartTimeRange: lineChartTimeRangeSchema.optional(),
  chartShowArea: z.boolean().optional(),
  chartShowMinMax: z.boolean().optional(),

  // Typography options (Phase 1, §4.1). Positive numbers only — no hard
  // readability minimum is enforced; warnings live in the editor instead.
  fontSize: z.number().positive().max(500).optional(),
  labelSize: z.number().positive().max(500).optional(),
  sublabelSize: z.number().positive().max(500).optional(),
  fontSizePercent: z.number().min(1).max(100).optional(),
  stretch: z.number().min(1).max(100).optional(),
  lineHeight: z.number().min(0.5).max(3).optional(),
  fontWeight: z.union([z.literal(400), z.literal(600), z.literal(700)]).optional(),
  letterSpacing: z.number().min(-5).max(50).optional(),

  // OpenSolarPi render hint (Phase 8, §6.2). Export metadata only.
  renderHint: openSolarPiRenderHintSchema.optional(),
});

const typeScaleSchema = z.object({
  base: z.number().min(8).max(32),
  ratio: z.union([z.literal(1.2), z.literal(1.25)]),
});

const canvasConfigSchema = z.object({
  title: z.string(),
  columns: z.number().int().min(1).max(64),
  rows: z.number().int().min(1).max(64),
  rowHeight: z.number().int().min(8).max(256),
  gap: z.number().int().min(0).max(64),
  themeId: themeIdSchema,
  customTheme: customThemeSchema.optional(),
  snapToGrid: z.boolean().optional(),
  typeScale: typeScaleSchema.optional(),
  targetWidth: z.number().int().min(320).max(3840).optional(),
  targetHeight: z.number().int().min(240).max(2160).optional(),
});

const layoutVersionSchema = z.union([z.literal(1), z.literal(2)]).optional();

export const layoutDocumentSchema = z.object({
  version: layoutVersionSchema,
  // Export target marker (Phase 8, §6.2). Only present on documents
  // produced by the OpenSolarPi export; a plain save has no target.
  target: z.literal('opensolarpi').optional(),
  config: canvasConfigSchema,
  widgets: z.array(widgetSchema),
});

function formatIssues(error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const path = issue.path.length > 0 ? issue.path.join('.') : '(document)';
    if (path === 'version') {
      return 'version: unsupported layout version (expected 1 or 2)';
    }
    return `${path}: ${issue.message}`;
  });
}

/**
 * Validate an unknown value as a layout document and migrate it to v2.
 * Accepts v1 (no version, or version 1) and v2. Throws LayoutImportError
 * with named issues for anything else — never silently accepts bad input.
 */
export function parseLayoutDocument(value: unknown): LayoutDocument {
  const result = layoutDocumentSchema.safeParse(value);
  if (!result.success) {
    throw new LayoutImportError(
      'Invalid layout document.',
      formatIssues(result.error),
    );
  }
  return migrateLayoutDocument(result.data);
}

/** Stamp a validated document as v2. v1 documents load unchanged.
 * Also migrates legacy Phase 3/5 free-text power-flow node bindings
 * (plain strings) to structured `{ source: 'demo', path }` bindings,
 * so the old documents keep working under the §5.1 model. */
export function migrateLayoutDocument(
  doc: z.infer<typeof layoutDocumentSchema>,
): LayoutDocument {
  const { version: _version, ...rest } = doc;
  void _version;
  // version first: keeps a parse→serialize round-trip text-stable, so the
  // Studio's file-sync dirty check (serialized-text comparison) and the
  // MCP server's on-disk writes don't re-order the document on first save.
  const migrated: LayoutDocument = {
    version: LAYOUT_VERSION,
    ...rest,
    widgets: rest.widgets.map((w) => {
      if (!w.nodes) return w as LayoutDocument['widgets'][number];
      return {
        ...w,
        nodes: w.nodes.map((n) => {
          if (typeof n.binding !== 'string') return n;
          const { binding, ...nodeRest } = n;
          return { ...nodeRest, binding: { source: 'demo' as const, path: binding } };
        }),
      } as LayoutDocument['widgets'][number];
    }),
  };
  return migrated;
}

/** Parse a JSON string into a migrated v2 layout document. */
export function parseLayoutJson(raw: string): LayoutDocument {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (err) {
    throw new LayoutImportError(
      `Invalid JSON: ${err instanceof Error ? err.message : 'unparseable input'}`,
    );
  }
  return parseLayoutDocument(parsed);
}
