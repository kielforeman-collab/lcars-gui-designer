# LCARdS Studio — Improvement Plan

> **Status:** Approved by Kiel, December 2026. Phases 0–6 complete (Dec 5, 2026 — see §8); Phase 7 partially complete — Line/Area Chart done (Dec 5, 2026, PR #29), Donut Gauge / Segmented Control / Alert Banner remain; Phase 8 complete (Dec 6, 2026 — see §8).
> **Repo:** `kielforeman-collab/lcars-gui-designer` (LCARdS Studio, React 19 + Vite 8 + Tailwind 4).
> **Goal:** make the Studio flexible enough to design real, readable screens — first for a
> 10-inch Pi touchscreen at 1024×600 / 1280×800 — and then to drive OpenSolarPi screens from
> those designs. The end state is: design a screen in the Studio, export a layout, and have
> OpenSolarPi render it live. A second end state is an MCP server so an AI assistant can
> drive the Studio programmatically instead of only through the browser UI.
>
> **Ground rule for all work in this plan:** use the real LCARS dimensions from the
> sources in §1.3. Never invent LCARS geometry. Where the Studio's current rendering
> deviates from those sources, the plan says so explicitly.

## Contents

1. [Where the Studio is today (audit)](#1-where-the-studio-is-today-audit)
2. [Design principles](#2-design-principles)
3. [New components](#3-new-components)
4. [New options](#4-new-options)
5. [Data binding and live preview](#5-data-binding-and-live-preview)
6. [Exports for OpenSolarPi](#6-exports-for-opensolarpi)
7. [MCP server](#7-mcp-server)
8. [Phased build order](#8-phased-build-order)
9. [Decisions needed](#9-decisions-needed)
10. [Appendix A — File map](#appendix-a--file-map)
11. [Appendix B — References](#appendix-b--references)

---

## 1. Where the Studio is today (audit)

Audited read-only against `main` (head `2be006e`, December 2026). File paths below are
repo-relative.

### 1.1 Architecture

- Static Vite SPA, no backend, no server code. Deployed on Vercel (`vercel.json` is a
  plain SPA rewrite to `index.html`). `package.json` has no server dependencies.
- State lives in React state in `src/App.tsx` and is autosaved to one localStorage key,
  `lcards_studio_layout_v1`. There is no file save, no multi-layout library, no URL
  state, no sync of any kind — one layout per browser, per origin.
- Fonts are loaded from Google Fonts in `index.html` (and in standalone HTML exports in
  `src/utils/exporters.ts`): Antonio (LCARS face), JetBrains Mono (data), Plus Jakarta Sans
  (studio chrome). Nothing is self-hosted yet, and audio/image assets under
  `public/assets/aistudio/` are referenced via hardcoded root-relative paths — both must be
  addressed before offline `/designer` embedding (§6.3).
- Themes are exact values taken from the TheLCARS.com v26 CSS files
  (`src/data/themes.ts`).
- There is no README in the repo. `.env.example` only carries a Gemini API key left over
  from the AI Studio origin of the project; nothing in the app reads it today.

### 1.2 Current inventory

**Widgets — 24, in 4 categories** (`src/data/catalog.ts`, types in `src/types/lcars.ts`):

| Category | Widgets |
|---|---|
| Structural Framing (5) | Elbow Sweep, Header Bar, Text Bar, 5-Segment Runner, Endcap Block |
| Interactive Controls (7) | Pill Button, Flatside Button, Sidebar Stack, Picard Keypad, Level Slider, State Switch, LCARS Accordion |
| Telemetry & Data (6) | Sensor Readout, Telemetry Bars, Arc Gauge, Data Cascade, Status Table, LCARS Bullet List |
| Displays & Media (6) | LCARS Image Frame, Starfleet Emblem, MSD Schematic, Stardate Clock, Title Display, LCARS Callout |

**Themes — 7** (`src/data/themes.ts`): Classic (v26), Picard (v26), Voyager (v26),
Lower Decks (v26), Lower Decks PADD (v26), Nemesis Blue (v26), Red Alert. Each theme is
8 colour tokens (`primary`, `secondary`, `accent`, `info`, `highlight`, `muted`, `ice`,
`alert`) plus background and text colours. There is no custom-theme editor.

**Templates — 7** (`src/data/templates.ts`): LCARdS Classic v26, Picard Starfleet
Terminal, Voyager Engineering, Lower Decks PADD, Nemesis Blue Tactical, Smart Home
LCARdS, Blank LCARS Canvas. The default canvas is 12 columns × 11 rows, row height
50 px, gap 6 px.

**Exports** (`src/utils/exporters.ts`, `src/components/builder/ExportModal.tsx`):
- Standalone HTML/CSS — all 24 widgets rendered to static HTML with values baked in.
- LCARdS Home Assistant YAML — widget types mapped to HA card types; `entityId` is
  emitted only where one is set.
- JSON Save / Import — the raw `LayoutDocument` (`{ config, widgets }`), copy or
  download; import validates only that `config` exists and `widgets` is an array.

**Editor** (`src/components/builder/`): drag-to-move and drag-to-resize on a grid
(`CanvasStage.tsx`, `src/utils/grid.ts`), undo/redo, duplicate, delete, keyboard
shortcuts (arrows, Ctrl/Cmd+D, Ctrl/Cmd+Z, Delete), grid overlay toggle, live preview
mode, sound on/off. No zoom, no canvas pixel-size readout, no widget lock/hide,
no z-order control, no alignment/distribution tools, no multi-select.

### 1.3 Sources of truth for LCARS correctness

- TheLCARS.com v26 CSS — the theme values already in `src/data/themes.ts`.
- LCARdS docs (`https://lcards.unimatrix01.ca/`) — the most precise public reference
  for component behaviour: elbow segment model (`bar_width`, `bar_height`,
  `outer_curve`, `inner_curve`; classic rule is outer radius = half the side bar,
  inner radius = half the outer), segmented (double) elbows, and the text model
  (`font_size` in px, `font_size_percent` to fill a zone's height, `stretch` to fill
  its width, `cap_height_ratio` 0.86 for Antonio).
- *Star Trek: The Next Generation Technical Manual* (Sternbach & Okuda, 1991).
- lcarsde (`https://lcarsde.github.io/`) — true two-arc elbow as an SVG path; GPL,
  so take the geometry, not the code.

### 1.4 What is hardcoded today (the flexibility gaps)

Verified in code, not inferred:

1. **No font-size control anywhere.** Every text size in
   `src/components/lcars/LcarsWidgetRenderer.tsx` is a hardcoded Tailwind class
   (`text-2xl sm:text-3xl`, `text-sm`, `text-xs`, …) or a hardcoded SVG `fontSize`
   (8–12 px in the schematic presets). The `LcarsWidget` type
   (`src/types/lcars.ts`) has no typography field at all. Consequences observed in
   practice: a Sensor Readout value is always `text-3xl` (30 px) and its sublabel
   always `text-[10px]`, so widening a heading never makes it bigger and small
   labels render at ~8–12 px at 1024×600 — below the 16 px readability floor for
   arm's-length screens.
2. **Elbow is a border-radius approximation.** `LcarsWidgetRenderer.tsx` renders the
   elbow as a solid `<div>` with `borderRadius: '44px 0 0 0'` (outer) and a
   background-coloured cutout div at 26 px (inner). Radii are hardcoded; only the bar
   thickness (16–64 px) and pillar width (64–220 px) are configurable. It is not the
   true two-arc LCARS curve, and there is no segmented (double) elbow variant.
3. **No power-flow / flow-line widget.** The closest pieces are the MSD Schematic
   (4 fixed presets: `msd`, `warp-core`, `sensors`, `deck-plan`, all with baked-in
   SVG text at 10–12 px) and the 5-Segment Runner used as a divider. There is no
   widget for nodes connected by flow lines, and no animated flow.
4. **No live data binding.** `entityId` is a free-text string on some widgets. Nothing
   polls Home Assistant or any other source; the app has no network client at all.
   Values shown are the static defaults from `src/data/catalog.ts`.
5. **Canvas has no device presets.** Columns is a fixed `<select>` (8, 12, or 16), while
   rows (6–20), row height (32–96 px), and gap (2–18 px) are free numbers in the
   Inspector (`InspectorSidebar.tsx`). Columns use `1fr` inside `max-w-[1280px]` with no
   fixed pixel width, there is no 1024×600, 1280×800 or 1920×1080 preset, and there is no
   readout of the resulting pixel size, so a layout's real-world size is guesswork.
6. **Labels that don't render.** The 5-Segment Runner's `label` is stored but never
   rendered as text — it shows only as a notched divider bar.
7. **Single layout, browser-local only.** One layout in localStorage; no named
   layouts, no folders, no export-on-change, no sharing except manual JSON copy.
8. **No validation on import.** `parseLayoutJson` accepts any object with `config`
   and a `widgets` array; unknown widget types, out-of-range numbers and missing
   fields are not rejected or repaired.
9. **No egui / Rust / native export.** Exports are HTML/CSS, HA YAML and raw JSON.
   Nothing in the repo maps a layout to another renderer.

---

## 2. Design principles

These constrain every item below. If a proposed feature conflicts with one, the
principle wins and the feature is re-scoped.

1. **Readability first, density second.** The primary target is a 10-inch Pi
   touchscreen (1024×600 common, 1280×800 also common) read at arm's length.
   Minimums: 16 px for body/labels, 14 px supplementary, never below 12 px for any
   essential information; WCAG AA contrast (4.5:1 normal text, 3:1 large text);
   touch targets ≥ 44×44 px. When a value cannot fit at a readable size, it moves
   one tap away — it is never shrunk.
2. **LCARS-correct, not LCARS-ish.** Geometry and type come from §1.3. Pill radius is
   half the height; gaps are 4–6 px of black; Antonio is the display face. New
   components must match the existing v26 theme values, not introduce new colours.
3. **One layout document, many renderers.** The JSON layout is the contract. The
   Studio edits it; the standalone HTML export, the HA YAML export, the OpenSolarPi
   renderer and (later) native renderers all consume the same versioned schema.
   No renderer may depend on Studio-only state.
4. **Progressive disclosure over cramming.** Home screen: 5–7 live values only
   (flow powers + SoC% + one status word). Detail lives one tap away. This is the
   pattern 10 of 11 competitor solar-monitor apps converge on, and it is what keeps
   a dense screen readable.
5. **Local-first.** The Studio stays a static app with no required backend. Anything
   that needs a server (MCP, live data) is opt-in, localhost-only by default, and
   the Studio must keep working fully without it.

---

## 3. New components

Priority order is the build order. Each entry names the widget type to add, the model
fields it needs (added to `LcarsWidget` in `src/types/lcars.ts`), and what "done"
means. Effort is rough: S = ~1 day, M = ~2–4 days, L = ~1 week, for one developer
who knows the codebase.

### P0 — needed for the OpenSolarPi Power Flow screen

#### 3.1 Power-Flow Schematic widget (`power-flow`) — M

The missing piece. A node-and-edge diagram widget, not a static picture.

- **Model:** `nodes: { id, label, sublabel, kind: 'solar' | 'battery' | 'inverter' | 'generator' | 'load' | 'grid', value, unit, secondaryValue, secondaryUnit, state: 'active' | 'idle' | 'standby' | 'fault', binding?, x, y }[]` and
  `edges: { from, to, label?, animated? }[]`. Node positions are relative (0–1) so
  the diagram scales with the widget's grid span.
- **Rendering:** SVG inside the widget. Nodes are LCARS-framed boxes (reuse the
  readout frame style); edges are thick flow lines (8 px pipes, 6 px dashes) with
  animated dash offset for direction; flow speed/thickness scales with power
  (sub-linear, capped); idle edges dim below ~50 W; zero flow shows `0 W / IDLE`,
  never a frozen number. One fixed colour per node kind everywhere; direction is
  shown by arrow + word, never by colour or sign alone.
- **Presets:** `solar-home` (Solar → Inverter → Home, Battery, Generator as source),
  `solar-battery` (no generator), `grid-tied` (Solar → Inverter → Home + Grid).
  A preset fills nodes/edges; the user then edits labels and bindings.
- **Bindings:** each node value binds to a data source (§5). In the Studio, unbound
  nodes show their demo values; bound nodes show live values in preview mode.
- **Why first:** every OpenSolarPi screen is a variant of this diagram, and nothing
  in the current 24 widgets can express it. The Dec 2026 Power Flow mockup had to
  fake flow with link pills and a divider bar.

#### 3.2 True two-arc Elbow (`elbow` upgrade, not a new type) — S/M

- Replace the border-radius approximation in `LcarsWidgetRenderer.tsx` with an SVG
  path generator: outer arc + inner arc, two concentric arcs with a gap, following
  the LCARdS segment model — `outerCurve` and `innerCurve` as new optional fields
  (defaults: outer = half the pillar width, inner = half the outer, per the classic
  rule). Keep the existing `elbowBarSize` / `elbowPillarSize` controls.
- Because elbow grid spans have arbitrary aspect ratios while bar/pillar/curve
  sizes are in pixels, a static `viewBox` with `preserveAspectRatio="none"` would
  distort circular arcs into ellipses. Measure the rendered widget box via
  `ResizeObserver` and generate the SVG path at 1:1 pixel coordinates; in standalone
  HTML export (`exporters.ts`), emit pixel dimensions derived from the canvas preset
  (or a minimal inline resize helper).
- Add a `segmented` style option (double elbow, TNG/Picard style) with a `gap`
  field (default 4 px), matching LCARdS `elbow.style: segmented`.
- Add the missing elbow variants as `corner` values or a `variant` field:
  `header-contained`, `footer-contained`, `header-open`, `footer-open`,
  diagonal caps. The LCARdS component manager lists these as the standard set.
- Keep the current div-based rendering as a fallback only if the SVG path work
  slips; do not ship both.
- **Done means:** an elbow at 1024×600 is visually indistinguishable from the
  thelcars.com v26 elbow at the same size, and the radius controls visibly change
  the curve.

#### 3.3 Big Number / Hero Readout (`hero-readout`) — S

- A readout whose **value** is the largest type on the screen by design: value
  size is a per-widget option (see §4.1) with a default that maps to the top of
  the type scale (56–72 px at 1024×600 for SoC%). Label above, unit beside the
  value, sublabel + direction word (`CHARGING` / `DISCHARGING`) below.
- **Why:** the Dec 2026 mockup could not make battery SoC the single largest number
  because every value widget shares one fixed max size. This widget exists to be
  the one largest number, and the type scale (§4.1) guarantees nothing else ties
  with it unless the user explicitly sizes it so.

### P1 — breadth for real screens

#### 3.4 Status Strip (`status-strip`) — S

- A slim, always-visible strip: state word (`NORMAL` / `FAULT` / `STANDBY`), worst
  active alarm only, data-freshness indicator, clock. Maximum 4 items. Severity
  filtered — the strip must never become an alarm list (see §5.3).
- Fields: `items` (up to 4, each with label/value/status/binding), `showClock`.

#### 3.5 Line / Area Chart (`line-chart`) — M

- Time-series chart in LCARS styling (thin coloured line, filled area at low
  opacity, time axis, min/max labels). Fields: `series: { label, color, binding?,
  values? }[]`, `timeRange`, `showArea`, `showMinMax`. Demo data when unbound.
- Distinct from Telemetry Bars (bar chart) and Arc Gauge (single value).

#### 3.6 Donut / Multi-Gauge (`donut-gauge`) — S

- Radial gauge showing a value as a filled arc plus a centre number, with optional
  threshold bands (green/amber/red) and a threshold word. Generalises the Arc
  Gauge, which is single-value with a fixed look. Fields: `thresholds`,
  `showThresholdWord`, `centreLabel`.

#### 3.7 Segmented Control / Tab Bar (`segmented-control`) — S

- A row of pill segments with exactly one active, for switching views inside a
  screen (e.g. Day / Week / Month on Energy). Fields: `items` (label, active),
  `orientation`. The existing Sidebar Stack is vertical navigation; this is
  horizontal in-content switching.

#### 3.8 Alert Banner (`alert-banner`) — S

- A full-width banner for one active condition: severity colour (amber/red only —
  red is fault, never decoration), title, detail line, optional acknowledge
  action. Fields: `severity`, `title`, `detail`, `binding?`, `dismissible`.
  It must be possible to have zero banners on a healthy screen.

### P2 — nice to have

- **Divider / Spacer (`spacer`)** — S. An explicit empty widget with a height, so
  spacing is designed instead of accidental. (Today spacing is only the grid gap.)
- **Circular X/Y Control (`xy-control`)** — M. The classic LCARS circular control,
  as a pre-built SVG (the same approach the LCARS CSS framework uses for its
  special elements). Optional; only if a screen needs it.
- **Video / Camera Frame (`camera-frame`)** — M. Image Frame generalised to a live
  image URL with refresh interval. Only if a screen needs it.
- **Custom widget registration** — L. A documented `registerWidget` hook so a
  downstream app (e.g. OpenSolarPi) can add its own widget types without forking
  the Studio. Defer until the OpenSolarPi export (§6) proves the need.

---

## 4. New options

### 4.1 Typography system (the headline fix) — M, P0

This is the single most important options change. Today there is no typography
control at all (§1.4.1).

- **Per-widget font size.** Add optional fields to `LcarsWidget`:
  `fontSize?: number` (px, for the widget's primary value),
  `labelSize?: number` (px, label), `sublabelSize?: number` (px, sublabel/unit).
  The Inspector gets a Typography section with sliders/inputs for whichever of
  these a widget type supports. The renderer replaces the hardcoded Tailwind text
  classes with these values (falling back to today's sizes when unset, so existing
  layouts don't change).
- **Global type scale.** Add to `CanvasConfig`: `typeScale?: { base: number;
  ratio: number }` with a 1.25 (major third) default and a 1.2 (minor third)
  option for dense dashboards. Named steps, not free numbers, in the UI:
  `caption 12`, `label 14`, `body 16`, `title 20`, `heading 25`, `display 31`,
  `hero 39+`. Every widget's default size maps to a step; the Inspector offers
  steps first and a px override second.
- **Zone-fill sizing.** Adopt the LCARdS model for bar labels: `fontSizePercent`
  (capitals fill a percentage of the zone height) and `stretch` (letters spread
  across a percentage of the zone width), with `capHeightRatio` 0.86 for Antonio.
  This is how a label can exactly fill a bar at any widget size instead of being
  a fixed px that is too small on a big bar and clipped on a small one.
- **Readability guardrails in the editor.** Warn (don't block) when a text role is
  below its floor: label/value below 16 px, sublabel below 14 px, anything
  essential below 12 px. Show the warning inline in the Inspector and as a
  layout-level "readability report" in the Export modal. Replace hardcoded
  `text-black` classes in `LcarsWidgetRenderer.tsx` with `theme.textOnBlock` so
  rendered text matches the theme palette, then add a WCAG contrast check for
  text-on-block colours per theme and flag failures.

  > **Kiel's decision (Dec 5, 2026):** the 16 px label size is the **default,
  > not a hard lock**. Font size is freely adjustable to any value — no floor is
  > enforced in code (no 12 px hard limit either). Going below 16 px shows a
  > readability warning (below the recommended floor for a 10-inch touchscreen
  > at arm's length); below 12 px shows a stronger warning (below the
  > accessibility minimum). Warnings only, never blocking. New widgets ship
  > with `labelSize: 16` (and the other roles at their floors) via the catalog
  > defaults; existing widgets keep today's sizes so saved layouts render
  > unchanged, and the report flags their below-floor sizes.
  >
  > Terminology note: the plan's named type-scale step `label` is 14 px, but
  > the label *role* default for new widgets is 16 px (the `body` step). The
  > step names and the role defaults are different things — don't conflate
  > them.
- **Line height, weight, letter spacing.** Add `lineHeight?`, `fontWeight?`
  (400/600/700 only), `letterSpacing?` as optional per-widget fields, exposed in
  the same Typography section. Keep the palette to two weights by default.
- **Fix the 5-Segment Runner label.** Render its `label` as text (or remove the
  field). A stored-but-invisible label is a bug, not a feature.

### 4.2 Canvas presets and sizing — S, P0

- Add canvas presets to the Canvas Settings section: **Pi 10" 1024×600**,
  **Pi 10.1" 1280×800**, **Desktop 1920×1080**, **Custom**. Because columns use
  `1fr` with no intrinsic pixel width, a preset must record `targetWidth` and
  `targetHeight` on `CanvasConfig`, set `columns`/`rows`/`rowHeight`/`gap` to fit
  that height, and lock the `CanvasStage.tsx` stage frame width to `targetWidth`
  (accounting for stage padding/border).
- Show the computed canvas pixel size live (`targetWidth` × `rows × rowHeight +
  (rows - 1) × gap`) next to the settings, and a "does this fit 1024×600?"
  indicator.
- Add a canvas zoom control (50–150%) for editing large canvases on small screens.
  Zoom is editor-only and never affects the layout document; pointer/drag-and-drop
  coordinate math in `CanvasStage.tsx` (`getCellMetrics`) must divide deltas by
  the active zoom factor.

### 4.3 Grid and editing options — S/M, P1

- Snap-to-grid toggle (on by default) and an align/distribute toolbar (left,
  centre, right, top, middle, equal spacing) for multi-select — which requires
  adding multi-select (shift-click, drag-select) first.
- Widget **lock** (can't move/edit until unlocked) and **hide** (excluded from
  preview/export, kept in the document).
- **Z-order** controls (bring forward / send backward) for overlapping widgets.
- **Padding** per widget (`padding?: number`, px) and **opacity** for decorative
  widgets. Keep both out of the default path — they are escape hatches, not the
  normal way to lay out.
- Duplicate-with-offset, and copy/paste between layouts (via the JSON clipboard
  already in the Export modal).

### 4.4 Layout management — M, P1

- Named layouts stored in localStorage (a map of name → document, replacing the
  single `lcards_studio_layout_v1` key with a versioned store). List, rename,
  duplicate, delete. Migrate the existing single layout automatically on first
  run.
- File save/load (`.lcars.json`) in addition to clipboard, so a layout can live in
  a repo next to the code that renders it. This is the bridge the MCP server (§7)
  and the OpenSolarPi workflow (§6) both stand on.

### 4.5 Themes — S/M, P1

- **Custom theme editor:** duplicate any of the 7 themes, edit the 8 colour
  tokens by hex, name it, save it with the layout document (not globally, so a
  layout is self-contained). Validate contrast for text-on-block as in §4.1.
- **Theme import/export** as JSON, so OpenSolarPi and the Studio can share a
  theme file. The OpenSolarPi app already has the same 6–7 themes; the token
  names must match (`primary`, `secondary`, `accent`, `info`, `highlight`,
  `muted`, `ice`, `alert`).

### 4.6 Elbow and frame options — S, P0 (part of §3.2)

- Expose `outerCurve` / `innerCurve` sliders in the Inspector's Elbow section
  (defaults per the classic rule), a `segmented` toggle with `gap`, and the extra
  corner variants. No new UI paradigm — it extends the existing Elbow section.

---

## 5. Data binding and live preview

### 5.1 Binding model — M, P1

- Extend `entityId` (today a bare string) into a structured, optional binding:
  `binding?: { source: 'home-assistant' | 'opensolarpi' | 'demo'; path: string;
  format?: 'number' | 'percent' | 'word'; unit?: string; decimals?: number;
  thresholds?: { warn: number; alert: number } }`.
- The Inspector gets a Binding section: source picker, path field with
  autocompletion from a known-path list where available, format/unit/decimals,
  threshold values that drive the widget's status colour.
- Unbound widgets keep today's static demo values. A bound widget with no live
  connection shows its demo value with a "demo" marker in the editor, and `—`
  (not a frozen number) in preview when data is stale. Never present stale data
  as live.

### 5.2 Live preview modes — M, P1

- Preview mode gains a data-source switch: **Demo** (today's static values),
  **Home Assistant** (WebSocket, needs URL + token — new settings panel, stored
  locally, never in the layout file), **OpenSolarPi** (REST polling of the daemon
  API, base URL setting, 1–2 s refresh for local use).
- OpenSolarPi first: its API is local, unauthenticated on the LAN by design, and
  it is the incorporation target. Home Assistant second, reusing the existing
  `entityId` convention and the HA YAML export.
- **Browser security constraint:** when the Studio is opened on Vercel over
  HTTPS, browsers block `fetch()` / `ws://` calls to a LAN HTTP daemon (mixed
  content + Chrome Private Network Access). Live preview against a LAN HTTP
  OpenSolarPi or Home Assistant instance therefore requires running the Studio
  locally (or embedded under OpenSolarPi's origin), or enabling TLS + CORS
  (`Access-Control-Allow-Private-Network: true`) on the daemon. Surface a clear
  in-UI hint when a mixed-content/CORS failure occurs.

### 5.3 Alarm discipline

- Status Strip and Alert Banner show the worst active alarm only, severity
  filtered. This is a deliberate guard against the SolarMan failure mode (85% of
  alarms benign, users trained to ignore all of them). Alarm triage UI belongs in
  the app, not in the Studio.

---

## 6. Exports for OpenSolarPi

### 6.1 Layout JSON v2 — M, P0

- Version the schema: add `version: 2` to `LayoutDocument`. v1 documents load
  unchanged (defaults fill the new optional fields). A zod schema
  (`src/utils/layoutSchema.ts`) validates on import and on export; invalid
  documents are rejected with a named error, not silently accepted (§1.4.8).
- **Incremental schema growth:** Phase 0 introduces `version: 2`, zod validation,
  and v1→v2 migration for the *existing* fields rather than speculatively
  freezing unbuilt widget/binding shapes up front. Each subsequent phase extends
  the zod schema as its fields land: typography (§4.1), canvas
  `targetWidth`/`targetHeight` (§4.2), elbow curves (§3.2), new widgets (§3),
  custom theme embedding (§4.5), and bindings (§5.1). The standalone HTML and HA
  YAML exporters must handle every field added in that phase or explicitly ignore
  it — no silent drops.
- Once Phases 1–6 stabilize, finalize and document the stable v2 JSON shape in
  `docs/layout-schema.md` so other renderers can rely on it.

### 6.2 OpenSolarPi export target — M, P1

- Add an **OpenSolarPi** tab to the Export modal. It emits the same v2 JSON plus a
  `target: 'opensolarpi'` marker and a per-widget `renderHint` mapping each
  Studio widget type to the OpenSolarPi component that renders it
  (e.g. `readout` → PWA `MetricCard`, `power-flow` → PWA `PowerFlowDiagram`).
  Widget types with no OpenSolarPi mapping are listed as warnings in the modal,
  not silently dropped.
- The OpenSolarPi side (outside this repo) then needs: a PWA route that loads a
  v2 layout and renders it with live bindings to the daemon API, and a layout
  picker (built-in screens vs imported layout). That work is tracked in the
  OpenSolarPi repo, not here; this plan only defines the contract it consumes.
- Native apps (egui, Slint) cannot embed the React Studio. They consume the same
  v2 JSON through a native renderer that implements the subset of widgets it
  needs (power-flow, readout, gauge, buttons first). The JSON is the contract;
  each renderer documents which widget types it supports.

### 6.3 Incorporation shape (how the Studio lives inside OpenSolarPi)

- The Studio stays a separate static app. OpenSolarPi's daemon serves the Studio's
  built bundle under a route (e.g. `/designer`) and the PWA links to it from
  Settings. No iframe of the Vercel deployment — the point of OpenSolarPi is
  local-first, and the designer must work with no internet.
- **Offline & subpath bundling prerequisites:** before serving under `/designer`
  offline, self-host Antonio, JetBrains Mono, and Plus Jakarta Sans (`.woff2` /
  `@fontsource/*`) instead of relying solely on Google Fonts, configure Vite
  `base: './'` (or configurable `VITE_BASE`), and route all `/assets/aistudio/...`
  audio/image references through `import.meta.env.BASE_URL` so subpath hosting
  does not 404.
- Layouts designed in the embedded Studio are saved to the daemon (file store),
  and the PWA/native apps load them from there. The Studio's localStorage remains
  the draft store; "Publish to OpenSolarPi" is an explicit action, not autosave.
- This phase starts only after §3.1–§3.3, §4.1–§4.2 and §6.1 land — embedding a
  designer that cannot express a power-flow diagram or readable type would bake
  the current limits into OpenSolarPi.

---

## 7. MCP server

### 7.1 What it is

A small separate service — **not** part of the Vite app — that exposes the Studio
as MCP tools so an AI assistant (Muse, Claude Code, Cursor, …) can control the
designer programmatically: create/edit/move widgets, set properties, change theme,
validate and export layouts. This replaces driving the Studio through browser
automation, which is slow, fragile, and cannot see the layout document directly.

### 7.2 Tool surface (proposed)

| Tool | Description |
|---|---|
| `lcars_list_widgets` | List widgets in the current layout (id, type, label, grid rect). |
| `lcars_get_widget` | Full JSON for one widget by id. |
| `lcars_get_layout` | The whole `LayoutDocument` (optionally a summary: counts, canvas size). |
| `lcars_add_widget` | Add a widget by type with position/size/label/props; returns id. Validates against the catalog and the v2 schema. |
| `lcars_update_widget` | Patch any widget field by id (including typography and binding fields once §4.1/§5.1 exist). |
| `lcars_move_widget` / `lcars_resize_widget` | Grid move/resize with bounds clamping (`clampRect` in `src/utils/grid.ts`) and overlap detection (`rectsOverlap`); `clampRect` currently allows overlaps with a warning, so decide whether MCP moves reject overlaps or return a warning. |
| `lcars_remove_widget` | Delete by id. |
| `lcars_duplicate_widget` | Duplicate with offset. |
| `lcars_set_theme` | Set theme by id, or apply a custom theme object. |
| `lcars_set_canvas` | Set canvas config (columns/rows/rowHeight/gap, or a preset from §4.2). |
| `lcars_validate_layout` | Run the v2 schema + readability checks (§4.1) and return named issues. |
| `lcars_export_layout` | Return the layout as JSON, standalone HTML, or HA YAML (reuse `src/utils/exporters.ts`). |
| `lcars_import_layout` | Replace the current layout from JSON (validated). |
| `lcars_apply_template` | Load one of the 7 templates by id. |
| `lcars_list_templates` / `lcars_list_themes` | Catalog queries. |
| `lcars_screenshot` *(optional, later)* | Render the current layout to PNG via a headless render. Defer; the browser Live Preview already covers this. |

Keep the surface small at first: read + CRUD + validate + export. Every tool
validates input with the same zod schema as §6.1 and returns the changed document
(or a diff) so the caller can see what happened.

### 7.3 Transport and state sharing

The Studio is a static SPA whose state lives in the browser's localStorage. An MCP
server cannot reach into that. There are two honest architectures; the plan picks
the first and leaves the second as an extension.

**Chosen: file-backed stdio server + Studio file sync (Phase 5).**

- The MCP server is a Node process speaking **stdio** (the MCP default for local
  use): the AI client launches it as a child process, no port, no network, no
  login. It reads/writes layout files (`.lcars.json`, §4.4) in a layouts folder on the user's machine.
- The Studio gains a **file sync** affordance: open a layout from a file, and
  "watch" it — when the file changes on disk (because the MCP server wrote it),
  the Studio offers to reload; when the user edits in the Studio, it writes the
  file back (or on explicit Save). In a browser this uses the File System Access
  API (Chromium-only; Safari/Firefox fall back to manual download/upload). Because
  `FileSystemObserver` is still experimental, file watching should poll
  `fileHandle.getFile()` (`lastModified`) on a ~1 s interval while the tab is
  focused.
- This keeps the Studio static and local-first, needs no backend, and works with
  every MCP client that supports stdio (Claude Code, Cursor, VS Code Copilot,
  Gemini CLI, Codex). The precedent is Figma's local MCP server: a stdio server
  plus a local bridge to the app — Figma's bridge is a WebSocket plugin on
  localhost ports 9223–9232; ours is the file, which is simpler and fits a
  single-user layout tool.

**Extension (only if live two-way sync proves necessary): local WebSocket bridge.**

- A tiny localhost WebSocket relay (same Node package, opt-in flag) that the
  Studio connects to when open. The MCP server pushes layout patches to the open
  Studio tab and receives edits back in real time. This mirrors the Figma
  Desktop Bridge pattern directly.
- Only add this if the file-sync round-trip feels too slow in practice. It adds a
  port, a connection lifecycle, and conflict handling (last-writer-wins with an
  explicit "MCP changed the layout" toast). Do not build it first.

**Not recommended: hosted Streamable HTTP server.**

- A hosted MCP endpoint (e.g. on Vercel next to the Studio) cannot see a layout
  that lives in the user's browser localStorage without the Studio syncing to a
  backend — which would break the local-first principle and add auth, accounts
  and uptime for no benefit. The MCP spec's own guidance is: stdio for local
  tools, Streamable HTTP for hosted services. This is a local tool.
- The TypeScript SDK (`@modelcontextprotocol/sdk`, v2 split into
  `@modelcontextprotocol/server` / `client` packages) lets one server definition
  mount on either transport, so the HTTP option stays available later without a
  rewrite — but it is out of scope for this plan. **Audit correction (Phase 5,
  Dec 5, 2026):** the v2 split is real (`@modelcontextprotocol/server` 2.4.0
  exists), but the stable, documented path is `@modelcontextprotocol/sdk`
  1.32.2 — the Phase 5 server is built on sdk 1.32.2 (`McpServer` +
  `StdioServerTransport`).

### 7.4 Auth and safety

- **stdio transport: no auth needed.** The server is a child process of the user's
  own AI client; it inherits the user's environment and can only touch files the
  user can already touch. Secrets never leave the machine.
- **If the WebSocket bridge is ever added:** bind `127.0.0.1` only, validate the
  `Origin` header, require a per-launch token (generated at startup, shown in the
  Studio UI, pasted into the MCP client config). No unauthenticated remote
  control, ever. The bridge listens only while the Studio tab is open.
- **Write scope:** the server may only read/write inside the configured layouts
  folder. No arbitrary filesystem access, no shell execution, no network fetch.
  Destructive tools (`import_layout`, `remove_widget`) require the layout to have
  a saved copy first (the server keeps a `.bak` of the last state).
- **Rate/chaos guard:** tools validate against the schema before applying; a
  rejected write returns a named error and leaves the document untouched.

### 7.5 Relation to OpenSolarPi

- The MCP server is what lets Muse drive layout changes **end-to-end**: Kiel
  describes a screen change in chat → Muse calls the MCP tools → the layout file
  updates → the Studio (if open) reloads it → Muse verifies via
  `lcars_validate_layout` and the Studio's preview → the layout is published to
  OpenSolarPi (§6.3). Without it, every iteration goes through the browser UI by
  hand.
- The same server can later grow OpenSolarPi-aware tools (e.g.
  `opensolarpi_publish_layout`), but that belongs in the OpenSolarPi repo's own
  MCP surface, not in the Studio's server. Keep the boundary clean: the Studio
  server only knows about layouts.

### 7.6 Effort

- **M, ~3–5 days:** Separate Node package (`mcp-server/` with its own
  `package.json` and `tsup`/`tsc` build script so root Vercel builds stay fast
  and isolated from MCP SDK dependencies and bundler-mode TS settings) with the
  stdio transport, the tool surface in §7.2 (minus screenshot), zod validation
  reusing the §6.1 schema, file-backed layout store, README with client configs
  for Claude Code / Cursor / VS Code. Plus the Studio-side file open/save/watch
  in §4.4, without which the server has nothing to sync with — the two land
  together.
- The WebSocket bridge, if needed later, is a further **S/M, ~2–3 days**.

---

## 8. Phased build order

Each phase is shippable on its own and leaves `main` deployable. Effort is rough,
for one developer who knows the codebase; it excludes review and Kiel's visual
sign-off, which happens at the end of every phase.

| Phase | Contents | Effort |
|---|---|---|
| **0 — Foundations ✅ COMPLETE (Dec 5, 2026)** | Layout JSON `version: 2` + zod schema for existing fields (`src/utils/layoutSchema.ts`) + v1→v2 migration + import validation with named errors (§6.1); 5-Segment Runner label now renders as text in the canvas renderer and the standalone HTML export (§4.1); README.md added. Landed on branch `phase-0-foundations` (PR #1). | S (~1–2 days) |
| **1 — Readability & viewport ✅ COMPLETE (Dec 5, 2026)** | Typography system: per-widget font sizes (`fontSize`/`labelSize`/`sublabelSize`, zone-fill `fontSizePercent`/`stretch`, `lineHeight`/`fontWeight`/`letterSpacing`), global type scale (1.25 default, 1.2 option), `theme.textOnBlock` cleanup, readability warnings + contrast check + Export readability report (§4.1); Canvas presets (1024×600 / 1280×800 / 1920×1080), fixed-width stage frame, live pixel-size readout + fits-1024×600 indicator, editor-only zoom 50–150% (§4.2). Kiel's decision recorded in §4.1: 16 px is the label default, not a hard lock — warnings below 16 px / below 12 px, no floor enforced in code. Landed on branch `phase-1-typography` ([PR #2](https://github.com/kielforeman-collab/lcars-gui-designer/pull/2)). Verified: 26 vitest tests pass, tsc + build clean, app screenshot-verified at 1024×600 and 1600×900. | M (~4–5 days) |
| **2 — True elbows ✅ COMPLETE (Dec 5, 2026)** | True two-arc elbow: `src/utils/elbowGeometry.ts` SVG path generator (outer + inner concentric arcs, LCARdS classic rule — outer = half the pillar, inner = half the outer, inner follows an oversized outer so the bend keeps its width); renderer measures the widget box via ResizeObserver and generates the path at 1:1 px so arcs stay circular at any aspect ratio; HTML export emits pixel sizes from the canvas preset plus an inline resize helper that regenerates paths on resize; YAML export now emits a proper LCARdS `elbow:` block (§3.2, §4.6). Segmented (double) elbow style with gap (default 4 px); 12 corner variants (4 corners, header/footer-contained, header/footer-open, 4 diagonal caps with 0–90° angle); Inspector Variant picker in 4 groups, Outer/Inner Curve sliders with Auto reset, segmented toggle + gap slider, diagonal angle slider. Schema v2 stays compatible (all new fields optional); 29 new vitest cases (55 total). Div fallback removed, not shipped alongside. Landed on branch `phase-2-true-elbows` ([PR #3](https://github.com/kielforeman-collab/lcars-gui-designer/pull/3)). Verified: 55 vitest tests pass, tsc + build clean, app and standalone HTML export screenshot-verified at 1024×600 and 800 px wide (arcs stay circular on resize), radius controls visibly change the curve (20 vs 100). Note: inner-segment bar sizes are derived (pillar/3, bar/2, from the LCARdS segmented example), not user-tunable — possible follow-up. | S/M (~2–3 days) |
| **3 — Power flow ✅ COMPLETE (Dec 5, 2026)** | Power-Flow Schematic widget (§3.1): `src/utils/powerFlow.ts` — node/edge model (values in watts, positions relative 0–1), one fixed colour per node kind, 3 presets (`solar-home`, `solar-battery`, `grid-tied`), flow width 2–8 px / dash speed scaling sub-linearly (sqrt) with power and capped, idle edges dim below 50 W, zero flow shows `0 W` with the state word; renderer draws one SVG at 1:1 px (ResizeObserver, like the elbow) with LCARS-framed node boxes, orthogonal L-shaped flow lines, arrowheads, animated dash offset; Inspector preset picker + full node editor (label/sublabel/kind/value/secondary/state/binding) + edge editor (from/to/label); HTML export renders the same SVG via the shared `layoutPowerFlow` math, YAML export emits an explicit `power_flow:` nodes/edges block (no silent drops); zod schema extended (node positions 0–1, strip capped at 4). Hero Readout (§3.3): value defaults to 64 px (56–72 px hero range), label above, unit beside the value, sublabel + direction word below, value scales down to fit the widget width. Status Strip (§3.4): max 4 items (state word / worst alarm / freshness / clock), live ticking clock, severity-filtered, never an alarm list. New template "Power Flow Dashboard" (Picard, 1024×600) rebuilds the Dec 2026 mockup. Proof (per §8): mockup rebuilt and screenshot-verified against the brief — SoC the largest number, sublabels ≥ 14 px, generator left under solar, title-bar headline values, one elbow top and bottom. Build notes (audit corrections): the first preset draft stacked generator + grid in one column and the boxes overlapped at real widget sizes — the grid node was dropped from `solar-home` (off-grid, per the mockup) and the battery moved to (0.78, 0.80); SVG markers default to `markerUnits="strokeWidth"`, which made arrowheads ~56 px on 8 px pipes — markers are now `userSpaceOnUse` 14 px; edge labels needed collision-aware placement (`placeEdgeLabel` tries spots around the legs and takes the first that clears every node box). Landed on branch `phase-3-power-flow` ([PR #4](https://github.com/kielforeman-collab/lcars-gui-designer/pull/4)). Verified: 88 vitest tests pass (33 new Phase 3 cases, incl. no-overlap and label-clearance regressions at template and catalog sizes), tsc + build clean, app and standalone HTML export screenshot-verified at 1024×600/760. | M (~4–5 days) |
| **4 — Editing & themes ✅ COMPLETE (Dec 5, 2026)** | Multi-select (§4.3): shift-click toggle, drag-select marquee on empty canvas, move-all-selected, Ctrl/Cmd+A select all, Ctrl/Cmd+C/V copy/paste (clipboard JSON + in-memory fallback), Ctrl/Cmd+D duplicate-all, Delete/arrow keys act on the selection, align toolbar (left/centre/right/top/middle/bottom) + distribute (horizontal/vertical, needs ≥ 3 widgets) in the toolbar and the multi-selection Inspector panel; lock (can't move/resize/edit, lock badge on canvas) and hide (ghosted in editor with HIDDEN badge, excluded from Live Preview and HTML/YAML exports, kept in the JSON document); z-order controls (forward/backward/front/back — array order is paint order); padding (0–64 px) and opacity (0.05–1) escape hatches on the widget wrapper and in the HTML export; duplicate-with-offset (one widget-size down-right when free, else first open slot); snap-to-grid toggle (on by default; off = smooth pointer-follow drag, cell computed on release). Named layouts (§4.4): versioned localStorage store (`lcards_studio_layouts_v2`, activeName + map of name → document), legacy single-layout key auto-migrates on first run; Layouts modal (list/rename/duplicate/delete/switch, New Layout, file save/load `.lcars.json` — the full document, hidden widgets kept); Export JSON tab downloads `.lcars.json`. Custom themes (§4.5): duplicate any built-in theme, edit the 8 colour tokens by hex (commit on blur/Enter, invalid hex rejected with a message and the old value restored), name it, save with the layout document (`themeId: 'custom'` + `customTheme`), contrast checked like the built-ins, theme import/export as JSON (shareable with OpenSolarPi). Schema v2 extended (all new fields optional). Kiel's symmetry correction (same branch): power-flow presets now mirror — battery at (0.84, 0.68), directly under the home load, mirroring the solar/generator stack on the left (was (0.78, 0.80) from Phase 3); new regression test locks the mirror in; no-overlap / label-clearance tests re-run green. §9 decision 5: the 7 older templates left as-is again — they still validate as v2 and render unchanged. Landed on branch `phase-4-editing-themes` (PR #5 — link to be added after the PR opens). Verified: 134 vitest tests pass (46 new Phase 4 cases + 1 new symmetry case), tsc + build clean, app screenshot-verified at 1280×800 and 1600×900 (multi-select + align live, Layouts modal with a second layout created, custom-theme hex edit live-applies, power-flow symmetry in editor and Live Preview). Build notes (audit corrections): `duplicateOffsetSlot` first tried +1/+1 cells, which still overlaps the source for multi-cell widgets — it now offsets by the widget's own span; the theme switcher's custom option briefly rendered the name with a doubled "(custom)" suffix (fixed); `customThemeSchema` had to move below `soundPresetSchema` (TDZ ReferenceError at module load). | M (~4–5 days) |
| **5 — MCP server ✅ COMPLETE (Dec 5, 2026)** | Isolated `mcp-server/` stdio package (§7.2–§7.4): `LayoutFileStore` (layouts folder, `--layouts-dir` / `LCARS_LAYOUTS_DIR`, seed from first template as `current.lcars.json`, mtime-based `syncFromDisk` that keeps the good in-memory doc when the on-disk file breaks, `.bak` before destructive replaces), pure ops in `src/ops.ts` reusing the Studio's own utils (catalog `createDefault`, `clampRect`/`rectsOverlap`/`duplicateOffsetSlot`, `parseCustomThemeJson`, canvas presets, readability + contrast checks, the real HTML/YAML exporters), and `src/server.ts` with **20 tools** — the 15 proposed in §7.2 plus `lcars_list_layouts` / `lcars_open_layout` / `lcars_list_widget_types` (file management needs them) and `lcars_screenshot` deliberately deferred (Live Preview covers it). Studio file sync (§4.4): `src/utils/fileSync.ts` (File System Access API, Chromium-only) + App/LayoutsModal wiring — link a file, ~1 s `lastModified` poll while focused, banner on external change (Reload / Dismiss, never auto-reload), toolbar chip + Save to file when dirty, link drops on layout switch. Safety per §7.4: writes confined to the layouts folder (bare `.lcars.json` names only — traversal/absolute/other extensions rejected), validate-before-write (rejected writes leave the doc untouched), `.bak` before `remove_widget`/`import_layout`, overlaps return a warning, never a rejection (§9 decision 3), font sizes warnings-only per the Phase 1 rule. Small fix found by testing: `migrateLayoutDocument` now stamps `version` first so parse→serialize is content-stable (zod still re-orders widget keys to schema order, so round-trips are content-identical, not byte-identical — recorded in the server README). Landed on branch `phase-5-mcp-server` (PR #6 — link to be added after the PR opens). Verified: 35 mcp-server vitest tests pass (store, ops, end-to-end over `InMemoryTransport`), 175 root vitest tests pass (incl. 6 new `fileSync` cases), tsc + build clean on both packages, and the §8 acceptance test `mcp-server/scripts/acceptance-stdio.mjs` passes 17/17 against the built binary over real stdio (add → set 8 px label → validate → export HTML → on-disk check → external Studio edit picked up → remove with `.bak`). Build notes (audit corrections): the plan's "v2 split into `@modelcontextprotocol/server` / `client` packages" is real (`@modelcontextprotocol/server` 2.4.0 exists) but the stable documented path is `@modelcontextprotocol/sdk` 1.32.2 — the server is built on sdk 1.32.2 (`McpServer` + `StdioServerTransport`); §7.2 says "7 templates" but the repo now has 8 (Phase 3 added Power Flow Dashboard); `clampRect` allows rows up to `max(rows, 20)` — the canvas grows, so off-canvas rows clamp to 20, not to `rows`; a button's `fontSize` is the *value* role, which buttons don't render — the readability flag for a button's visible text comes from `labelSize`; the YAML export has `views:`/`cards:`, not `widgets:`. The WebSocket bridge (§7.3 extension) was NOT built — file sync is the transport, per the plan. | M (~3–5 days) |
| **6 — Data binding ✅ COMPLETE (Dec 5, 2026)** | Structured bindings (§5.1): `WidgetBinding` (`source` demo/opensolarpi/home-assistant, `path`, `format` number/percent/word, `unit`, `decimals`, `scale`, `thresholds` warn/alert) replaces the free-text `binding?` on readout/gauge/hero-readout/slider widgets, power-flow nodes, status-list rows and status-strip items; legacy string node bindings migrate to `{ source: 'demo', path }` on load. Inspector `BindingSection` (source picker, path autocomplete from the known-path catalog, format/unit/decimals, thresholds in the displayed unit, unknown-path warning); a Home Assistant binding mirrors its entity id into `entityId` so the YAML exporter keeps working. Live preview (§5.2): `useLiveData` hook + `DataSourceModal` (settings in localStorage only, never in the layout file — mode, daemon base URL, HA URL + long-lived token, poll 1000–5000 ms, OpenSolarPi first); toolbar source switch (Demo / OpenSolarPi / Home Assistant) + LIVE/STALE/NO CONNECTION/DEMO status chip + error banner; Demo mode resolves against a static midday snapshot (PV 10.40 kW, SoC 75%); OpenSolarPi polls `/api/v1/metrics` (5 s timeout, 503 = waiting for first poll); Home Assistant connects over WebSocket with auth + `state_changed` subscription; mixed-content/CORS failures surface a clear in-UI hint. Stale (> 5 s) or error in preview shows `—`, never a frozen number; the editor shows the demo value with a DEMO marker on bound widgets. §5.3: status strip / status list recolour by thresholds and the strip border shows the worst active severity only. Exporters: HTML `data-binding` attributes (JSON, escaped) on bound value widgets, power-flow nodes, status rows/items; YAML emits a Home Assistant binding as `entity:`, other sources as a `# binding:` comment (static value is the fallback). MCP: `binding` added to `WIDGET_FIELD_NAMES` (patchable, schema-validated). Landed on branch `phase-6-data-binding` (PR #7 — link to be added after the PR opens). Verified: 30 new vitest tests (19 bindings + 10 data sources + 1 MCP patch case; root 169 + MCP 36 pass), tsc + build clean, built app serves HTTP 200, and a live proof against a mock OpenSolarPi daemon on localhost (real HTTP, no stubs) polls the snapshot and resolves PV 10.40 kW / SoC 75%, with the 503 waiting-state classified. Build notes (audit corrections): the plan's binding model had no unit scaling, but the API reports watts while dashboards show kW — a `scale` field was added (0.001 on the 13 OpenSolarPi power paths, unit `kW`, decimals 2; thresholds apply to the displayed value); the resolver keeps both a raw numeric (watts, for the power-flow widget's own formatter) and a scaled display numeric (for readouts/gauges/sliders/hero). `§9 decision 4` answered: real field names read from `telemetry.rs` in the local OpenSolarPi copy (commit `484e0b6`) — 43 known OpenSolarPi paths + 20 Home Assistant entity ids in the catalog. Screenshot verification of the new UI (Data Sources modal, preview switch/chip, DEMO markers) was NOT done in this pass — no headless browser in the build VM; needs a visual check in the browser before calling the UI done. | M (~4–5 days) |
| **7 — Charts & breadth** | Line/Area Chart, Donut Gauge, Segmented Control, Alert Banner (§3.5–§3.8); P2 items if wanted. | M (~4–5 days) |
| **8 — OpenSolarPi export ✅ COMPLETE (Dec 6, 2026)** | OpenSolarPi export tab in the Export modal (§6.2): emits the v2 JSON plus `target: 'opensolarpi'` and a per-widget `renderHint` (`src/utils/openSolarPiExport.ts` — exhaustive over all 33 widget types, enforced by `Record<WidgetType, …>`); the mapping is built from the PWA components that actually exist (`PowerFlow`, `UplotChart`) — the plan's §6.2 examples (`MetricCard`, `PowerFlowDiagram`) do not exist in the PWA and are never used; frame chrome (`elbow`, `bar`, `text-bar`, `bar-panel`, `cap`, `emblem`, `group`) draws from the renderer theme and is not a warning; the other 22 types are `unmapped` with reasons and listed as warnings in the modal (never silently dropped); hidden widgets are omitted, like the HTML/YAML exports. Finalized `docs/layout-schema.md` — the stable v2 contract (document, config, all widget fields, bindings, themes, render-hint table, renderer surface still missing). Self-hosted fonts + offline bundle (§6.3): `@fontsource/antonio`, `@fontsource/jetbrains-mono`, `@fontsource/plus-jakarta-sans` (same weights as the old Google Fonts request) imported in `src/index.css`, Google Fonts links removed from `index.html`, Vite `base: './'` (overridable with `VITE_BASE`), and all `/assets/aistudio/` references routed through `import.meta.env.BASE_URL` (`src/utils/assets.ts` — sounds, emblem; the standalone HTML exporter still links Google Fonts, noted as a gap in the schema doc). The OpenSolarPi side (PWA route, layout picker, native renderer, unmapped components) is tracked in the OpenSolarPi repo, not here. Landed on branch `phase-8-opensolarpi-export` ([PR #30](https://github.com/kielforeman-collab/lcars-gui-designer/pull/30)). Verified: new tests pass (openSolarPiExport + assets suites), tsc + builds clean, built bundle carries bundled woff2 fonts with no Google Fonts request and relative asset paths; export modal / fonts / subpath behaviour need Kiel's real-browser check — no headless browser in the build VM. | S/M (~2–3 days) |

**Suggested order of proof:** after Phase 3, rebuild the Dec 2026 Power Flow mockup
in the Studio and check it against the original brief — SoC the largest number,
sublabels ≥ 14 px, generator left under solar, title-bar headline values, one
elbow top and bottom. If that mockup can't be built cleanly, the phases above it
are wrong and should be fixed before continuing. After Phase 5, drive a layout
change end-to-end through the MCP server (no browser clicks) as the acceptance
test. After Phase 8, publish a Studio-designed layout to the OpenSolarPi PWA and
view it on the 10-inch touchscreen.

**What not to do:** do not start Phase 8 (embedding) before Phases 1–3 land — it
would bake the current readability and missing-widget limits into OpenSolarPi.
Do not build the WebSocket bridge (§7.3) before file sync proves too slow. Do not
add the P2 widgets before the P0/P1 ones are proven on a real screen.

---

## 9. Decisions needed

1. **Scope of Phase 1 vs a full typography overhaul.** Approve the named type
   scale (§4.1) or pick different steps. The scale is the one choice everything
   else hangs off.
2. **Elbow fidelity target.** True two-arc SVG (§3.2) is the plan; confirm the
   reference is thelcars.com v26 and LCARdS, not a looser "looks curved" bar.
3. **MCP transport & overlap policy.** Confirm stdio + file sync (§7.3) as the
   starting point, that a localhost WebSocket bridge is acceptable later if
   needed, and whether `lcars_move_widget`/`lcars_resize_widget` should reject
   overlaps or allow them with a warning.
4. **OpenSolarPi binding paths.** The binding model (§5.1) needs the real
   OpenSolarPi API field names (e.g. the metrics endpoints) before Phase 6; those
   come from the OpenSolarPi repo, not this one. *Phase 6 answer (Dec 5, 2026): read (read-only) from `edge/crates/opensolar-core/src/telemetry.rs` in the local OpenSolarPi copy (commit `484e0b6`, older than main `111a1c2`) — `/api/v1/metrics` returns the `SiteSnapshot` JSON (`totals.*_w` power in watts, `totals.*_kwh` energy, `totals.battery_soc_pct`, `inverters[].pv_total_power_w` + `mppts[].power_w`, `battery_bank.*`, `system.*`, `site_name`); 43 paths in the Inspector catalog (`src/utils/bindings.ts`, `OPENSOLARPI_KNOWN_PATHS`), power paths rendered as kW via `scale: 0.001`. `get_metrics` returns 503 "Waiting for first hardware poll" with no snapshot yet — classified, not an error state.*
5. **Template refresh.** The 7 existing templates predate the new widgets and type
   scale. Decide whether they are rebuilt in Phase 3/4 or left as-is and marked
   legacy. *Phase 3 answer (Dec 5, 2026): left as-is — they still validate as v2
   and render unchanged; a new "Power Flow Dashboard" template was added instead
   of rebuilding them. A full rebuild of the older templates is still open for
   Phase 4.* *Phase 4 answer (Dec 5, 2026): left as-is again — the 7 older
   templates still validate as v2 and render unchanged; no rebuild was done.*

---

## Appendix A — File map

All paths repo-relative, as audited December 2026.

| Path | What it is | Touched by |
|---|---|---|
| `src/types/lcars.ts` | `LcarsWidget`, `LayoutDocument`, `CanvasConfig`, all enums | Phases 0, 1, 2, 3, 4, 6, 7 |
| `src/data/catalog.ts` | 27-widget catalog + defaults | Phases 1, 3, 7, 8 |
| `src/data/themes.ts` | 7 v26 themes, 8 colour tokens | Phase 4 |
| `src/data/templates.ts` | 8 layout templates | Phases 3, 4, 8 |
| `src/components/lcars/LcarsWidgetRenderer.tsx` | All widget rendering; hardcoded type sizes; border-radius elbow | Phases 1, 2, 3, 7, 8 |
| `src/components/lcars/WidgetMiniPreview.tsx` | Palette thumbnail previews for each widget type | Phases 3, 7, 8 |
| `src/components/builder/InspectorSidebar.tsx` | Canvas settings + per-widget inspector | Phases 1, 2, 3, 4, 5, 6, 8 |
| `src/components/builder/CanvasStage.tsx` | Grid drag/resize, preview, stage sizing & zoom | Phases 1, 4, 5, 6 |
| `src/components/builder/DataSourceModal.tsx` | **New.** Live data settings modal (mode, daemon URL, HA URL + token, poll interval) | Phase 6 |
| `src/components/builder/ExportModal.tsx` | HTML / YAML / JSON export tabs | Phases 0, 1, 6, 8 |
| `src/components/builder/PaletteSidebar.tsx` | Widget palette | Phases 3, 7 |
| `src/utils/bindings.ts` | **New.** Binding resolution (`WidgetBinding`, known-path catalogs, demo snapshot, scale, thresholds, staleness) | Phase 6 |
| `src/utils/dataSources.ts` | **New.** Live data sources (settings persistence, OpenSolarPi polling, Home Assistant WebSocket client, `useLiveData`) | Phase 6 |
| `src/utils/exporters.ts` | Standalone HTML + HA YAML + JSON parse | Phases 0, 1, 2, 3, 6, 7, 8 |
| `src/utils/grid.ts` | Overlap/clamp/slot math | Phases 4, 5, 7 |
| `src/utils/sound.ts` | Audio playback with `/assets/aistudio/` paths | Phase 8 |
| `src/utils/layoutSchema.ts` | **New.** zod v2 schema + validation (grows incrementally) | Phases 0–7 |
| `src/App.tsx` | State, localStorage autosave, header/toolbar | Phases 0, 1, 4, 5, 6 |
| `vite.config.ts` / `index.html` | Vite `base` config, self-hosted fonts for offline `/designer` | Phase 8 |
| `mcp-server/` | Isolated stdio MCP server package: `src/store.ts` (file store), `src/ops.ts` (pure ops), `src/server.ts` (20 tools), `src/index.ts` (stdio entry), `test/` (36 vitest cases), `scripts/acceptance-stdio.mjs` (§8 acceptance), `README.md` | Phases 5, 6 |
| `src/utils/fileSync.ts` | Studio file sync: File System Access link/poll/save helpers | Phase 5 |
| `docs/layout-schema.md` | **New.** v2 JSON schema documentation | Phase 8 |
| `README.md` | **New.** Repo has none today | Phase 0 |

## Appendix B — References

- LCARdS docs — elbow model, text model, component manager:
  `https://lcards.unimatrix01.ca/cards/elbow/bars.html`,
  `https://lcards.unimatrix01.ca/core/text-fields-style.html`,
  `https://lcards.unimatrix01.ca/architecture/subsystems/component-manager.html`
- TheLCARS.com v26 — theme values already in `src/data/themes.ts`.
- lcarsde — true two-arc elbow geometry (GPL — geometry only, not code):
  `https://lcarsde.github.io/`
- *Star Trek: The Next Generation Technical Manual* (Sternbach & Okuda, 1991).
- LCARS Terminal guidelines (three font sizes; spacing constants):
  `http://www.lcars-terminal.de/tutorial/guideline.htm`
- MCP transports (stdio vs Streamable HTTP) and the TypeScript SDK:
  `https://www.powerduck.com/blog/mcp-stdio-vs-remote-http-transports/`,
  `https://mcptest.io/learn/convert-local-stdio-mcp-server-to-remote`
- Figma MCP server (local stdio + Desktop Bridge pattern):
  `https://docs.figma-console-mcp.southleft.com/architecture`,
  `https://toolradar.com/blog/figma-mcp-server`
- Dashboard typography scales (modular scale, 1.2/1.25 ratios, WCAG floors):
  `https://course.zynfos.com/ui-ux-design-figma/ux-typography`,
  `https://lollypop.design/blog/2026/july/enterprise-saas-typography-rules/`
- Page-builder styling model (per-widget Style tab, units, breakpoints):
  `https://docs.workfile.io/store/page-builder-styling`
