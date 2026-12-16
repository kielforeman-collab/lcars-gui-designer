import { LAYOUT_TEMPLATES } from '../../src/data/templates';
import { WIDGET_CATALOG, getCatalogItem } from '../../src/data/catalog';
import {
  LCARS_THEME_LIST,
  parseCustomThemeJson,
  resolveTheme,
} from '../../src/data/themes';
import type {
  CustomTheme,
  LcarsWidget,
  LayoutDocument,
  WidgetType,
} from '../../src/types/lcars';
import {
  CANVAS_PRESETS,
  applyCanvasPreset,
  getLayoutReadabilityIssues,
  getThemeContrastIssues,
} from '../../src/utils/typography';
import { exportToLcardsYaml, exportToStandaloneHtml } from '../../src/utils/exporters';
import {
  clampRect,
  createWidgetId,
  duplicateOffsetSlot,
  findOpenSlot,
  rectsOverlap,
} from '../../src/utils/grid';
import { parseLayoutJson } from '../../src/utils/layoutSchema';

/**
 * Pure layout operations for the MCP server (§7.2). Each function takes a
 * document and returns the change; the store owns validation + persistence
 * (see store.ts `apply` — every mutation is re-validated against the v2
 * schema before anything is written).
 *
 * Overlap policy (§7.2 decision): MCP moves/adds never reject overlaps —
 * the editor's `clampRect` allows them too. Overlaps are returned as
 * warnings so the caller can see them, exactly like the Studio does.
 */

export interface OpWarning {
  code: 'overlap' | 'locked' | 'clamped';
  message: string;
}

export interface OpResult<T = unknown> {
  ok: boolean;
  data?: T;
  warnings: OpWarning[];
  error?: string;
}

export function ok<T>(data: T, warnings: OpWarning[] = []): OpResult<T> {
  return { ok: true, data, warnings };
}

export function fail<T = never>(error: string): OpResult<T> {
  return { ok: false, warnings: [], error };
}

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function overlapWarnings(
  doc: LayoutDocument,
  widget: LcarsWidget,
  excludeId?: string,
): OpWarning[] {
  const others = doc.widgets.filter(
    (w) => w.id !== widget.id && w.id !== excludeId && rectsOverlap(w, widget),
  );
  if (others.length === 0) return [];
  return [
    {
      code: 'overlap',
      message: `Widget overlaps ${others
        .map((w) => `"${w.label || w.type}" (${w.id})`)
        .join(', ')} — the Studio allows overlaps; check the layout in the editor.`,
    },
  ];
}

function findWidget(doc: LayoutDocument, id: string): LcarsWidget {
  const widget = doc.widgets.find((w) => w.id === id);
  if (!widget) throw new Error(`No widget with id "${id}".`);
  return widget;
}

function requireEditable(widget: LcarsWidget): void {
  if (widget.locked) {
    throw new Error(
      `Widget "${widget.label || widget.type}" (${widget.id}) is locked — unlock it in the Studio first.`,
    );
  }
}

/** Deep-copy a widget, regenerating every nested id so the copy is distinct. */
export function duplicateWidgetCopy(source: LcarsWidget, newId: string): LcarsWidget {
  const copy = clone(source);
  copy.id = newId;
  const reId = (items?: { id: string }[]) =>
    items?.forEach((item) => {
      item.id = createWidgetId('i');
    });
  reId(copy.items);
  reId(copy.accordionItems);
  reId(copy.statusItems);
  reId(copy.bulletItems);
  if (copy.nodes) {
    const remap = new Map<string, string>();
    copy.nodes.forEach((node) => {
      const next = createWidgetId('n');
      remap.set(node.id, next);
      node.id = next;
    });
    copy.edges?.forEach((edge) => {
      edge.from = remap.get(edge.from) ?? edge.from;
      edge.to = remap.get(edge.to) ?? edge.to;
    });
  }
  return copy;
}

export interface AddWidgetInput {
  type: WidgetType;
  col?: number;
  row?: number;
  colSpan?: number;
  rowSpan?: number;
  label?: string;
  sublabel?: string;
  color?: LcarsWidget['color'];
  props?: Record<string, unknown>;
}

