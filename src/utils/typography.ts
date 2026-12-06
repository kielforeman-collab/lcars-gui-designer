import type { CanvasConfig, LcarsThemePalette, LcarsWidget, TypeScale, WidgetType } from '../types/lcars';

/**
 * Typography system — Phase 1 (§4.1) and canvas presets (§4.2).
 *
 * The type scale is a modular scale off `base` (default 16 px) with ratio
 * 1.25 (major third) or 1.2 (minor third, dense dashboards). Named steps are
 * computed from base/ratio, then clamped to the readability minimums for
 * their role, so the default scale reproduces the plan's table exactly:
 * caption 12, label 14, body 16, title 20, heading 25, display 31, hero 39.
 *
 * Kiel's decision (Dec 5, 2026): the label role defaults to 16 px (the body
 * step) for new widgets. Sizes are freely adjustable — there is NO hard
 * minimum in code. Below 16 px a readability warning shows; below 12 px a
 * stronger accessibility warning shows. Warnings never block.
 */

export const CAP_HEIGHT_RATIO = 0.86; // Antonio, per LCARdS text model

export type TypeStepName =
  | 'caption'
  | 'label'
  | 'body'
  | 'title'
  | 'heading'
  | 'display'
  | 'hero';

export const TYPE_STEP_NAMES: TypeStepName[] = [
  'caption',
  'label',
  'body',
  'title',
  'heading',
  'display',
  'hero',
];

/** Readability minimums per step role (px). Steps never compute below these. */
const STEP_MINIMUMS: Record<TypeStepName, number> = {
  caption: 12,
  label: 14,
  body: 16,
  title: 16,
  heading: 16,
  display: 16,
  hero: 16,
};

/** Steps below the body, in ratio steps, used to derive caption/label. */
const STEP_OFFSETS: Record<TypeStepName, number> = {
  caption: -2,
  label: -1,
  body: 0,
  title: 1,
  heading: 2,
  display: 3,
  hero: 4,
};

export const DEFAULT_TYPE_SCALE: TypeScale = { base: 16, ratio: 1.25 };

export function getTypeScale(config: CanvasConfig): TypeScale {
  return config.typeScale ?? DEFAULT_TYPE_SCALE;
}

/** Named type steps in px for a scale. Defaults reproduce the plan's table. */
export function getTypeSteps(scale: TypeScale = DEFAULT_TYPE_SCALE): Record<TypeStepName, number> {
  const out = {} as Record<TypeStepName, number>;
  for (const name of TYPE_STEP_NAMES) {
    const computed = Math.round(scale.base * Math.pow(scale.ratio, STEP_OFFSETS[name]));
    out[name] = Math.max(computed, STEP_MINIMUMS[name]);
  }
  return out;
}

export function resolveTypeStep(
  step: TypeStepName,
  scale: TypeScale = DEFAULT_TYPE_SCALE,
): number {
  return getTypeSteps(scale)[step];
}

// ---------------------------------------------------------------------------
// Per-widget typography roles
// ---------------------------------------------------------------------------

export type TypographyRole = 'value' | 'label' | 'sublabel';

export interface RoleSizes {
  value?: number;
  label?: number;
  sublabel?: number;
}

/**
 * Which text roles each widget type supports. The renderer maps each role to
 * the widget's primary text (value), its label, and its sublabel/unit/code.
 */
export const WIDGET_TYPOGRAPHY_ROLES: Record<WidgetType, TypographyRole[]> = {
  elbow: ['label', 'sublabel'],
  bar: ['label', 'sublabel'],
  'text-bar': ['label'],
  'bar-panel': ['label'],
  cap: ['label'],
  button: ['label', 'sublabel'],
  'flatside-button': ['label', 'sublabel'],
  'button-group': ['label', 'sublabel'],
  keypad: ['label', 'value', 'sublabel'],
  slider: ['label', 'value'],
  toggle: ['label', 'sublabel'],
  accordion: ['label', 'sublabel'],
  readout: ['value', 'label', 'sublabel'],
  'bar-graph': ['value', 'label', 'sublabel'],
  gauge: ['value', 'label', 'sublabel'],
  cascade: ['value', 'label', 'sublabel'],
  'status-list': ['value', 'label'],
  'power-flow': ['value', 'label', 'sublabel'],
  'power-node': ['value', 'label', 'sublabel'],
  // Flow line (mini-plan Phase 2): only its label text renders — the
  // label role is the line label, sized from sublabel like the old
  // power-flow edge labels.
  'flow-line': ['label', 'sublabel'],
  // D-pad (borrowed from LCARdS): segment labels use the label role,
  // the caption under the pad uses the sublabel role.
  dpad: ['label', 'sublabel'],
  // Alert symbol (borrowed from LCARdS): the alert line inside the
  // shield uses the label role, the condition line and the caption
  // under the symbol use the sublabel role.
  'alert-symbol': ['label', 'sublabel'],
  // Group wrapper (mini-plan Phase 3): only its label tab renders.
  group: ['label'],
  'hero-readout': ['value', 'label', 'sublabel'],
  'status-strip': ['value', 'label'],
  // Line / Area Chart (Phase 7, §3.5): the legend values use the value
  // role, the header and series labels the label role, the axis ticks
  // and min/max labels the sublabel role.
  'line-chart': ['value', 'label', 'sublabel'],
  'bullet-list': ['value', 'label'],
  schematic: ['value', 'label'],
  'image-frame': ['label'],
  emblem: ['label', 'sublabel'],
  clock: ['value', 'label', 'sublabel'],
  heading: ['label', 'sublabel'],
  blockquote: ['label', 'sublabel'],
};

