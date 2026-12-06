# LCARdS Studio — Code Quality & Refactoring Plan

> **Baseline:** Audited against `main` (`eefda15`, December 2026).
> **Quick wins already completed:**
> - Excluded `mcp-server/**` from root Vitest via `vitest.config.ts` so `npm ci && npm test` passes on a fresh checkout.
> - Enabled `"strict": true` in `tsconfig.json` and renamed root `package.json` from `react-example` to `lcars-gui-designer`.
> - Consolidated `{ store, past, future }` in `src/App.tsx` into a single atomic `workspace` state so no `setState` runs inside another state updater (React 19 StrictMode safe).
> - Added YAML scalar escaping (`yamlStr`) and `starfleetEmblemUrl()` fallback in `src/utils/exporters.ts` with regression tests (`src/utils/exporters.test.ts`).
> - Trimmed `@fontsource/*` imports in `src/index.css` to `latin-*` subsets only.

---

## Progress & Remaining Work (Prioritized)

### 1. CI Pipeline & Static Linting — **DONE**
- Added `.github/workflows/ci.yml` running two parallel Node 22 jobs on pushes to `main` and all PRs:
  1. **Studio App:** `npm ci && npm run lint && npm test && npm run build`
  2. **MCP Server:** `npm ci && npm run lint && npm test && npm run build` in `mcp-server/`
- Added **oxlint** (`.oxlintrc.json`) with TypeScript, React, and React Hooks (`rules-of-hooks`, `exhaustive-deps`) rules — chosen over `typescript-eslint@8` because `typescript-eslint@8` currently declares `peer typescript@"<6.1.0"` which conflicts with this repo's `typescript@^7.0.2` on `npm ci`. Split `package.json` into `"typecheck": "tsc --noEmit"` and `"lint": "tsc --noEmit && oxlint"`.
- Cleaned up 9 dead imports/variables surfaced by `oxlint` across `layoutStore.ts`, `groups.test.ts`, `LcarsWidgetRenderer.tsx`, `CanvasStage.tsx`, and `InspectorSidebar.tsx`.
- Ran `npm audit fix` in `mcp-server/` (now 0 vulnerabilities).

### 2. Bundle Code-Splitting — **DONE**
- Lazy-loaded `ExportModal` (which pulls in `exporters.ts` and `openSolarPiExport.ts`), `TemplatesModal`, `LayoutsModal`, and `DataSourceModal` via `React.lazy` + `<Suspense>` in `src/App.tsx`.
- Configured Vite 8 / Rolldown vendor chunk splitting (`vendor-react`, `vendor-zod`, `vendor-icons`) in `vite.config.ts`.
- **Result:** Zero Vite chunk-size warnings; main `index-*.js` dropped from **740.79 kB (197.61 kB gzip)** to **331.77 kB (79.78 kB gzip)**, with `ExportModal` (**78.09 kB**), `LayoutsModal` (**9.02 kB**), `DataSourceModal` (**6.53 kB**), and `TemplatesModal` (**2.45 kB**) loaded on demand.

### 3. Home Assistant WebSocket Resilience — **DONE**
- Added a `close` event listener and bounded exponential backoff reconnect (1 s → 2 s → 4 s → max 30 s, reset on `auth_ok`) to `HomeAssistantClient` in `src/utils/dataSources.ts`.
- Unexpected closes surface an immediate disconnect error instead of silently stalling until `staleTimer`; reconnects stop cleanly on `disconnect()` or `auth_invalid`.
- Added mock `WebSocket` unit tests in `src/utils/dataSources.test.ts` covering auth/state sync, bounded exponential backoff + reset, `auth_invalid` suppression, and `disconnect()` timer cancellation.

### 4. Decompose Monolithic Files (Effort: M/L — ~3–5 days, incremental PRs)
Five files currently account for >40% of the codebase (`InspectorSidebar.tsx` 4,267 lines, `LcarsWidgetRenderer.tsx` 3,469 lines, `exporters.ts` 1,775 lines, `App.tsx` 1,556 lines, `CanvasStage.tsx` 1,347 lines). Split incrementally with zero behavior changes:

1. **`src/utils/exporters/`** (lowest risk, pure functions)
   - `shared.ts` (`escapeHtml`, `yamlStr`, typography/binding attribute helpers)
   - `html.ts` (`exportToHtml` + per-widget HTML renderers)
   - `yaml.ts` (`exportToLcardsYaml`)
   - `index.ts` (barrel re-exporting existing public API so `mcp-server/` and UI imports stay unchanged)
2. **`src/components/lcars/widgets/`**
   - Extract complex widget renderers out of `LcarsWidgetRenderer.tsx` by category: `StructuralWidgets.tsx`, `ControlWidgets.tsx`, `TelemetryWidgets.tsx`, `PowerFlowWidgets.tsx`, `DisplayWidgets.tsx`, leaving `LcarsWidgetRenderer.tsx` as a thin dispatcher.
3. **`src/components/builder/inspector/`**
   - Extract `CanvasSettingsPanel.tsx`, `TypographySection.tsx`, `BindingSection.tsx`, `ThemeEditorSection.tsx`, `ElbowSection.tsx`, `PowerFlowSection.tsx`, `DpadSection.tsx`, `AlertSymbolSection.tsx`, `GroupSection.tsx`.
4. **`src/App.tsx` hooks**
   - Extract `useWorkspaceHistory` (wrapping `{ store, past, future }` + undo/redo/CRUD), `useKeyboardShortcuts`, and `useLinkedFileSync` into `src/hooks/`.
5. **`src/components/builder/CanvasStage.tsx`**
   - Extract pointer drag/resize/marquee controller into `useCanvasInteractions.ts` and selection/toolbar overlay into `SelectionToolbar.tsx`.

### 5. UI / Component Smoke Tests — **DONE**
- Added `@testing-library/react`, `@testing-library/dom`, and `jsdom` as `devDependencies`, plus shared DOM stubs (`ResizeObserver`, `matchMedia`, `Audio`) in `src/test/domMocks.ts`.
- Added per-file `// @vitest-environment jsdom` component suites (keeping the 24 pure-logic Node test files fast):
  - `src/components/lcars/LcarsWidgetRenderer.test.tsx`: renders all catalog widget types + `group` container in both editor and preview modes without throwing.
  - `src/components/builder/ExportModal.test.tsx`: verifies tab switching (`HTML + CSS`, `LCARdS YAML`, `OpenSolarPi`, `JSON Save / Import`), invalid JSON error handling, and valid JSON import.
  - `src/App.test.tsx`: verifies `<App />` under `<React.StrictMode>` (widget add, single-step undo/redo without duplicate history entries, and theme switching + undo).