/**
 * Every field a widget may carry (the LcarsWidget shape). Patch
 * validation checks against this full list — not against the keys a
 * particular widget happens to have, because optional fields (typography,
 * elbow curves, power-flow nodes…) are often absent until set.
 */
export const WIDGET_FIELD_NAMES = new Set([
  'id',
  'type',
  'col',
  'row',
  'colSpan',
  'rowSpan',
  // Sub-grid offsets (eighths of a cell, 0–7): patchable like any other
  // optional field; clampRect carries them through move/resize, and a
  // whole-cell MCP move/resize keeps the widget's existing offsets.
  'colOff',
  'rowOff',
  'colSpanOff',
  'rowSpanOff',
  'label',
  'sublabel',
  'code',
  'entityId',
  'binding',
  'color',
  'secondaryColor',
  'sound',
  'locked',
  'hidden',
  'padding',
  'opacity',
  'corner',
  'elbowBarSize',
  'elbowPillarSize',
  'elbowStyle',
  'elbowOuterCurve',
  'elbowInnerCurve',
  'elbowGap',
  'elbowDiagonalAngle',
  'capStyle',
  'orientation',
  'align',
  'notchPosition',
  'active',
  'value',
  'min',
  'max',
  'unit',
  'onLabel',
  'offLabel',
  'items',
  'accordionItems',
  'keypadFooterLabels',
  'keypadBuffer',
  'bars',
  'statusItems',
  'bulletItems',
  'schematicPreset',
  'animated',
  'cascadeCols',
  'cascadeBullets',
  'bodyText',
  'imageUrl',
  'emblemVariant',
  'powerFlowPreset',
  'nodes',
  'edges',
  // Power-flow flow lines + per-string graphs (sub-grid follow-up).
  'flowWidthExtra',
  'flowAlternateColors',
  'flowShowArrow',
  'stringGraphs',
  'hiddenStrings',
  // Generic power node (mini-plan Phase 1).
  'powerNodeKind',
  'powerNodeRole',
  'powerNodeState',
  'powerNodeModel',
  'powerNodeSpecLines',
  'powerNodeSecondaryValue',
  'powerNodeSecondaryUnit',
  'powerNodeShowIcon',
  'powerNodeShowSecondary',
  'powerNodeShowStrings',
  'powerNodeShowGraph',
  'powerNodeShowState',
  // Flow line (mini-plan Phase 2).
  'flowLineFrom',
  'flowLineTo',
  'flowLineFromFace',
  'flowLineToFace',
  'flowLineWidthExtra',
  'flowLineDuration',
  'flowLineSpeed',
  'flowLineColor',
  'flowLineAltColor',
  'flowLineAlternateColors',
  'flowLineShowArrow',
  // Group wrapper (mini-plan Phase 3).
  'groupChildren',
  'showFrameInPreview',
  'stripItems',
  'showClock',
  // D-pad (borrowed from LCARdS).
  'dpadSegments',
  'dpadShowLabels',
  // Alert symbol (borrowed from LCARdS).
  'alertCondition',
  'alertText',
  'subText',
  'alertSpeed',
  'alertDisplay',
  'alertBandGrow',
  'alertBandStyle',
  // Line / Area Chart (Phase 7, §3.5).
  'chartSeries',
  'chartTimeRange',
  'chartShowArea',
  'chartShowMinMax',
  'fontSize',
  'labelSize',
  'sublabelSize',
  'fontSizePercent',
  'stretch',
  'lineHeight',
  'fontWeight',
  'letterSpacing',
]);

export function addWidget(
  doc: LayoutDocument,
  input: AddWidgetInput,
): { widget: LcarsWidget; warnings: OpWarning[] } {
  const item = getCatalogItem(input.type);
  const id = createWidgetId();
  const colSpan = input.colSpan ?? item.defaultColSpan;
  const rowSpan = input.rowSpan ?? item.defaultRowSpan;
  let rect: { col: number; row: number };
  if (input.col !== undefined && input.row !== undefined) {
    rect = clampRect({ col: input.col, row: input.row, colSpan, rowSpan }, doc.config);
  } else {
    rect = findOpenSlot(doc.widgets, colSpan, rowSpan, doc.config);
  }
  const widget = item.createDefault(id, rect.col, rect.row);
  widget.colSpan = Math.min(colSpan, doc.config.columns);
  widget.rowSpan = rowSpan;
  if (input.label !== undefined) widget.label = input.label;
  if (input.sublabel !== undefined) widget.sublabel = input.sublabel;
  if (input.color !== undefined) widget.color = input.color;
  if (input.props) {
    // Only known widget fields may be set; unknown keys are rejected
    // rather than silently dropped, so a typo can't vanish.
    for (const [key, value] of Object.entries(input.props)) {
      if (!WIDGET_FIELD_NAMES.has(key)) {
        throw new Error(`Unknown widget field "${key}" for type "${input.type}".`);
      }
      (widget as unknown as Record<string, unknown>)[key] = value;
    }
  }
  doc.widgets.push(widget);
  const warnings = overlapWarnings(doc, widget);
  return { widget, warnings };
}

