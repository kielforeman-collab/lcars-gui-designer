export type LcarsThemeId =
  | 'classic'
  | 'picard'
  | 'voyager'
  | 'lower-decks'
  | 'lower-decks-padd'
  | 'nemesis-blue'
  | 'red-alert';

export type LcarsColorToken =
  | 'primary'
  | 'secondary'
  | 'accent'
  | 'info'
  | 'highlight'
  | 'muted'
  | 'ice'
  | 'alert';

export interface LcarsThemePalette {
  id: LcarsThemeId;
  name: string;
  era: string;
  background: string;
  textOnDark: string;
  textOnBlock: string;
  defaultSound: 'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key';
  colors: Record<LcarsColorToken, string>;
  colorLabels: Record<LcarsColorToken, string>;
}

export type WidgetCategory = 'structure' | 'controls' | 'telemetry' | 'displays';

export type WidgetType =
  | 'elbow'
  | 'bar'
  | 'text-bar'
  | 'bar-panel'
  | 'cap'
  | 'button'
  | 'flatside-button'
  | 'button-group'
  | 'keypad'
  | 'slider'
  | 'toggle'
  | 'accordion'
  | 'readout'
  | 'bar-graph'
  | 'gauge'
  | 'cascade'
  | 'status-list'
  | 'bullet-list'
  | 'schematic'
  | 'image-frame'
  | 'emblem'
  | 'clock'
  | 'heading'
  | 'blockquote'
  | 'power-flow'
  | 'hero-readout'
  | 'status-strip';

/**
 * Elbow variant (Phase 2, §3.2). The `corner` field holds the full LCARdS
 * elbow type set: the four corners, the two contained bars (mirrored
 * elbows at both ends), the two open bars (plain horizontal bar, no arms)
 * and the four diagonal caps (straight cuts instead of curves).
 * Names match LCARdS `elbow.type` exactly, so they round-trip to the
 * Home Assistant YAML export unchanged.
 */
export type ElbowCorner =
  | 'top-left'
  | 'top-right'
  | 'bottom-left'
  | 'bottom-right'
  | 'header-contained'
  | 'footer-contained'
  | 'header-open'
  | 'footer-open'
  | 'diagonal-cap-left'
  | 'diagonal-cap-right'
  | 'diagonal-cap-footer-left'
  | 'diagonal-cap-footer-right';

/** Elbow style (Phase 2, §3.2): one elbow, or two concentric elbows with a gap (LCARdS `elbow.style`). */
export type ElbowStyle = 'simple' | 'segmented';
export type CapStyle = 'pill' | 'left' | 'right' | 'square';
export type SchematicPreset = 'msd' | 'warp-core' | 'sensors' | 'deck-plan';
export type SoundPreset = 'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key';

export interface ButtonGroupItem {
  id: string;
  label: string;
  code: string;
  color: LcarsColorToken;
  active?: boolean;
}

export interface BarGraphDatum {
  label: string;
  value: number;
  color: LcarsColorToken;
}

export interface StatusListItem {
  id: string;
  label: string;
  value: string;
  status: 'nominal' | 'caution' | 'alert';
  color: LcarsColorToken;
}

export interface AccordionItem {
  id: string;
  title: string;
  content: string;
  open?: boolean;
}

export interface BulletItem {
  id: string;
  text: string;
  color: LcarsColorToken;
}

/**
 * Power-Flow Schematic node (Phase 3, §3.1). Positions are relative (0–1)
 * so the diagram scales with the widget's grid span. `binding` is a
 * free-text data-source path for now (the structured binding model of §5.1
 * lands in Phase 6); unbound nodes show their demo values.
 */
export type PowerFlowNodeKind =
  | 'solar'
  | 'battery'
  | 'inverter'
  | 'generator'
  | 'load'
  | 'grid';

export type PowerFlowNodeState = 'active' | 'idle' | 'standby' | 'fault';

export interface PowerFlowNode {
  id: string;
  label: string;
  sublabel?: string;
  kind: PowerFlowNodeKind;
  /** Live power in watts (demo value when unbound). The renderer formats
   *  it with formatPower() ("4.82 kW" / "0 W"); `unit` is the unit the
   *  value is stored in (always 'W' today — the binding layer of §5.1
   *  may report in kW later). */
  value: number;
  unit?: string;
  /** Secondary value (e.g. today's kWh, or SoC % for a battery). */
  secondaryValue?: number;
  secondaryUnit?: string;
  state: PowerFlowNodeState;
  binding?: string;
  /** Relative position in the widget, 0–1 (node centre). */
  x: number;
  y: number;
}

export interface PowerFlowEdge {
  from: string; // node id
  to: string; // node id
  label?: string;
  animated?: boolean;
}

/** Power-flow diagram presets (§3.1). */
export type PowerFlowPreset = 'solar-home' | 'solar-battery' | 'grid-tied';