/**
 * Today's hardcoded sizes, in px, per widget type and role. These are the
 * fallbacks when a widget has no explicit typography field, so existing
 * layouts render exactly as before Phase 1.
 */
export const DEFAULT_ROLE_SIZES: Record<WidgetType, Required<RoleSizes>> = {
  elbow: { value: 14, label: 14, sublabel: 10 },
  bar: { value: 24, label: 24, sublabel: 11 },
  'text-bar': { value: 30, label: 30, sublabel: 12 },
  'bar-panel': { value: 14, label: 14, sublabel: 12 },
  cap: { value: 14, label: 14, sublabel: 12 },
  button: { value: 16, label: 16, sublabel: 11 },
  'flatside-button': { value: 16, label: 16, sublabel: 10 },
  'button-group': { value: 14, label: 14, sublabel: 10 },
  keypad: { value: 12, label: 12, sublabel: 10 },
  slider: { value: 14, label: 14, sublabel: 12 },
  toggle: { value: 14, label: 14, sublabel: 12 },
  accordion: { value: 14, label: 14, sublabel: 12 },
  readout: { value: 30, label: 12, sublabel: 10 },
  'bar-graph': { value: 11, label: 12, sublabel: 9 },
  gauge: { value: 22, label: 12, sublabel: 8 },
  cascade: { value: 11, label: 11, sublabel: 10 },
  'status-list': { value: 11, label: 12, sublabel: 11 },
  // Phase 3 (§3.1/§3.3/§3.4). Power-flow node values are large readouts;
  // the hero value defaults to 64 px (midpoint of the 56–72 px hero range)
  // so it is the largest type on the screen by design.
  'power-flow': { value: 30, label: 16, sublabel: 14 },
  // Generic power node (mini-plan Phase 1): same sizes as a power-flow
  // node, so a node split out of a diagram keeps its look.
  'power-node': { value: 30, label: 16, sublabel: 14 },
  // Flow line (mini-plan Phase 2): label text at the old edge-label
  // size (14 px sublabel); value unused.
  'flow-line': { value: 30, label: 16, sublabel: 14 },
  // D-pad (borrowed from LCARdS): segment labels at 16 px (the Phase 1
  // label default), caption at 14 px. The renderer shrinks a label to
  // fit its segment zone when the pad is small — a render-time fit,
  // never a schema floor.
  dpad: { value: 14, label: 16, sublabel: 14 },
  // Alert symbol (borrowed from LCARdS): the alert line at 16 px (the
  // Phase 1 label default), the condition line and caption at 14 px.
  // The renderer shrinks the cavity texts to fit their zones when the
  // symbol is small — a render-time fit, never a schema floor.
  'alert-symbol': { value: 14, label: 16, sublabel: 14 },
  // Group wrapper (mini-plan Phase 3): only the label tab renders.
  group: { value: 14, label: 14, sublabel: 11 },
  'hero-readout': { value: 64, label: 16, sublabel: 14 },
  'status-strip': { value: 16, label: 16, sublabel: 14 },
  // Line / Area Chart (Phase 7, §3.5): legend values at 16 px (the
  // Phase 1 label default), header at 16 px, axis ticks at 14 px —
  // the axis labels are supplementary, so 14 px is the floor.
  'line-chart': { value: 16, label: 16, sublabel: 14 },
  'bullet-list': { value: 14, label: 12, sublabel: 12 },
  schematic: { value: 11, label: 12, sublabel: 11 },
  'image-frame': { value: 18, label: 18, sublabel: 12 },
  emblem: { value: 20, label: 20, sublabel: 14 },
  clock: { value: 30, label: 12, sublabel: 11 },
  heading: { value: 30, label: 30, sublabel: 12 },
  blockquote: { value: 16, label: 16, sublabel: 14 },
};