export function updateWidget(
  doc: LayoutDocument,
  id: string,
  patch: Record<string, unknown>,
): { widget: LcarsWidget; warnings: OpWarning[] } {
  const widget = findWidget(doc, id);
  requireEditable(widget);
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'id') throw new Error('A widget id cannot be changed.');
    if (!WIDGET_FIELD_NAMES.has(key)) {
      throw new Error(`Unknown widget field "${key}" for type "${widget.type}".`);
    }
    (widget as unknown as Record<string, unknown>)[key] = value;
  }
  const clamped = clampRect(widget, doc.config);
  Object.assign(widget, clamped);
  const warnings = overlapWarnings(doc, widget);
  return { widget, warnings };
}

export function moveWidget(
  doc: LayoutDocument,
  id: string,
  col: number,
  row: number,
): { widget: LcarsWidget; warnings: OpWarning[] } {
  const widget = findWidget(doc, id);
  requireEditable(widget);
  const clamped = clampRect(
    { col, row, colSpan: widget.colSpan, rowSpan: widget.rowSpan },
    doc.config,
  );
  const warnings: OpWarning[] = [];
  if (clamped.col !== col || clamped.row !== row) {
    warnings.push({
      code: 'clamped',
      message: `Move clamped to column ${clamped.col}, row ${clamped.row} (canvas is ${doc.config.columns}×${doc.config.rows}).`,
    });
  }
  Object.assign(widget, clamped);
  warnings.push(...overlapWarnings(doc, widget));
  return { widget, warnings };
}

export function resizeWidget(
  doc: LayoutDocument,
  id: string,
  colSpan: number,
  rowSpan: number,
): { widget: LcarsWidget; warnings: OpWarning[] } {
  const widget = findWidget(doc, id);
  requireEditable(widget);
  const clamped = clampRect(
    { col: widget.col, row: widget.row, colSpan, rowSpan },
    doc.config,
  );
  const warnings: OpWarning[] = [];
  if (clamped.colSpan !== colSpan || clamped.rowSpan !== rowSpan) {
    warnings.push({
      code: 'clamped',
      message: `Resize clamped to ${clamped.colSpan}×${clamped.rowSpan} (canvas is ${doc.config.columns} columns).`,
    });
  }
  Object.assign(widget, clamped);
  warnings.push(...overlapWarnings(doc, widget));
  return { widget, warnings };
}

export function removeWidget(
  doc: LayoutDocument,
  id: string,
): { removed: LcarsWidget } {
  const widget = findWidget(doc, id);
  doc.widgets = doc.widgets.filter((w) => w.id !== id);
  return { removed: widget };
}

export function duplicateWidget(
  doc: LayoutDocument,
  id: string,
): { widget: LcarsWidget; warnings: OpWarning[] } {
  const source = findWidget(doc, id);
  const slot = duplicateOffsetSlot(doc.widgets, source, doc.config);
  const copy = duplicateWidgetCopy(source, createWidgetId());
  copy.col = slot.col;
  copy.row = slot.row;
  doc.widgets.push(copy);
  const warnings = overlapWarnings(doc, copy);
  return { widget: copy, warnings };
}

