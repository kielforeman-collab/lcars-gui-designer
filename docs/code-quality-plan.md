# LCARdS Studio — Code Quality & Refactoring Plan

> **Baseline:** Audited against `main` (`eefda15`, December 2026).
> **Quick wins already completed:**
> - Excluded `mcp-server/**` from root Vitest via `vitest.config.ts` so `npm ci && npm test` passes on a fresh checkout.
> - Enabled `"strict": true` in `tsconfig.json` and renamed root `package.json` from `react-example` to `lcars-gui-designer`.
> - Consolidated `{ store, past, future }` in `src/App.tsx` into a single atomic `workspace` state so no `setState` runs inside another state updater (React 19 StrictMode safe).
> - Added YAML scalar escaping (`yamlStr`) and `starfleetEmblemUrl()` fallback in `src/utils/exporters.ts` with regression tests (`src/utils/exporters.test.ts`).
> - Trimmed `@fontsource/*` imports in `src/index.css` to `latin-*` subsets only.

---

## Remaining Work (Prioritized)

### 1. CI Pipeline & Static Linting (Effort: S — ~0.5 day)
- **GitHub Actions workflow (`.github/workflows/ci.yml`):** Run on every PR and push to `main`:
  1. Root: `npm ci && npm run lint && npm test && npm run build`
  2. MCP server: `cd mcp-server && npm ci && npm run lint && npm test && npm run build`
- **ESLint + React Hooks plugin:** Add ESLint 9 flat config (`eslint.config.js`) with `@eslint/js`, `typescript-eslint`, and `eslint-plugin-react-hooks` (`exhaustive-deps`, `rules-of-hooks`). Keep `tsc --noEmit` as `typecheck` and run both in `npm run lint`.
- **MCP dependency hygiene:** Run `npm audit fix` in `mcp-server/` to clear the low-severity advisory.

### 2. Bundle Code-Splitting (Effort: S — ~0.5 day)
- Root `dist/assets/index-*.js` is currently **740.68 kB** (above Vite's 500 kB chunk warning).
- Lazy-load modals that are closed on initial render using `React.lazy` + `<Suspense>`:
  - `ExportModal` (and dynamic-import `src/utils/exporters.ts` / `openSolarPiExport.ts` on modal open)
  - `TemplatesModal`
  - `LayoutsModal`
  - `DataSourceModal`
- **Done means:** `npm run build` produces zero chunk-size warnings and initial JS drops below 450 kB.

### 3. Home Assistant WebSocket Resilience (Effort: S — ~0.5 day)
- In `src/utils/dataSources.ts` (`HomeAssistantClient`):
  - Add a `close` event listener so server restarts transition status cleanly rather than silently stalling until `staleTimer`.
  - Add bounded exponential backoff reconnect (e.g. 1 s → 2 s → 4 s → max 30 s, cancelled on `disconnect()` or `auth_invalid`).
  - Add unit tests in `src/utils/dataSources.test.ts` with a mock `WebSocket`.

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

### 5. UI / Component Smoke Tests (Effort: M — ~1–2 days)
- Add `@testing-library/react` + `jsdom` (devDependencies only) for component tests.
- Start with high-value smoke & interaction tests:
  - `LcarsWidgetRenderer.test.tsx`: renders every widget type in `WIDGET_CATALOG` without throwing (both editor and preview modes).
  - `ExportModal.test.tsx`: switches between HTML, YAML, JSON, and OpenSolarPi tabs and validates import error handling.
  - `App.test.tsx`: add widget, undo/redo, switch theme, and switch layout end-to-end under `<React.StrictMode>`.
