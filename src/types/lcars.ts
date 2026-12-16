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
  | 'dpad'
  | 'alert-symbol'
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
  | 'power-node'
  | 'flow-line'
  | 'group'
  | 'hero-readout'
  | 'status-strip'
  | 'line-chart';

/**
 * OpenSolarPi render hint (Phase 8, §6.2). Attached per widget by the
 * OpenSolarPi export so the renderer on the other side knows what to do
 * with the widget. It is export metadata, not layout: the Studio never
 * edits it, and it is recomputed from the widget type on every export.
 *
 * - `component`: a real OpenSolarPi PWA component renders this widget.
 *   The component names are the ones that exist in the PWA today
 *   (`web/src/lib/components/`); the plan's §6.2 examples (`MetricCard`,
 *   `PowerFlowDiagram`) do not exist and are never used here.
 * - `chrome`: pure LCARS frame decoration — the renderer's theme draws
 *   it, no component is involved, and it is not a warning.
 * - `unmapped`: no OpenSolarPi component renders this widget yet. The
 *   export still includes the widget (never silently dropped); the
 *   Export modal lists it as a warning with the reason.
 */
export type OpenSolarPiRenderHint =
  | {
      kind: 'component';
      target: 'pwa';
      component: string;
      note?: string;
    }
  | { kind: 'chrome'; note: string }
  | { kind: 'unmapped'; reason: string };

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
  /** Optional live binding (§5.1, Phase 6): the value follows the data
   *  source in Live Preview; the static `value` is the demo value. */
  binding?: WidgetBinding;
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
 * structured data binding (§5.1, Phase 6); unbound nodes show their demo
 * values. A legacy free-text binding string from Phase 3/5 documents is
 * migrated to `{ source: 'demo', path }` on import (see layoutSchema).
 */
export type PowerFlowNodeKind =
  | 'solar'
  | 'battery'
  | 'inverter'
  | 'generator'
  | 'load'
  | 'grid';

export type PowerFlowNodeState = 'active' | 'idle' | 'standby' | 'fault';

/**
 * Structured data binding (Phase 6, §5.1). Replaces the free-text
 * `binding?` string the power-flow nodes carried in Phase 3.
 *
 * - `source`: which live data source the path reads from.
 * - `path`: a dot-path into the source's snapshot (`totals.pv_power_w`,
 *   `battery_bank.soc_pct`, `inverters[0].pv_total_power_w` for
 *   OpenSolarPi; a Home Assistant entity id for `home-assistant`;
 *   a demo-snapshot key for `demo`).
 * - `format`: how the raw value is displayed. `number` formats with
 *   `decimals` + `unit`; `percent` appends `%`; `word` shows the raw
 *   value as text (modes, states, names).
 * - `thresholds`: numeric warn/alert levels that drive the widget's
 *   status colour (value >= alert → alert, >= warn → caution).
 *
 * A widget with a binding and no live connection shows its demo value
 * with a "demo" marker in the editor, and `—` (not a frozen number) in
 * Live Preview when the data is stale. Never present stale data as live.
 */
export type BindingSource = 'home-assistant' | 'opensolarpi' | 'demo';
export type BindingFormat = 'number' | 'percent' | 'word';

export interface WidgetBinding {
  source: BindingSource;
  path: string;
  format?: BindingFormat;
  unit?: string;
  decimals?: number;
  /**
   * Multiply the raw value by this before display (0.001 renders API
   * watts as kW). Thresholds apply to the scaled value. Percent/word
   * bindings never scale. Adopted from the known-path catalog when a
   * path is picked in the Inspector.
   */
  scale?: number;
  thresholds?: { warn?: number; alert?: number };
}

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
  binding?: WidgetBinding;
  /**
   * Inverter model for an inverter node (e.g. 'RX-12K') — drives the
   * taller node's spec lines and the mini pictogram of the physical
   * unit. Unknown models show the generic unit silhouette and no spec
   * lines. Falls back to the sublabel when unset.
   */
  model?: string;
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
export type PowerFlowPreset = 'solar-home' | 'solar-battery' | 'grid-tied' | 'opensolarpi-schematic';

