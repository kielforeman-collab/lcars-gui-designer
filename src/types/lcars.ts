export type LcarsThemeId = 'classic' | 'picard' | 'voyager' | 'lower-decks' | 'red-alert';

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
  colors: Record<LcarsColorToken, string>;
  colorLabels: Record<LcarsColorToken, string>;
}

export type WidgetCategory = 'structure' | 'controls' | 'telemetry' | 'displays';

export type WidgetType =
  | 'elbow'
  | 'bar'
  | 'cap'
  | 'button'
  | 'button-group'
  | 'slider'
  | 'toggle'
  | 'readout'
  | 'bar-graph'
  | 'gauge'
  | 'cascade'
  | 'status-list'
  | 'schematic'
  | 'clock'
  | 'heading';

export type ElbowCorner = 'top-left' | 'top-right' | 'bottom-left' | 'bottom-right';
export type CapStyle = 'pill' | 'left' | 'right' | 'square';
export type SchematicPreset = 'msd' | 'warp-core' | 'sensors' | 'deck-plan';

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

  // Structural options
  corner?: ElbowCorner;
  elbowBarSize?: number; // px thickness of horizontal arm
  elbowPillarSize?: number; // px width of vertical arm
  capStyle?: CapStyle;
  orientation?: 'horizontal' | 'vertical';
  align?: 'left' | 'center' | 'right';

  // Interactive options
  active?: boolean;
  value?: number;
  min?: number;
  max?: number;
  unit?: string;
  onLabel?: string;
  offLabel?: string;
  items?: ButtonGroupItem[];

  // Telemetry / Display options
  bars?: BarGraphDatum[];
  statusItems?: StatusListItem[];
  schematicPreset?: SchematicPreset;
  animated?: boolean;
  cascadeCols?: number;
  bodyText?: string;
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