/** Which roles support LCARdS zone-fill sizing (fontSizePercent / stretch). */
export const ZONE_FILL_TYPES: WidgetType[] = ['bar', 'text-bar', 'heading'];

export interface ResolvedTypography {
  value: number;
  label: number;
  sublabel: number;
  lineHeight?: number;
  fontWeight?: number;
  letterSpacing?: number;
}

/** Effective text sizes for a widget: explicit fields win, else today's sizes. */
export function resolveTypography(widget: LcarsWidget): ResolvedTypography {
  const defaults = DEFAULT_ROLE_SIZES[widget.type];
  return {
    value: widget.fontSize ?? defaults.value,
    label: widget.labelSize ?? defaults.label,
    sublabel: widget.sublabelSize ?? defaults.sublabel,
    lineHeight: widget.lineHeight,
    fontWeight: widget.fontWeight,
    letterSpacing: widget.letterSpacing,
  };
}

/** Font size for a label that fills `percent`% of a zone `zoneHeightPx` tall.
 *  Percent is clamped to 1–100 (the zod schema enforces the same range on
 *  import); capitals fill `percent`% of the zone at capHeightRatio 0.86. */
export function zoneFillFontSize(zoneHeightPx: number, percent: number): number {
  const clamped = Math.min(100, Math.max(1, percent));
  return (zoneHeightPx * (clamped / 100)) / CAP_HEIGHT_RATIO;
}

// ---------------------------------------------------------------------------
// Readability guardrails (warnings only — never blocking, no hard minimum)
// ---------------------------------------------------------------------------

export type ReadabilitySeverity = 'below-recommended' | 'below-minimum';

export interface ReadabilityIssue {
  widgetId: string;
  widgetLabel: string;
  role: TypographyRole;
  size: number;
  severity: ReadabilitySeverity;
  message: string;
}

/** Recommended floor per role (px) for a 10-inch touchscreen at arm's length. */
export const RECOMMENDED_FLOORS: Record<TypographyRole, number> = {
  value: 16,
  label: 16,
  sublabel: 14,
};

/** Accessibility minimum (px) — below this, essential text is unreadable. */
export const ACCESSIBILITY_MINIMUM = 12;

function issueForRole(
  widget: LcarsWidget,
  role: TypographyRole,
  size: number,
): ReadabilityIssue | null {
  const floor = RECOMMENDED_FLOORS[role];
  if (size >= floor) return null;
  const belowMinimum = size < ACCESSIBILITY_MINIMUM;
  return {
    widgetId: widget.id,
    widgetLabel: widget.label || widget.type,
    role,
    size,
    severity: belowMinimum ? 'below-minimum' : 'below-recommended',
    message: belowMinimum
      ? `${role} is ${size}px — below the 12px accessibility minimum`
      : `${role} is ${size}px — below the recommended ${floor}px for a 10-inch touchscreen at arm's length`,
  };
}

/** Readability issues for one widget's effective sizes. */
export function getWidgetReadabilityIssues(widget: LcarsWidget): ReadabilityIssue[] {
  const t = resolveTypography(widget);
  const roles = WIDGET_TYPOGRAPHY_ROLES[widget.type];
  const issues: ReadabilityIssue[] = [];
  for (const role of roles) {
    const issue = issueForRole(widget, role, t[role]);
    if (issue) issues.push(issue);
  }
  return issues;
}

/** Readability issues across a whole layout. */
export function getLayoutReadabilityIssues(widgets: LcarsWidget[]): ReadabilityIssue[] {
  return widgets.flatMap((w) => getWidgetReadabilityIssues(w));
}

// ---------------------------------------------------------------------------
// WCAG contrast
// ---------------------------------------------------------------------------