/**
 * Generic power node (mini-plan Phase 1). A standalone node widget —
 * one box that can be a source, sink, storage or converter, with
 * toggleable content blocks. It replaces the six fixed PowerFlowNodeKinds
 * for new layouts; the old `power-flow` widget keeps its own model.
 * The role preset (Solar / Battery / Inverter / Generator / Load / Grid)
 * fills in the defaults — see POWER_NODE_ROLE_PRESETS in powerFlow.ts.
 */
export type PowerNodeRole = 'source' | 'sink' | 'storage' | 'converter';

/**
 * Flow line (mini-plan Phase 2). A flow line is a first-class component
 * that connects two widgets: it references them by id and attaches to a
 * connector face (a face midpoint — same rule as the old power-flow
 * widget, so a taller node still connects exactly at its edge) on each.
 * The line follows its endpoints: moving or resizing either widget
 * re-routes it. Deleting an endpoint leaves a dangling line that warns,
 * never an error. Flow power comes from the source (from) widget's
 * value — lines carry no power of their own.
 */
export type FlowLineFace = 'top' | 'bottom' | 'left' | 'right';

/**
 * D-pad segment (borrowed from LCARdS — see src/utils/dpad.ts for the
 * attribution). Nine fixed segments: four directional arrows, four
 * diagonal corners, and the centre. The Studio has no runtime actions:
 * `action` is a stored tap-action name, carried into the YAML export
 * for Home Assistant and never executed here.
 */
export type DpadSegmentId =
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'up-left'
  | 'up-right'
  | 'down-left'
  | 'down-right'
  | 'center';

export interface DpadSegment {
  id: DpadSegmentId;
  label: string;
  /** Demo/static state when unbound — the live state comes from `binding`. */
  active?: boolean;
  /** Fill when the segment is active (default: the widget's colour). */
  color?: LcarsColorToken;
  /** Fill when the segment is inactive (default: muted). */
  inactiveColor?: LcarsColorToken;
  /** Structured live-data binding (§5.1, Phase 6): the segment lights
   *  up from the bound value ("on" / non-zero = active). */
  binding?: WidgetBinding;
  /** Tap-action name (e.g. `media_player.volume_up`) — stored
   *  metadata for the YAML export, never executed by the Studio. */
  action?: string;
}

/**
 * Status Strip item (Phase 3, §3.4). Reuses the StatusListItem shape:
 * label + value + severity status + colour token. The strip shows at most
 * 4 items and never becomes an alarm list (see §5.3).
 */
export type StatusStripItem = StatusListItem;

/**
 * Line / Area Chart series (Phase 7, §3.5). One time-ordered history,
 * oldest first. `values` is the demo history (24 points by default —
 * see `demoSeriesValues`); a bound series keeps that history in the
 * editor/Demo mode and appends its live value as the newest point in
 * Live Preview. A series with no stored values plots the generated
 * demo curve for its index.
 */
export type LineChartTimeRange = '1h' | '6h' | '24h' | '7d';

export interface LineChartSeries {
  id: string;
  label: string;
  color: LcarsColorToken;
  /** Demo history, oldest first. Unset = generated demo curve. */
  values?: number[];
  /** Structured live-data binding (§5.1, Phase 6): the newest point
   *  follows the data source in Live Preview; stale/error shows `—`
   *  in the legend and dims the series, never a frozen number. */
  binding?: WidgetBinding;
}

/**
 * Alert condition (borrowed from LCARdS — see src/utils/alertSymbol.ts
 * for the attribution). The six LCARdS alert presets; the condition
 * drives the symbol's colours and default texts.
 */
export type AlertCondition =
  | 'red'
  | 'yellow'
  | 'blue'
  | 'green'
  | 'gray'
  | 'black';

