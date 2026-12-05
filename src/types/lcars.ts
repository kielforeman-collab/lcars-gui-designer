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
  | 'blockquote';

export type ElbowCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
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
}

export interface CanvasConfig {
  title: string;
  columns: number;
  rows: number;
  rowHeight: number;
  gap: number;
  themeId: LcarsThemeId;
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