function relativeLuminance(hex: string): number {
  const m = hex.replace('#', '').match(/^([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i);
  if (!m) return 0;
  const channels = [m[1], m[2], m[3]].map((c) => {
    const v = parseInt(c, 16) / 255;
    return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
  });
  return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
}

/** WCAG contrast ratio between two hex colours (1–21). */
export function contrastRatio(foreground: string, background: string): number {
  const l1 = relativeLuminance(foreground);
  const l2 = relativeLuminance(background);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

export interface ContrastIssue {
  token: string;
  tokenHex: string;
  textHex: string;
  ratio: number;
  message: string;
}

/**
 * WCAG contrast check for text-on-block colours: the theme's `textOnBlock`
 * against every colour token used as a block background. Flags tokens below
 * the 4.5:1 AA ratio for normal text.
 */
export function getThemeContrastIssues(theme: LcarsThemePalette): ContrastIssue[] {
  const issues: ContrastIssue[] = [];
  for (const [token, hex] of Object.entries(theme.colors)) {
    const ratio = contrastRatio(theme.textOnBlock, hex);
    if (ratio < 4.5) {
      issues.push({
        token,
        tokenHex: hex,
        textHex: theme.textOnBlock,
        ratio: Math.round(ratio * 100) / 100,
        message: `${token} (${hex}) vs text-on-block: ${ratio.toFixed(2)}:1 — below WCAG AA 4.5:1`,
      });
    }
  }
  return issues;
}

// ---------------------------------------------------------------------------
// Canvas presets (§4.2)
// ---------------------------------------------------------------------------

export interface CanvasPreset {
  id: string;
  name: string;
  targetWidth: number;
  targetHeight: number;
  columns: number;
  rows: number;
  gap: number;
}

export const CANVAS_PRESETS: CanvasPreset[] = [
  {
    id: 'pi-10',
    name: 'Pi 10″ · 1024×600',
    targetWidth: 1024,
    targetHeight: 600,
    columns: 12,
    rows: 10,
    gap: 6,
  },
  {
    id: 'pi-101',
    name: 'Pi 10.1″ · 1280×800',
    targetWidth: 1280,
    targetHeight: 800,
    columns: 12,
    rows: 10,
    gap: 6,
  },
  {
    id: 'desktop',
    name: 'Desktop · 1920×1080',
    targetWidth: 1920,
    targetHeight: 1080,
    columns: 16,
    rows: 12,
    gap: 6,
  },
];

export const CUSTOM_PRESET_ID = 'custom';

/** Row height that fits `rows` rows into `targetHeight` at `gap` (integer px). */
export function rowHeightForTarget(targetHeight: number, rows: number, gap: number): number {
  return Math.max(8, Math.floor((targetHeight - (rows - 1) * gap) / rows));
}

/** Canvas config patch that applies a preset (target size + grid to fit). */
export function applyCanvasPreset(preset: CanvasPreset): Partial<CanvasConfig> {
  return {
    targetWidth: preset.targetWidth,
    targetHeight: preset.targetHeight,
    columns: preset.columns,
    rows: preset.rows,
    rowHeight: rowHeightForTarget(preset.targetHeight, preset.rows, preset.gap),
    gap: preset.gap,
  };
}

/** Which preset a config matches, or 'custom' when it matches none.
 *  A preset matches only when both the target size and the grid it implies
 *  are intact — editing the grid after applying a preset makes it Custom. */
export function detectCanvasPreset(config: CanvasConfig): string {
  if (config.targetWidth == null || config.targetHeight == null) return CUSTOM_PRESET_ID;
  for (const preset of CANVAS_PRESETS) {
    if (
      preset.targetWidth === config.targetWidth &&
      preset.targetHeight === config.targetHeight &&
      preset.columns === config.columns &&
      preset.rows === config.rows &&
      preset.gap === config.gap &&
      rowHeightForTarget(preset.targetHeight, preset.rows, preset.gap) === config.rowHeight
    ) {
      return preset.id;
    }
  }
  return CUSTOM_PRESET_ID;
}

/** Actual canvas pixel size from the grid settings. Width is null when no
 *  preset/target width is set (the stage is fluid then). */
export function computeCanvasPixelSize(config: CanvasConfig): {
  width: number | null;
  height: number;
} {
  const width = config.targetWidth ?? null;
  const height = config.rows * config.rowHeight + (config.rows - 1) * config.gap;
  return { width, height };
}

/** Does the canvas fit inside a viewport of the given size? Width is only
 *  checked when a target width is set; height always is. */
export function fitsViewport(
  config: CanvasConfig,
  viewportWidth = 1024,
  viewportHeight = 600,
): { fits: boolean; overflowX: number; overflowY: number } {
  const { width, height } = computeCanvasPixelSize(config);
  const overflowX = width == null ? 0 : Math.max(0, width - viewportWidth);
  const overflowY = Math.max(0, height - viewportHeight);
  return {
    fits: overflowX === 0 && overflowY === 0,
    overflowX,
    overflowY,
  };
}