export interface LcarsWidget {
  id: string;
  type: WidgetType;
  col: number; // 1-based grid column start
  row: number; // 1-based grid row start
  colSpan: number;
  rowSpan: number;
  /**
   * Sub-grid offsets in eighths of a cell (0–7). The main grid stays
   * whole cells; each cell divides into 8 sub-cells so a widget can be
   * placed or sized in 1/8 steps — e.g. to sit a pill button flush
   * along an elbow sweep, which the coarse main grid cannot do. Absent
   * (or 0) = exactly on the main grid, so existing documents load
   * unchanged. Off-main-grid is information, not an error.
   */
  colOff?: number;
  rowOff?: number;
  colSpanOff?: number;
  rowSpanOff?: number;
  label: string;
  sublabel?: string;
  code?: string;
  entityId?: string;
  /** Structured live-data binding (§5.1, Phase 6). `entityId` is kept
   *  for the Home Assistant YAML export and for older documents; when
   *  the binding source is `home-assistant`, the Inspector keeps
   *  `entityId` in sync with the binding path. */
  binding?: WidgetBinding;
  color: LcarsColorToken;
  secondaryColor?: LcarsColorToken;
  sound?: SoundPreset;

  // Editing options (Phase 4, §4.3). `locked` widgets can't be moved,
  // resized or edited until unlocked. `hidden` widgets are excluded from
  // Live Preview and from the HTML/YAML exports, but stay in the
  // document (the JSON save keeps them). `padding` is an inner inset in
  // px and `opacity` a 0–1 multiplier — both are escape hatches, not the
  // normal way to lay out, and default to unset (0 px / fully opaque).
  locked?: boolean;
  hidden?: boolean;
  padding?: number;
  opacity?: number;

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
  // Emblem component variant (emblem / image-frame widgets). Unset =
  // legacy imageUrl rendering, so old layouts are unchanged.
  emblemVariant?: import('../utils/emblemArt').EmblemVariant;

  // Power-flow schematic (Phase 3, §3.1). Node/edge model; positions are
  // relative (0–1). `powerFlowPreset` records which preset the widget was
  // created from; applying a preset replaces nodes/edges wholesale.
  powerFlowPreset?: PowerFlowPreset;
  nodes?: PowerFlowNode[];
  edges?: PowerFlowEdge[];
  // Power-flow flow lines: `flowWidthExtra` adds px to every edge
  // (default 0; the base is 3 px at rest, 9 px at reference power), and
  // `flowAlternateColors` alternates the animated dashes between the
  // kind colour and a second accent (default on). `flowShowArrow`
  // hides the arrowhead entirely (default on) — at big widths the
  // scaled-up arrow can look odd, so a clean line is an option.
  flowWidthExtra?: number;
  flowAlternateColors?: boolean;
  flowShowArrow?: boolean;
  // Per-string solar graphs: `stringGraphs` shows a little bar per MPPT
  // string inside solar nodes (default on); `hiddenStrings` lists the
  // string indexes (0-based) toggled off. The count follows the data
  // (the `mppts` array length — 4 on the RX-12K), not a fixed number.
  stringGraphs?: boolean;
  hiddenStrings?: number[];

  // Generic power node (mini-plan Phase 1). A standalone node widget:
  // role + preset kind + state + the shared `value`/`unit` fields +
  // `binding`. Content blocks are individually toggleable; unset means
  // the role preset's defaults. `powerNodeKind` records which preset the
  // node was created from (it gates the solar-only string bars).
  powerNodeKind?: PowerFlowNodeKind;
  powerNodeRole?: PowerNodeRole;
  powerNodeState?: PowerFlowNodeState;
  // Inverter model (e.g. 'RX-12K') — drives the spec lines and the mini
  // pictogram. Unknown models get no spec lines (never invented).
  powerNodeModel?: string;
  // Explicit spec lines, one spec per line. Unset = derive from the
  // model, one spec per line; unknown model = no lines.
  powerNodeSpecLines?: string[];
  powerNodeSecondaryValue?: number;
  powerNodeSecondaryUnit?: string;
  powerNodeShowIcon?: boolean;
  powerNodeShowSecondary?: boolean;
  powerNodeShowStrings?: boolean;
  powerNodeShowGraph?: boolean;
  powerNodeShowState?: boolean;

