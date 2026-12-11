# LCARdS Studio

A drag-and-drop LCARS layout builder. Design Star Trek–style console screens
from real LCARS components — elbows, pill buttons, sensor readouts, gauges,
schematics — and export them as standalone HTML/CSS, Home Assistant YAML, or
layout JSON.

Live demo: <https://lcars-gui-designer.vercel.app/>

## Features

- **24 widgets** in 4 categories: Structural Framing, Interactive Controls,
  Telemetry & Data, Displays & Media.
- **7 themes** from the TheLCARS.com v26 specs: Classic, Picard, Voyager,
  Lower Decks, Lower Decks PADD, Nemesis Blue, Red Alert.
- **7 built-in templates**, including a full-frame Classic console and a
  Smart Home dashboard.
- **Editor**: drag-to-move and drag-to-resize on a grid, undo/redo, duplicate,
  delete, keyboard shortcuts, grid overlay, live preview mode, LCARS sound
  effects.
- **Exports**: standalone HTML/CSS (values baked in), LCARdS Home Assistant
  YAML, and layout JSON (save / import).
- **Local-first**: a static app with no backend. Layouts autosave to the
  browser's localStorage.

## Getting started

Requires Node.js 20+ and npm.

```bash
npm install
npm run dev      # Vite dev server on http://localhost:3000
npm run build    # Production build to dist/
npm run lint     # Typecheck (tsc --noEmit)
```

## Layout JSON

Layouts are plain JSON documents:

```json
{
  "version": 2,
  "config": { "title": "...", "columns": 12, "rows": 11, "rowHeight": 50, "gap": 6, "themeId": "picard" },
  "widgets": [ { "id": "...", "type": "readout", "col": 1, "row": 1, "colSpan": 3, "rowSpan": 2, "label": "...", "color": "primary" } ]
}
```

- **Version 2** (current) is defined by the zod schema in
  `src/utils/layoutSchema.ts`. Documents without a `version` field (v1) load
  unchanged and are migrated to v2 on import.
- Import is validated: an invalid document is rejected with a named error
  listing the bad fields, instead of being silently accepted. See
  `LayoutImportError` in `src/utils/layoutSchema.ts`.
- The schema covers the existing fields only and grows incrementally as new
  features land — it does not freeze unbuilt widget or binding shapes.

## Project structure

```
src/
  App.tsx                  Studio shell: state, autosave, keyboard shortcuts
  types/lcars.ts           LcarsWidget, LayoutDocument, CanvasConfig, themes
  data/
    catalog.ts             24-widget catalog and defaults
    themes.ts              7 v26 themes (8 colour tokens each)
    templates.ts           7 built-in layout templates
  components/
    builder/               CanvasStage, InspectorSidebar, PaletteSidebar,
                           ExportModal, TemplatesModal
    lcars/                 LcarsWidgetRenderer, WidgetMiniPreview
  utils/
    exporters.ts           Standalone HTML, HA YAML, JSON parse/export
    layoutSchema.ts        Layout JSON v2 zod schema + v1→v2 migration
    grid.ts                Grid overlap / clamp / slot math
    sound.ts               LCARS audio feedback
```

## Improvement plan

The roadmap for making the Studio flexible enough to design real, readable
screens — typography controls, a power-flow schematic widget, true two-arc
elbows, layout JSON v2, data binding, an MCP server, and an OpenSolarPi
export — lives in [`docs/improvement-plan.md`](docs/improvement-plan.md).
It is updated as each phase lands.

## LCARS correctness

Geometry and type come from the sources listed in
`docs/improvement-plan.md` §1.3: the TheLCARS.com v26 CSS, the
[LCARdS docs](https://lcards.unimatrix01.ca/), the *Star Trek: The Next
Generation Technical Manual* (Sternbach & Okuda, 1991), and
[lcarsde](https://lcarsde.github.io/) (geometry only — lcarsde is GPL, so its
code is never copied). Never invent LCARS dimensions.

## Credits

LCARdS Studio stands on the work of the LCARS community:

- **[TheLCARS.com](https://www.thelcars.com/)** by Jim Robertus — the
  Version 26 theme specifications. The Studio's seven theme palettes use
  the exact colour values from the v26 CSS, and its component geometry
  follows the v26 specs. If you like the LCARS look, that site is the
  source.
- **[LCARdS](https://lcards.unimatrix01.ca/)** — the Home Assistant LCARS
  theme; its documentation informed the elbow geometry and the YAML
  export format.
- **[lcarsde](https://lcarsde.github.io/)** — desktop-environment LCARS
  geometry reference (geometry only; lcarsde is GPL, so its code is never
  copied).
- *Star Trek: The Next Generation Technical Manual* (Sternbach & Okuda,
  1991) — background reference for LCARS layout conventions.

LCARS and Star Trek are trademarks of CBS Studios Inc. This is an
unofficial fan-made tool, not affiliated with or endorsed by CBS or
Paramount.

## License

Apache License 2.0 — see [LICENSE](LICENSE). Copyright 2026 Kiel Foreman.

The theme colour values and component geometry derive from the sources
credited above; the code itself is original. No third-party CSS, audio,
or image files are bundled: key tones are synthesized in code
(`src/utils/sound.ts`) and the default emblem is drawn in code
(`src/utils/assets.ts`). Fonts (Antonio, Plus Jakarta Sans, JetBrains
Mono) are self-hosted via Fontsource under the SIL Open Font License.
