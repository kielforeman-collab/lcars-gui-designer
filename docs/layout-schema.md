# LCARdS Studio — Layout JSON schema (v2)

The stable layout format shared by LCARdS Studio, its MCP server, and
OpenSolarPi. This document is the contract: any renderer that reads a
`.lcars.json` / `.opensolarpi.json` file should implement this shape, and
any writer should validate against it.

- **Status:** stable as of Phase 8 (main `6eb185b`, Dec 2026). Phases 0–7
  are built into it; the OpenSolarPi export (§6.2) is the only Phase 8
  addition to the format itself.
- **Schema source of truth:** `src/utils/layoutSchema.ts` (zod). If this
  document and the code ever disagree, the code wins — file a bug.
- **Validation:** `parseLayoutJson` / `parseLayoutDocument` in
  `src/utils/layoutSchema.ts`. Invalid documents are rejected with named
  issues, never silently accepted.

## Versioning

- `version` is `1` or `2`, and optional. A document with no `version`
  (or `version: 1`) is v1 and loads unchanged; migration stamps it
  `version: 2` on import. Any other version is rejected.
- **Unknown keys are stripped on parse** (zod's default). A document
  written by a newer Studio still imports — only fields this schema
  knows are validated. Writers must not rely on unknown keys surviving
  a Studio round-trip.
- The schema grows additively: new fields are always optional, so old
  documents keep validating. Nothing in v2 is removed from v1.

## Top-level document

```jsonc
{
  "version": 2,
  "target": "opensolarpi",          // only on OpenSolarPi exports (see below)
  "config": { /* CanvasConfig, below */ },
  "widgets": [ /* LcarsWidget[], below */ ]
}
```

| Field | Type | Notes |
|---|---|---|
| `version` | `1 \| 2`, optional | Absent = v1. Writers should write `2`. |
| `target` | `"opensolarpi"`, optional | Only present on documents produced by the OpenSolarPi export. A plain Studio save has no target. The OpenSolarPi renderer uses it to confirm the document is meant for it. |
| `config` | `CanvasConfig` | Canvas, theme, type scale. |
| `widgets` | `LcarsWidget[]` | Every widget on the canvas, in paint order (array order = z-order). |

## Canvas config

```jsonc
{
  "title": "Power Flow Dashboard",
  "columns": 12, "rows": 10, "rowHeight": 48, "gap": 6,
  "themeId": "picard",
  "snapToGrid": true,
  "typeScale": { "base": 16, "ratio": 1.25 },
  "targetWidth": 1024, "targetHeight": 600
}
```

| Field | Type | Range / values | Notes |
|---|---|---|---|
| `title` | string | — | Layout name; also the download filename slug. |
| `columns` | integer | 1–64 | Grid columns. |
| `rows` | integer | 1–64 | Grid rows. |
| `rowHeight` | integer (px) | 8–256 | Height of one grid row. |
| `gap` | integer (px) | 0–64 | Gap between cells. |
| `themeId` | enum | `classic`, `picard`, `voyager`, `lower-decks`, `lower-decks-padd`, `nemesis-blue`, `red-alert`, `custom` | Built-in theme, or `custom` with `customTheme` below. |
| `customTheme` | object, optional | — | Full palette stored on the document (Phase 4, §4.5), so a layout is self-contained. See [Themes](#themes). |
| `snapToGrid` | boolean, optional | — | Unset = on. Off = smooth pointer drag, snapping only on release. |
| `typeScale` | object, optional | `{ base: 8–32, ratio: 1.2 \| 1.25 }` | Global modular type scale (Phase 1). Unset = base 16, ratio 1.25. |
| `targetWidth` / `targetHeight` | integer (px), optional | 320–3840 / 240–2160 | Canvas preset target size (Phase 1, §4.2): 1024×600 (Pi 10″), 1280×800 (Pi 10.1″), 1920×1080 (desktop). Unset = Custom (fluid stage). |

## Widgets — common fields

Every widget has these. Type-specific fields are listed per feature
below; a widget only carries the fields its type uses.

```jsonc
{
  "id": "w-1",
  "type": "readout",
  "col": 1, "row": 1, "colSpan": 3, "rowSpan": 2,
  "label": "PV PRODUCTION",
  "color": "primary"
}
```

| Field | Type | Notes |
|---|---|---|
| `id` | string, min 1 | Unique per document. Referenced by flow lines (`flowLineFrom`/`flowLineTo`) and groups (`groupChildren`). |
| `type` | enum | One of the 33 types in the [widget table](#widget-types). |
| `col` / `row` | integer ≥ 1 | 1-based grid cell of the widget's top-left corner. |
| `colSpan` / `rowSpan` | integer ≥ 1 | Grid size in whole cells. |
| `colOff` / `rowOff` / `colSpanOff` / `rowSpanOff` | integer 0–7, optional | Sub-grid offsets in eighths of a cell (Phase 8-era sub-grid). Absent or 0 = exactly on the main grid. |
| `label` | string | Primary text. |
| `sublabel` | string, optional | Secondary text. |
| `code` | string, optional | Short code shown on some widgets (e.g. button codes). |
| `entityId` | string, optional | Home Assistant entity id, kept in sync with a `home-assistant` binding path; also used by the YAML export. |
| `binding` | object, optional | Structured live-data binding — see [Bindings](#bindings). |
| `color` | colour token | One of `primary`, `secondary`, `accent`, `info`, `highlight`, `muted`, `ice`, `alert`. |
| `secondaryColor` | colour token, optional | Second colour (e.g. the other side of a split widget). |
| `sound` | enum, optional | `beep1`, `beep2`, `beep3`, `beep4`, `picard-key` — tap sound. |
| `locked` | boolean, optional | Locked widgets can't be moved, resized, or edited until unlocked. |
| `hidden` | boolean, optional | Excluded from Live Preview and from the HTML / YAML / OpenSolarPi exports. Kept in the JSON save. |
| `padding` | integer (px) 0–64, optional | Inner inset — an escape hatch, not the normal layout tool. |
| `opacity` | number 0.05–1, optional | Opacity multiplier — an escape hatch. |
| `renderHint` | object, optional | OpenSolarPi render hint — see [OpenSolarPi export](#opensolarpi-export). Export metadata only. |

### Widget types

33 types. `group` is not in the palette on purpose (an empty group has
no size — groups are made from a multi-select), but it is a real widget
type in documents.

| Type | Category | Renders |
|---|---|---|
| `elbow` | structure | True two-arc LCARS elbow frame (Phase 2). |
| `bar` | structure | Horizontal / vertical LCARS bar. |
| `text-bar` | structure | Bar with a label. |
| `bar-panel` | structure | Framed panel bar. |
| `cap` | structure | Bar end cap (pill / left / right / square). |
| `button` | controls | Pill button. |
| `flatside-button` | controls | Flat-side button. |
| `button-group` | controls | Group of buttons (`items`). |
| `keypad` | controls | Keypad with footer labels and buffer. |
| `dpad` | controls | 9-segment navigation pad (LCARdS). |
| `alert-symbol` | controls | Condition alert shield, symbol or band display (LCARdS). |
| `slider` | controls | Value slider. |
| `toggle` | controls | On/off toggle. |
| `accordion` | controls | Collapsible sections (`accordionItems`). |
| `readout` | telemetry | Label + live value. |
| `bar-graph` | telemetry | Labelled bars (`bars`). |
| `gauge` | telemetry | Arc gauge (single value). |
| `cascade` | telemetry | Cascading readout columns. |
| `status-list` | telemetry | Labelled status rows (`statusItems`). |
| `bullet-list` | displays | Bulleted text (`bulletItems`). |
| `schematic` | displays | Preset schematic (`msd`, `warp-core`, `sensors`, `deck-plan`). |
| `image-frame` | displays | Framed image (`imageUrl`). |
| `emblem` | displays | Starfleet emblem image. |
| `clock` | displays | Live clock. |
| `heading` | displays | Heading text (`bodyText`). |
| `blockquote` | displays | Quoted text (`bodyText`). |
| `power-flow` | telemetry | Power-flow schematic, node/edge model (Phase 3). |
| `power-node` | telemetry | Standalone power node — source / sink / storage / converter. |
| `flow-line` | telemetry | Standalone flow line between two widgets. |
| `group` | structure | Container; children in `groupChildren`. |
| `hero-readout` | telemetry | Large hero value (default 64 px). |
| `status-strip` | telemetry | Up to 4 status items + optional clock (Phase 3). |
| `line-chart` | telemetry | Line / area time-series chart (Phase 7). |

## Widget fields by feature

### Structure — elbows, bars, caps

| Field | Type | Notes |
|---|---|---|
| `corner` | enum | Elbow corner: `top-left`, `top-right`, `bottom-left`, `bottom-right`, `header-contained`, `footer-contained`, `header-open`, `footer-open`, `diagonal-cap-left`, `diagonal-cap-right`, `diagonal-cap-footer-left`, `diagonal-cap-footer-right`. Names match LCARdS `elbow.type` exactly. |
| `elbowBarSize` / `elbowPillarSize` | integer (px) | Bar thickness / pillar width. |
| `elbowStyle` | `simple` \| `segmented` | `segmented` = double elbow with a gap. |
| `elbowOuterCurve` / `elbowInnerCurve` | number (px) 0–500 | Curve radii; unset = classic proportions (outer = half the pillar, inner = half the outer). 0 = square. |
| `elbowGap` | integer (px) 0–50 | Gap between the two elbows when segmented; default 4. |
| `elbowDiagonalAngle` | number 0–90 | Cut angle for diagonal-cap variants; default 45. |
| `capStyle` | `pill` \| `left` \| `right` \| `square` | |
| `orientation` | `horizontal` \| `vertical` | |
| `align` | `left` \| `center` \| `right` | |
| `notchPosition` | `top` \| `bottom` | |

### Interactive — buttons, keypad, toggles

| Field | Type | Notes |
|---|---|---|
| `active` | boolean | Pressed / on state. |
| `value` / `min` / `max` | number | Slider / gauge value and range. |
| `unit` | string | Unit shown beside the value (`kW`, `%`, …). |
| `onLabel` / `offLabel` | string | Toggle labels. |
| `items` | `ButtonGroupItem[]` | `{ id, label, code, color, active? }`. |
| `accordionItems` | `AccordionItem[]` | `{ id, title, content, open? }`. |
| `keypadFooterLabels` | string[] | Footer labels under the keypad. |
| `keypadBuffer` | string | Current keypad input buffer. |

### Telemetry / display content

| Field | Type | Notes |
|---|---|---|
| `bars` | `{ label, value, color }[]` | Bar-graph data. |
| `statusItems` | `StatusListItem[]` | `{ id, label, value, status: nominal \| caution \| alert, color, binding? }` — the static `value` is the demo value when a binding is present. |
| `bulletItems` | `{ text, color }[]` | |
| `schematicPreset` | `msd` \| `warp-core` \| `sensors` \| `deck-plan` | |
| `animated` | boolean | Master animation switch (flow dashes, alert sweep). Unset = on. |
| `cascadeCols` | integer ≥ 1 | Cascade columns. |
| `cascadeBullets` | boolean | |
| `bodyText` | string | Heading / blockquote text. |
| `imageUrl` | string | Image-frame source; unset = the bundled Starfleet emblem. |

### Power flow (Phase 3)

`power-flow` widgets carry a node/edge model. Node positions are
relative (0–1) so the diagram scales with the widget's grid span.
Values are watts; `unit` is the stored unit (`W` today). Edges carry
no power of their own — flow is the source node's value.

```jsonc
{
  "type": "power-flow",
  "powerFlowPreset": "solar-home",
  "nodes": [
    { "id": "solar", "label": "SOLAR ARRAY", "kind": "solar",
      "value": 4820, "unit": "W", "state": "active", "x": 0.1, "y": 0.12 }
  ],
  "edges": [{ "from": "solar", "to": "inverter", "animated": true }]
}
```

| Field | Type | Notes |
|---|---|---|
| `powerFlowPreset` | `solar-home` \| `solar-battery` \| `grid-tied` | Which preset the widget was created from; applying a preset replaces nodes/edges wholesale. |
| `nodes` | `PowerFlowNode[]` | `{ id, label, sublabel?, kind, value, unit?, secondaryValue?, secondaryUnit?, state, binding?, model?, x: 0–1, y: 0–1 }`. `kind` is `solar` \| `battery` \| `inverter` \| `generator` \| `load` \| `grid`; `state` is `active` \| `idle` \| `standby` \| `fault`. `model` (e.g. `RX-12K`) drives the inverter spec lines. A plain-string `binding` is the legacy Phase 3/5 free-text path, migrated to `{ source: 'demo', path }` on import. |
| `edges` | `PowerFlowEdge[]` | `{ from, to, label?, animated? }` — `from`/`to` are node ids. |
| `flowWidthExtra` | number 0–32 | Extra px on every edge (base is 3 px at rest, 9 px at reference power). |
| `flowAlternateColors` | boolean | Alternate the animated dashes between the kind colour and a second accent (default on). |
| `flowShowArrow` | boolean | Hide the arrowhead entirely (default on). |
| `stringGraphs` | boolean | Per-MPPT-string bars inside solar nodes (default on). |
| `hiddenStrings` | integer[] 0–15 | String indexes (0-based) toggled off. |

### Generic power node (mini-plan Phase 1)

A standalone node widget: role + preset kind + state + the shared
`value` / `unit` fields + `binding`. Content blocks are individually
toggleable; unset means the role preset's defaults.

| Field | Type | Notes |
|---|---|---|
| `powerNodeKind` | `solar` \| `battery` \| `inverter` \| `generator` \| `load` \| `grid` | Which preset the node was created from (gates the solar-only string bars). |
| `powerNodeRole` | `source` \| `sink` \| `storage` \| `converter` | |
| `powerNodeState` | `active` \| `idle` \| `standby` \| `fault` | |
| `powerNodeModel` | string | Inverter model (e.g. `RX-12K`) — drives spec lines and the mini pictogram. Unknown models get no spec lines, never invented ones. |
| `powerNodeSpecLines` | string[] | Explicit spec lines, one spec per line. Unset = derive from the model. |
| `powerNodeSecondaryValue` / `powerNodeSecondaryUnit` | number / string | Secondary value (e.g. battery SoC). |
| `powerNodeShowIcon` / `powerNodeShowSecondary` / `powerNodeShowStrings` / `powerNodeShowGraph` / `powerNodeShowState` | boolean | Content-block toggles. |

### Flow line (mini-plan Phase 2)

A standalone line connecting two widgets by id, attached to a
connector face on each. Rendered as an overlay spanning the endpoints,
not inside its own grid cell — its stored col/row is only the fallback
position for the dangling-endpoint warning.

| Field | Type | Notes |
|---|---|---|
| `flowLineFrom` / `flowLineTo` | string | Widget ids. |
| `flowLineFromFace` / `flowLineToFace` | `top` \| `bottom` \| `left` \| `right` | Connector face on each endpoint. |
| `flowLineWidthExtra` | number 0–32 | Extra px on top of the power-derived width. |
| `flowLineDuration` | number (s) 0.2–10 | Animation cycle; unset = derive from power. |
| `flowLineSpeed` | number 0.25–4 | Animation speed multiplier; unset = 1×. |
| `flowLineColor` / `flowLineAltColor` | colour token | Colours; default from the source widget. |
| `flowLineAlternateColors` | boolean | Alternate dashes between base and alt colours (default on). |
| `flowLineShowArrow` | boolean | Hide the arrowhead (default on). |

### D-pad (borrowed from LCARdS)

| Field | Type | Notes |
|---|---|---|
| `dpadSegments` | `DpadSegment[]`, max 9 | `{ id, label, active?, color?, inactiveColor?, binding?, action? }`. `id` is `up`, `down`, `left`, `right`, `up-left`, `up-right`, `down-left`, `down-right`, `center`. The array always holds all nine when present; the renderer fills any missing segment with its default. `action` is a stored tap-action name for the YAML export — the Studio never executes it. |
| `dpadShowLabels` | boolean | Hide segment labels (default on). |

### Alert symbol (borrowed from LCARdS)

The condition preset drives the colours and the default texts.

| Field | Type | Notes |
|---|---|---|
| `alertCondition` | `red` \| `yellow` \| `blue` \| `green` \| `gray` \| `black` | The six LCARdS condition presets. |
| `alertText` / `subText` | string | The two lines inside the shield cavity (editable — picking a condition re-applies the preset texts). |
| `alertSpeed` | number 0.25–4 | Sweep speed multiplier; unset = 1×. |
| `alertDisplay` | `symbol` \| `band` | Band mode shows the same alert as a row of flashing dashes with the emblem in the middle. |
| `alertBandGrow` | number 1–4 | Dash swell as the flash passes (band only); unset = 2×. Dashes rest at one grid row tall (44 px at rowHeight 44 — exactly a 1-row pill button, however tall the band widget is), clamped to the band's drawing area when the widget carries a caption. The effective swell is capped so the swollen dash still fits the band widget's height — in a 1-row band the dash already fills it, so the effective grow is 1. |
| `alertBandStyle` | `sweep` \\| `crawl` | Band animation style; `sweep` flashes and swells, `crawl` keeps a fixed height and only the colour travels. Unset = `sweep`. |

### Group wrapper (mini-plan Phase 3)

| Field | Type | Notes |
|---|---|---|
| `groupChildren` | string[] | Ids of the widgets inside the group. Any first-class component can be a child. No nesting — a group cannot contain a group — and no collapse. The group's frame is derived from its children's bounding box, so the stored col/row is only the fallback for an empty group. |
| `showFrameInPreview` | boolean | Show the group's dotted frame + label tab in Live Preview and exports. Default off (unset = hidden): the frame is an editing aid. |

### Status strip (Phase 3, §3.4)

| Field | Type | Notes |
|---|---|---|
| `stripItems` | `StatusListItem[]`, max 4 | Same row shape as `statusItems` (label / value / status / binding). |
| `showClock` | boolean | Adds a live clock as the last strip cell. |

### Line / area chart (Phase 7, §3.5)

| Field | Type | Notes |
|---|---|---|
| `chartSeries` | `LineChartSeries[]`, max 4 | `{ id, label, color, values?, binding? }`. `values` is the demo history, at most 288 points (24/day over 12 days; the default is 24 points). |
| `chartTimeRange` | `1h` \| `6h` \| `24h` \| `7d` | Sets the x-axis labels only — the plotted points are each series' own history. |
| `chartShowArea` | boolean | Fill under the line at low opacity (default on). |
| `chartShowMinMax` | boolean | Min/max labels on the y axis (default on). |

### Typography (Phase 1, §4.1)

All optional: unset falls back to the widget's built-in sizes, so
existing layouts don't change. Sizes are freely adjustable — there is
**no hard minimum in code**. Below 16 px a readability warning shows;
below 12 px a stronger accessibility warning shows. Warnings never
block, and they never change the stored value.

| Field | Type | Notes |
|---|---|---|
| `fontSize` | number (px), positive, ≤ 500 | The widget's primary value. |
| `labelSize` | number (px), positive, ≤ 500 | Label. |
| `sublabelSize` | number (px), positive, ≤ 500 | Sublabel / unit / code. |
| `fontSizePercent` | number 1–100 | Zone-fill: capitals fill this % of the zone height (bar labels). |
| `stretch` | number 1–100 | Zone-fill: letters spread across this % of the zone width. |
| `lineHeight` | number 0.5–3 | |
| `fontWeight` | `400` \| `600` \| `700` | |
| `letterSpacing` | number (px) −5–50 | |

## Bindings

Structured live-data bindings (Phase 6, §5.1). A binding replaces the
widget's static value with a live one in Live Preview and in
OpenSolarPi; the static value stays as the demo value.

```jsonc
{
  "source": "opensolarpi",
  "path": "totals.pv_power_w",
  "format": "number",
  "unit": "kW",
  "decimals": 2,
  "scale": 0.001,
  "thresholds": { "warn": 8, "alert": 12 }
}
```

| Field | Type | Notes |
|---|---|---|
| `source` | `demo` \| `opensolarpi` \| `home-assistant` | Which snapshot the path reads from. |
| `path` | string, min 1 | Dot-path into the source snapshot (`totals.pv_power_w`, `battery_bank.soc_pct`, `inverters[0].pv_total_power_w` for OpenSolarPi; a Home Assistant entity id for `home-assistant`; a demo-snapshot key for `demo`). The Studio ships a known-path catalog: 43 real OpenSolarPi API paths (read from `telemetry.rs`) and 20 Home Assistant entity ids. |
| `format` | `number` \| `percent` \| `word`, optional | How the raw value is displayed. |
| `unit` | string, optional | Display unit (`kW`, `%`, …). |
| `decimals` | integer 0–6, optional | Display precision. |
| `scale` | positive number, optional | Multiply the raw value before display. The API reports watts while dashboards show kW, so power paths use `scale: 0.001` with `unit: "kW"`. Thresholds apply to the **displayed** (scaled) value. |
| `thresholds` | `{ warn?, alert? }`, optional | Displayed-value thresholds that drive the widget's status colour. |

**Live-data rules every renderer must follow:**

- A stale (> 5 s) or errored binding shows `—`, never a frozen
  number. In the Studio editor a bound widget shows its demo value
  with a DEMO marker instead.
- A percent-bound battery/storage node resolves into its SoC secondary
  value; a power-flow node keeps both the raw numeric (watts, for its
  own formatter) and the scaled display numeric.
- Bindings appear on readout / gauge / hero-readout / slider widgets,
  power-flow nodes, status-list rows, status-strip items, D-pad
  segments, and line-chart series.

## Themes

`themeId` names a built-in theme; `customTheme` (Phase 4, §4.5) holds
a full user-defined palette on the document so a layout is
self-contained. A custom theme is shareable with OpenSolarPi as JSON.

```jsonc
{
  "id": "my-theme", "name": "My Theme", "era": "TNG",
  "background": "#0A0B0E", "textOnDark": "#E6E9F0", "textOnBlock": "#000000",
  "defaultSound": "beep2",
  "colors": { "primary": "#FF9900", "secondary": "#CC6666", "accent": "#FFCC99",
              "info": "#99CCFF", "highlight": "#FFFFCC", "muted": "#666688",
              "ice": "#CCDDFF", "alert": "#FF3333" },
  "colorLabels": { "primary": "Orange", "secondary": "Red", "accent": "Peach",
                   "info": "Blue", "highlight": "Yellow", "muted": "Grey",
                   "ice": "Ice Blue", "alert": "Alert Red" }
}
```

All eight colour tokens are `#rrggbb` hex. Token names must match the
built-ins (`primary`, `secondary`, `accent`, `info`, `highlight`,
`muted`, `ice`, `alert`) so OpenSolarPi and the Studio can share a
theme file.

## OpenSolarPi export

The OpenSolarPi tab in the Export modal (§6.2) emits the same v2
document plus:

- `"target": "opensolarpi"` at the top level, and
- a `renderHint` on every widget (hidden widgets are omitted, like the
  HTML/YAML exports).

```jsonc
{
  "version": 2,
  "target": "opensolarpi",
  "config": { /* … */ },
  "widgets": [
    { "id": "w-1", "type": "power-flow", /* … */,
      "renderHint": { "kind": "component", "target": "pwa", "component": "PowerFlow" } },
    { "id": "w-2", "type": "readout", /* … */,
      "renderHint": { "kind": "unmapped",
                      "reason": "No standalone metric component in the PWA yet — …" } }
  ]
}
```

A `renderHint` is one of three shapes:

| `kind` | Shape | Meaning |
|---|---|---|
| `component` | `{ kind, target: "pwa", component, note? }` | A real OpenSolarPi PWA component renders this widget. `component` is the component's name in `opensolarpi/web/src/lib/components/`. |
| `chrome` | `{ kind, note }` | Pure LCARS frame decoration — the renderer's theme draws it. Not a warning. |
| `unmapped` | `{ kind, reason }` | No OpenSolarPi component renders this widget yet. It still ships in the export (never silently dropped); the Export modal lists it as a warning with the reason. |

### Render-hint table

Built from the PWA components that actually exist. The plan's §6.2
examples (`MetricCard`, `PowerFlowDiagram`) do **not** exist in the
PWA and are never used as hints.

| Widget type | Hint | Component / note |
|---|---|---|
| `power-flow` | component | `PowerFlow` — the power-flow view; `WarpCoreFlow` / `MockupFlow` are its internal diagram variants. |
| `power-node` | component | `PowerFlow` — renders as a node inside the PowerFlow view. |
| `flow-line` | component | `PowerFlow` — renders as a connector inside the PowerFlow view. |
| `line-chart` | component | `UplotChart` — time-series chart. |
| `elbow`, `bar`, `text-bar`, `bar-panel`, `cap`, `emblem` | chrome | LCARS frame; drawn by the renderer's theme. |
| `group` | chrome | Container frame derived from its children; children ship as their own widgets. |
| `readout`, `hero-readout` | unmapped | No standalone metric component in the PWA yet — needs a MetricCard-style component on the OpenSolarPi side. |
| `gauge` | unmapped | No gauge component in the PWA. |
| `bar-graph` | unmapped | No generic bar-chart component (`CellChart` is battery-cell specific; `UplotChart` is time-series). |
| `slider`, `toggle`, `button`, `flatside-button`, `button-group` | unmapped | No per-widget control components — `ControlsView` is a full view, not reusable widgets. |
| `keypad`, `dpad` | unmapped | No keypad / D-pad component in the PWA. |
| `alert-symbol` | unmapped | No alert-symbol component — the Condition Red overlay is not built yet. |
| `status-list`, `status-strip` | unmapped | No status-list / status-strip component in the PWA. |
| `schematic` | unmapped | `WarpCoreFlow` renders the warp-core schematic only; the other presets have no component. |
| `cascade`, `bullet-list`, `accordion` | unmapped | No component in the PWA. |
| `heading`, `blockquote` | unmapped | No text component yet — renders as plain LCARS text once the PWA renderer lands. |
| `clock` | unmapped | No reusable clock component (`KioskFlow` renders one inline). |
| `image-frame` | unmapped | No image-frame component in the PWA. |

### What the OpenSolarPi side still has to build

This document defines the contract; the renderer is tracked in the
OpenSolarPi repo, not here (§6.2):

- A PWA route that loads a v2 layout and renders it with live bindings
  to the daemon API (`/api/v1/metrics`), plus a layout picker
  (built-in screens vs imported layout).
- The unmapped components above — readout / gauge / buttons first, per
  the plan — or the layouts that use them stay warnings.
- Native apps (egui, Slint) cannot embed the React Studio. They
  consume the same v2 JSON through a native renderer implementing the
  subset it needs (power-flow, readout, gauge, buttons first). The JSON
  is the contract; each renderer documents which widget types it
  supports.

The Studio side of the embedding (§6.3): the daemon serves the
Studio's built bundle under `/designer` and the PWA links to it from
Settings. No iframe of the Vercel deployment — the Studio is
self-hosted (fonts bundled, relative base, `BASE_URL` asset paths) so
it works with no internet. Layouts designed in the embedded Studio are
saved to the daemon's file store; the Studio's localStorage remains
the draft store, and "Publish to OpenSolarPi" is an explicit action,
not autosave.

## How the exports differ

| Export | Hidden widgets | `target` / `renderHint` | Notes |
|---|---|---|---|
| JSON save (`.lcars.json`) | Kept | Neither | The full document; load it back from Layouts → Load File. |
| Standalone HTML | Omitted | Neither | Self-contained page; references Google Fonts (not yet self-hosted — see below). |
| LCARdS YAML | Omitted | Neither | Home Assistant `views:` / `cards:`; a HA binding becomes `entity:`, other bindings a `# binding:` comment. |
| OpenSolarPi (`.opensolarpi.json`) | Omitted | Both | The v2 JSON plus the render contract above. |

Known gaps (Phase 8, not yet done):

- The standalone HTML export still links Google Fonts; only the
  Studio bundle itself is self-hosted. A fully offline HTML export
  would need embedded or bundled fonts.
- The OpenSolarPi PWA route, layout picker, and native renderer do
  not exist yet — they are OpenSolarPi-repo work.
- The Crawl band animation style for the alert symbol (PR #28 in the
  Studio repo) is merged, so it is in v2. `alertDisplay` is
  `symbol` | `band`, `alertBandStyle` is `sweep` | `crawl`, with the
  sweep grow in `alertBandGrow`.