/**
 * Status Strip item (Phase 3, §3.4). Reuses the StatusListItem shape:
 * label + value + severity status + colour token. The strip shows at most
 * 4 items and never becomes an alarm list (see §5.3).
 */
export type StatusStripItem = StatusListItem;

export interface LcarsWidget {
  id: string;
  type: WidgetType;
  col: number; // 1-based grid column start
  row: number; // 1-based grid row start
  colSpan: number;
  rowSpan: number;
  label: string;
  sublabel?: string;
  code?: string;
  entityId?: string;
  color: LcarsColorToken;
  secondaryColor?: LcarsColorToken;
  sound?: SoundPreset;

  // Structural options
  corner?: ElbowCorner;
  elbowBarSize?: number; // px thickness of horizontal arm
  elbowPillarSize?: number; // px width of vertical arm
  // True two-arc elbow options (Phase 2, §3.2). All optional: unset falls
  // back to the classic LCARS proportions, so existing layouts don't change.
  elbowStyle?: ElbowStyle; // 'simple' (default) or 'segmented' (double elbow)
  elbowOuterCurve?: number; // px outer corner radius; unset = half the pillar width
  elbowInnerCurve?: number; // px inner corner radius; unset = half the outer (or outer minus bar, see elbowGeometry)
  elbowGap?: number; // px gap between the two elbows when segmented; default 4
  elbowDiagonalAngle?: number; // degrees, 0–90; cut angle for diagonal-cap variants; default 45
  capStyle?: CapStyle;
  orientation?: 'horizontal' | 'vertical';
  align?: 'left' | 'center' | 'right';
  notchPosition?: 'top' | 'bottom';

  // Interactive options
  active?: boolean;
  value?: number;
  min?: number;
  max?: number;
  unit?: string;
  onLabel?: string;
  offLabel?: string;
  items?: ButtonGroupItem[];
  accordionItems?: AccordionItem[];
  keypadFooterLabels?: string[];
  keypadBuffer?: string;

  // Telemetry / Display options
  bars?: BarGraphDatum[];
  statusItems?: StatusListItem[];
  bulletItems?: BulletItem[];
  schematicPreset?: SchematicPreset;
  animated?: boolean;
  cascadeCols?: number;
  cascadeBullets?: boolean;
  bodyText?: string;
  imageUrl?: string;

  // Power-flow schematic (Phase 3, §3.1). Node/edge model; positions are
  // relative (0–1). `powerFlowPreset` records which preset the widget was
  // created from; applying a preset replaces nodes/edges wholesale.
  powerFlowPreset?: PowerFlowPreset;
  nodes?: PowerFlowNode[];
  edges?: PowerFlowEdge[];

  // Status strip (Phase 3, §3.4). At most 4 items; `showClock` adds a live
  // clock as the last strip cell. Reuses the StatusListItem shape.
  stripItems?: StatusStripItem[];
  showClock?: boolean;

  // Typography options (Phase 1, §4.1). All optional: unset falls back to
  // the widget's current hardcoded sizes, so existing layouts don't change.
  // Sizes are freely adjustable — there is NO hard minimum in code. Below
  // 16px a readability warning shows; below 12px a stronger accessibility
  // warning shows. Warnings never block.
  fontSize?: number; // px, the widget's primary value
  labelSize?: number; // px, label
  sublabelSize?: number; // px, sublabel / unit / code
  fontSizePercent?: number; // zone-fill: capitals fill this % of the zone height (bar labels)
  stretch?: number; // zone-fill: letters spread across this % of the zone width
  lineHeight?: number;
  fontWeight?: 400 | 600 | 700;
  letterSpacing?: number; // px
}

/** Global type scale: modular scale off `base` with `ratio`. */
export interface TypeScale {
  base: number;
  ratio: 1.2 | 1.25;
}

export interface CanvasConfig {
  title: string;
  columns: number;
  rows: number;
  rowHeight: number;
  gap: number;
  themeId: LcarsThemeId;
  /** Global type scale (§4.1). Unset = base 16, ratio 1.25. */
  typeScale?: TypeScale;
  /** Canvas preset target size in px (§4.2). Unset = Custom (fluid stage). */
  targetWidth?: number;
  targetHeight?: number;
}

export interface LayoutDocument {
  /** Schema version. Absent (or 1) = v1; 2 = v2. See src/utils/layoutSchema.ts. */
  version?: 1 | 2;
  config: CanvasConfig;
  widgets: LcarsWidget[];
}

export interface PaletteCatalogItem {
  type: WidgetType;
  name: string;
  category: WidgetCategory;
  description: string;
  defaultColSpan: number;
  defaultRowSpan: number;
  createDefault: (id: string, col: number, row: number) => LcarsWidget;
}

export interface LayoutTemplate {
  id: string;
  name: string;
  description: string;
  summary: string;
  document: LayoutDocument;
}
