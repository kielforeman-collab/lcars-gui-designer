# LCARdS Studio — MCP Server

A stdio MCP server that lets an AI assistant drive LCARdS Studio layouts
directly — place widgets, set font sizes, switch themes, validate, and
export — instead of fumbling through the browser UI. Built for Phase 5 of
the Studio improvement plan (`docs/improvement-plan.md` §7).

## How it works

The server is a Node process speaking **stdio** (the MCP default for local
use). It reads and writes layout files (`.lcars.json`) in a layouts folder
on your machine. The Studio links to the same file through the File System
Access API (Chromium-only; other browsers fall back to download/upload):

- The server writes a change → the Studio polls the file (~1 s while the
  tab is focused) and offers to reload — never auto-reloads.
- You edit in the Studio → it writes the file back (or on explicit Save) →
  the server picks the change up on its next call (`syncFromDisk`, mtime
  check).

No port, no network, no login, no backend. The Studio stays static and
local-first.

## Install & build

Requires Node 20+.

```sh
cd mcp-server
npm install
npm run build   # tsup → dist/index.js (single bundled file)
```

## Run

```sh
npm start                                   # layouts folder: ./layouts
node dist/index.js --layouts-dir ~/lcars-layouts
LCARS_LAYOUTS_DIR=~/lcars-layouts node dist/index.js
```

On first run the layouts folder is seeded from the first Studio template
as `current.lcars.json`. `dist/` is gitignored; `layouts/` is gitignored
(user data).

## Connect an MCP client

Point the client at the built server over stdio. Examples:

**Claude Code** (`.mcp.json` in the repo root, or `~/.claude.json`):

```json
{
  "mcpServers": {
    "lcars-studio": {
      "command": "node",
      "args": ["/absolute/path/to/lcars-gui-designer/mcp-server/dist/index.js"],
      "env": { "LCARS_LAYOUTS_DIR": "/absolute/path/to/your/layouts" }
    }
  }
}
```

**Cursor** (`.cursor/mcp.json`) — same shape as above.

**VS Code Copilot** (`.vscode/mcp.json`):

```json
{
  "servers": {
    "lcars-studio": {
      "type": "stdio",
      "command": "node",
      "args": ["/absolute/path/to/lcars-gui-designer/mcp-server/dist/index.js"],
      "env": { "LCARS_LAYOUTS_DIR": "/absolute/path/to/your/layouts" }
    }
  }
}
```

**Gemini CLI** (`~/.gemini/settings.json`):

```json
{
  "mcpServers": {
    "lcars-studio": {
      "command": "node",
      "args": ["/absolute/path/to/lcars-gui-designer/mcp-server/dist/index.js"],
      "env": { "LCARS_LAYOUTS_DIR": "/absolute/path/to/your/layouts" }
    }
  }
}
```

Build first (`npm run build`) — the clients launch `dist/index.js`, and it
only exists after a build. Rebuild after pulling changes.

## Tools (20)

Every tool returns a JSON envelope: `{ ok: true, ... }` on success,
`{ ok: false, error: "..." }` on failure. Mutations return the changed
widget plus any warnings and a layout summary; the full document is one
`lcars_get_layout` away.

| Tool | What it does |
|---|---|
| `lcars_list_layouts` | List `.lcars.json` files in the layouts folder. |
| `lcars_open_layout` | Switch the active layout file (seeds are validated). |
| `lcars_get_layout` | Full document, or a summary (`summary: true`). |
| `lcars_list_widgets` | Widgets in the active layout (id, type, label, rect). |
| `lcars_get_widget` | One widget, full detail. |
| `lcars_list_widget_types` | The 27 widget types with defaults and descriptions. |
| `lcars_add_widget` | Add a widget (explicit cell, or first free slot). |
| `lcars_update_widget` | Patch a widget's fields (id is immutable). |
| `lcars_move_widget` | Move a widget (clamped to the canvas, warns on clamp/overlap). |
| `lcars_resize_widget` | Resize a widget (clamped, warns). |
| `lcars_remove_widget` | Remove a widget (writes a `.bak` first). |
| `lcars_duplicate_widget` | Duplicate at an offset slot; power-flow node ids are regenerated and edges remapped. |
| `lcars_set_theme` | Built-in theme by id, or a custom theme object (same parser as the Studio). |
| `lcars_set_canvas` | Canvas preset (`pi-10`, `pi-10-wide`, `desktop`) or direct fields. |
| `lcars_validate_layout` | v2 schema + readability + contrast issues. |
| `lcars_export_layout` | JSON, standalone HTML, or HA YAML — the Studio's own exporters. |
| `lcars_import_layout` | Replace the active layout from JSON (validated, `.bak` first). |
| `lcars_apply_template` | Load one of the 8 Studio templates by id. |
| `lcars_list_templates` | Template catalog (id, name, theme, canvas, widget count). |
| `lcars_list_themes` | Built-in themes (id, name, era, colours). |