  // Flow line (mini-plan Phase 2). A standalone line connecting two
  // widgets by id, attached to a connector face on each. It is rendered
  // as an overlay spanning the endpoints (see CanvasStage), not inside
  // its own grid cell — its stored col/row is only the fallback position
  // for the dangling-endpoint warning. Width/speed/colour follow the
  // old power-flow edge rules; `flowLineDuration` overrides the derived
  // animation cycle (seconds, unset = derive from power). Colours
  // default from the source widget (its kind colours for a power node,
  // else its own colour). `animated` is the shared master switch.
  flowLineFrom?: string;
  flowLineTo?: string;
  /** Free (disconnected) end positions in fractional grid units
   *  (col/row space, e.g. {x: 4.5, y: 9.25}). Set when an end is
   *  dragged off its node and dropped on empty canvas; the line stays
   *  visible and clickable there until the end is dragged onto a
   *  node (AutoConnect) or re-picked in the Inspector. */
  flowLineFromFree?: { x: number; y: number };
  flowLineToFree?: { x: number; y: number };
  flowLineFromFace?: FlowLineFace;
  flowLineToFace?: FlowLineFace;
  flowLineWidthExtra?: number; // extra px on top of the derived width
  flowLineDuration?: number; // animation cycle in seconds; unset = derive
  flowLineSpeed?: number; // animation speed multiplier (0.25–4×); unset = 1×
  flowLineColor?: LcarsColorToken;
  flowLineAltColor?: LcarsColorToken;
  // Alternate the animated dashes between the base and alt colours
  // (default on — same as the old power-flow widget).
  flowLineAlternateColors?: boolean;
  // Hide the arrowhead entirely (default on) — at big widths the
  // scaled-up arrow can look odd, so a clean line is an option.
  flowLineShowArrow?: boolean;

  // D-pad (borrowed from LCARdS — see src/utils/dpad.ts). Nine fixed
  // segments; `dpadSegments` always holds all nine when present, and
  // the renderer fills any missing segment with its default, so a
  // document storing only some segments still renders a full pad.
  // Segment labels are drawn inside the segments; `dpadShowLabels`
  // hides them (default on).
  dpadSegments?: DpadSegment[];
  dpadShowLabels?: boolean;

  // Alert symbol (borrowed from LCARdS — see src/utils/alertSymbol.ts).
  // The condition preset drives the colours and the default texts;
  // `alertText` / `subText` are the two lines inside the shield cavity
  // (editable — picking a condition re-applies the preset texts).
  // `alertSpeed` is the sweep speed multiplier (0.25–4×, unset = 1×);
  // the shared `animated` flag is the master switch (unset = on).
  alertCondition?: AlertCondition;
  alertText?: string;
  subText?: string;
  alertSpeed?: number;
  // Band display mode (LCARdS `display: band` — see
  // src/utils/alertBand.ts): the same alert content as a row of
  // flashing dashes across the cell with the emblem in the middle.
  // `alertBandGrow` is the dash swell as the flash passes (1–4×,
  // unset = 2×) and only applies to the `sweep` style; the speed
  // comes from `alertSpeed` and the master switch from `animated`,
  // exactly as for the symbol.
  alertDisplay?: 'symbol' | 'band';
  alertBandGrow?: number;
  // Band animation style (unset = 'sweep', so old layouts are
  // unchanged): `sweep` flashes each dash toward white AND swells
  // it in height as the flash passes; `crawl` keeps every dash at a
  // fixed height and only the colour crawls along the band — the
  // original LCARdS look Kiel asked for.
  alertBandStyle?: 'sweep' | 'crawl';