export function setTheme(
  doc: LayoutDocument,
  input: { themeId?: string; customTheme?: unknown },
): { themeId: string; themeName: string } {
  if (input.customTheme !== undefined) {
    // Validate through the same parser the Studio's theme import uses.
    const custom: CustomTheme = parseCustomThemeJson(
      JSON.stringify(input.customTheme),
    );
    doc.config.themeId = 'custom';
    doc.config.customTheme = custom;
    return { themeId: 'custom', themeName: custom.name };
  }
  if (!input.themeId) {
    throw new Error('Provide themeId or customTheme.');
  }
  const theme = LCARS_THEME_LIST.find((t) => t.id === input.themeId);
  if (!theme) {
    throw new Error(
      `Unknown theme "${input.themeId}". Known themes: ${LCARS_THEME_LIST.map((t) => t.id).join(', ')}, or pass a customTheme object.`,
    );
  }
  doc.config.themeId = theme.id;
  delete doc.config.customTheme;
  return { themeId: theme.id, themeName: theme.name };
}

export function setCanvas(
  doc: LayoutDocument,
  input: {
    preset?: string;
    columns?: number;
    rows?: number;
    rowHeight?: number;
    gap?: number;
    title?: string;
  },
): { config: LayoutDocument['config'] } {
  if (input.preset !== undefined) {
    const preset = CANVAS_PRESETS.find((p) => p.id === input.preset);
    if (!preset) {
      throw new Error(
        `Unknown canvas preset "${input.preset}". Known presets: ${CANVAS_PRESETS.map((p) => p.id).join(', ')}.`,
      );
    }
    Object.assign(doc.config, applyCanvasPreset(preset));
  }
  if (input.columns !== undefined) doc.config.columns = input.columns;
  if (input.rows !== undefined) doc.config.rows = input.rows;
  if (input.rowHeight !== undefined) doc.config.rowHeight = input.rowHeight;
  if (input.gap !== undefined) doc.config.gap = input.gap;
  if (input.title !== undefined) doc.config.title = input.title;
  return { config: doc.config };
}

export interface ValidateResult {
  valid: boolean;
  schemaIssues: string[];
  readabilityIssues: ReturnType<typeof getLayoutReadabilityIssues>;
  contrastIssues: ReturnType<typeof getThemeContrastIssues>;
  widgetCount: number;
}

export function validateLayout(doc: LayoutDocument): ValidateResult {
  let schemaIssues: string[] = [];
  try {
    parseLayoutJson(JSON.stringify(doc));
  } catch (err) {
    schemaIssues =
      err instanceof Error ? [err.message] : ['Document failed schema validation.'];
  }
  return {
    valid: schemaIssues.length === 0,
    schemaIssues,
    readabilityIssues: getLayoutReadabilityIssues(doc.widgets),
    contrastIssues: getThemeContrastIssues(resolveTheme(doc.config)),
    widgetCount: doc.widgets.length,
  };
}

export type ExportFormat = 'json' | 'html' | 'yaml';

export function exportLayout(doc: LayoutDocument, format: ExportFormat): string {
  switch (format) {
    case 'json':
      return JSON.stringify(doc, null, 2);
    case 'html':
      return exportToStandaloneHtml(doc);
    case 'yaml':
      return exportToLcardsYaml(doc);
    default:
      throw new Error(`Unknown export format "${format as string}". Use json, html, or yaml.`);
  }
}

export function importLayout(raw: string): LayoutDocument {
  return parseLayoutJson(raw);
}

export function applyTemplate(templateId: string): LayoutDocument {
  const template = LAYOUT_TEMPLATES.find((t) => t.id === templateId);
  if (!template) {
    throw new Error(
      `Unknown template "${templateId}". Known templates: ${LAYOUT_TEMPLATES.map((t) => t.id).join(', ')}.`,
    );
  }
  return clone(template.document);
}

export function listTemplates() {
  return LAYOUT_TEMPLATES.map((t) => ({
    id: t.id,
    name: t.name,
    description: t.description,
    summary: t.summary,
    widgetCount: t.document.widgets.length,
    themeId: t.document.config.themeId,
  }));
}

export function listThemes() {
  return LCARS_THEME_LIST.map((t) => ({
    id: t.id,
    name: t.name,
    era: t.era,
    colors: t.colors,
  }));
}

export function listWidgetTypes() {
  return WIDGET_CATALOG.map((item) => ({
    type: item.type,
    name: item.name,
    category: item.category,
    description: item.description,
    defaultColSpan: item.defaultColSpan,
    defaultRowSpan: item.defaultRowSpan,
  }));
}