`lcars_screenshot` (plan §7.2, optional) is intentionally not built — the
browser Live Preview already covers it.

## Safety & scope

- **Writes are confined to the layouts folder.** File names are bare
  `.lcars.json` names only — `..`, `/`, absolute paths and other
  extensions are rejected. No arbitrary filesystem access, no shell
  execution, no network fetch.
- **Validate before applying.** Every mutation is validated against the
  v2 schema before it is written; a rejected write returns a named error
  and leaves the document untouched.
- **Destructive tools keep a copy first.** `remove_widget` and
  `import_layout` (and template applies) write `<file>.bak` before
  replacing.
- **Overlaps are warnings, not rejections** (plan §9 decision 3): the
  Studio allows overlaps with a warning, and so does the server.
- **Font sizes are warnings-only, never hard limits** (Phase 1 rule):
  16 px is the recommended label size, a warning below 16 px, a stronger
  warning below 12 px — any size is allowed, including below 12 px.
- **stdio = no auth.** The server is a child process of your own AI
  client; it inherits your environment and can only touch files you can
  already touch. Nothing leaves the machine. Logs go to stderr only —
  stdout carries protocol JSON alone.

## Studio file sync

`src/utils/fileSync.ts` + the App/LayoutsModal wiring:

- **Link a file…** (toolbar chip or Layouts modal → "Linked file (MCP
  sync)") picks a `.lcars.json` via `showOpenFilePicker` and loads it.
- While linked, the Studio polls the file's `lastModified` about once a
  second while the tab is focused. On an external change it shows a banner
  (**Reload** / **Dismiss**) — it never auto-reloads your work away.
- When the in-memory layout differs from the file, the toolbar chip shows
  **Save to file**; saving writes the document back and clears the dirty
  state. Switching layouts drops the link.
- Chromium-only (`FileSystemObserver` is still experimental, so polling is
  the mechanism). Other browsers keep the download/upload flow.

## Tests & acceptance

```sh
npm test          # vitest: store + ops + end-to-end server tests (35)
npm run lint      # tsc --noEmit
npm run acceptance  # scripts/acceptance-stdio.mjs — the plan §8 acceptance
                    # test: spawns the built server over real stdio and
                    # drives a layout change end-to-end (17 checks)
```

## Troubleshooting

- **`spawn ... ENOENT` / server won't start in the client:** the client
  needs the absolute path to `dist/index.js` and Node on PATH. Run
  `npm run build` first — `dist/` does not exist on a fresh clone.
- **Tools return "layouts folder" errors:** the folder is created on
  first run; if `--layouts-dir`/`LCARS_LAYOUTS_DIR` points somewhere
  unwritable, pick a folder you own.
- **Studio doesn't see server edits:** the file must be *linked* (Link a
  file…), the tab must be focused (polling pauses in background tabs),
  and the browser must be Chromium-based. Firefox/Safari have no File
  System Access API — use download/upload there.
- **A write is rejected with "Unknown widget field":** the field name is
  misspelled (or not a widget field). Unknown keys are rejected, never
  silently dropped — check `lcars_list_widget_types` / the widget's
  `lcars_get_widget` output for the real field names.
- **Layout looks different after a round-trip:** the zod schema re-orders
  object keys to schema order on parse, so a parse→serialize round-trip
  is content-identical but not byte-identical to a hand-written file.
  `version` is always stamped first. Content, not bytes, is the contract.