  // Group wrapper (mini-plan Phase 3). A group holds `children` —
  // the ids of the widgets inside it. Any first-class component can
  // be a child (power nodes, flow lines, pill buttons, anything).
  // The group's frame is derived from its children's bounding box
  // (see groupFrameRect in utils/groups), so the stored col/row is
  // only the fallback for an empty group. v1: no nesting — a group
  // cannot contain a group — and no collapse.
  groupChildren?: string[];
  // Show the group's dotted frame + label tab in Live Preview and
  // exports. Default off (unset = hidden): the frame is an editing
  // aid, and the editor canvas always shows it regardless of this
  // flag — it only gates the preview/export rendering.
  showFrameInPreview?: boolean;

  // Status strip (Phase 3, §3.4). At most 4 items; `showClock` adds a live
  // clock as the last strip cell. Reuses the StatusListItem shape.
  stripItems?: StatusStripItem[];
  showClock?: boolean;

  // Line / Area Chart (Phase 7, §3.5). `chartSeries` holds up to 4
  // series (label + colour + optional demo history + optional live
  // binding each); `chartTimeRange` sets the x-axis labels only — the
  // plotted points are each series' own history. `chartShowArea`
  // fills under the line at low opacity (default on); `chartShowMinMax`
  // shows the min/max labels on the y axis (default on).
  chartSeries?: LineChartSeries[];
  chartTimeRange?: LineChartTimeRange;
  chartShowArea?: boolean;
  chartShowMinMax?: boolean;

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

  /**
   * OpenSolarPi render hint (Phase 8, §6.2). Export metadata, attached
   * by `exportToOpenSolarPi` and recomputed on every export — never
   * edited in the Inspector and never MCP-patchable.
   */
  renderHint?: OpenSolarPiRenderHint;
}

/** A user-defined theme (Phase 4, §4.5). Same shape as a built-in
 *  palette, but with a free-form id and a name the user chose. Custom
 *  themes live on the layout document (`CanvasConfig.customTheme`), not
 *  globally, so a layout is self-contained. */
export interface CustomTheme {
  id: string;
  name: string;
  era: string;
  background: string;
  textOnDark: string;
  textOnBlock: string;
  defaultSound: 'beep1' | 'beep2' | 'beep3' | 'beep4' | 'picard-key';
  colors: Record<LcarsColorToken, string>;
  colorLabels: Record<LcarsColorToken, string>;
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
  /** Built-in theme, or 'custom' for the document's own theme (§4.5). */
  themeId: LcarsThemeId | 'custom';
  /** The document's custom theme; only meaningful when themeId is 'custom'. */
  customTheme?: CustomTheme;
  /** Global type scale (§4.1). Unset = base 16, ratio 1.25. */
  typeScale?: TypeScale;
  /** Canvas preset target size in px (§4.2). Unset = Custom (fluid stage). */
  targetWidth?: number;
  targetHeight?: number;
  /** Snap-to-grid for drag/resize (§4.3). Unset = on. When off, a dragged
   *  widget follows the pointer smoothly and snaps only on release. */
  snapToGrid?: boolean;
}

export interface LayoutDocument {
  /** Schema version. Absent (or 1) = v1; 2 = v2. See src/utils/layoutSchema.ts. */
  version?: 1 | 2;
  /**
   * Export target marker (Phase 8, §6.2). Only present on documents
   * produced by the OpenSolarPi export; a plain save has no target.
   * The OpenSolarPi renderer uses it to confirm the document is meant
   * for it before rendering.
   */
  target?: 'opensolarpi';
  config: CanvasConfig;
  widgets: LcarsWidget[];
}

/**
 * Named-layout store (Phase 4, §4.4). A map of name → document, replacing
 * the single `lcards_studio_layout_v1` key with a versioned store.
 * `activeName` is the layout currently open in the editor.
 */
export interface LayoutStore {
  version: 2;
  activeName: string;
  layouts: Record<string, LayoutDocument>;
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
