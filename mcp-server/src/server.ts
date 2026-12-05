import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';
import { WIDGET_CATALOG } from '../../src/data/catalog';
import type { LcarsWidget, WidgetType } from '../../src/types/lcars';
import {
  addWidget,
  applyTemplate,
  duplicateWidget,
  exportLayout,
  importLayout,
  listTemplates,
  listThemes,
  listWidgetTypes,
  moveWidget,
  removeWidget,
  resizeWidget,
  setCanvas,
  setTheme,
  updateWidget,
  validateLayout,
} from './ops';
import { summarizeLayout, type LayoutFileStore } from './store';

/**
 * The LCARdS Studio MCP server (§7). A stdio server: the AI client
 * launches it as a child process, no port, no network, no login.
 *
 * Every tool works on the store's active layout file. Reads and mutations
 * first re-sync from disk (the Studio may have written the file), and
 * mutations go through the store's validate-then-write path, so a
 * rejected write leaves the document untouched. Destructive tools
 * (import, apply-template, remove) write a `.bak` first (§7.4).
 *
 * Results are a JSON envelope: `{ ok: true, ...data, warnings }` or
 * `{ ok: false, error }`. Mutations return the changed widget (or a
 * summary) plus any warnings — the full document is one
 * `lcars_get_layout` call away, so tool outputs stay small.
 */

const SERVER_NAME = 'lcars-studio-mcp';
const SERVER_VERSION = '0.1.0';

const WIDGET_TYPES = WIDGET_CATALOG.map((item) => item.type) as [
  WidgetType,
  ...WidgetType[],
];

const colorTokenSchema = z.enum([
  'primary',
  'secondary',
  'accent',
  'info',
  'highlight',
  'muted',
  'ice',
  'alert',
]);

const widgetSummary = (w: {
  id: string;
  type: string;
  label: string;
  col: number;
  row: number;
  colSpan: number;
  rowSpan: number;
}) => ({
  id: w.id,
  type: w.type,
  label: w.label,
  col: w.col,
  row: w.row,
  colSpan: w.colSpan,
  rowSpan: w.rowSpan,
});

type ToolResult = { ok: boolean; [key: string]: unknown };

function textResult(result: ToolResult) {
  return {
    content: [{ type: 'text' as const, text: JSON.stringify(result, null, 2) }],
  };
}

function run<T extends ToolResult>(fn: () => T) {
  try {
    return textResult(fn());
  } catch (err) {
    return textResult({
      ok: false,
      error: err instanceof Error ? err.message : 'Unknown error.',
    });
  }
}

export function buildMcpServer(store: LayoutFileStore): McpServer {
  const server = new McpServer({ name: SERVER_NAME, version: SERVER_VERSION });

  // -- Layout files -------------------------------------------------------

  server.registerTool(
    'lcars_list_layouts',
    {
      description:
        'List the .lcars.json layout files in the layouts folder, with the active file first.',
      inputSchema: {},
    },
    () =>
      run(() => {
        const files = store.listFiles();
        return {
          ok: true,
          activeFile: store.activeFileName,
          files: files.map((file) => ({
            file,
            active: file === store.activeFileName,
          })),
        };
      }),
  );

  server.registerTool(
    'lcars_open_layout',
    {
      description:
        'Switch the active layout to another .lcars.json file in the layouts folder.',
      inputSchema: { file: z.string().describe('File name, e.g. "power-flow.lcars.json".') },
    },
    ({ file }) =>
      run(() => {
        store.syncFromDisk();
        const doc = store.open(file);
        return { ok: true, activeFile: store.activeFileName, layout: summarizeLayout(file, doc) };
      }),
  );

  // -- Reads ---------------------------------------------------------------

  server.registerTool(
    'lcars_list_widgets',
    {
      description: 'List widgets in the current layout (id, type, label, grid rect).',
      inputSchema: {},
    },
    () =>
      run(() => {
        store.syncFromDisk();
        return {
          ok: true,
          layout: store.summary,
          widgets: store.layout.widgets.map(widgetSummary),
        };
      }),
  );

  server.registerTool(
    'lcars_get_widget',
    {
      description: 'Full JSON for one widget by id.',
      inputSchema: { id: z.string() },
    },
    ({ id }) =>
      run(() => {
        store.syncFromDisk();
        const widget = store.layout.widgets.find((w) => w.id === id);
        if (!widget) return { ok: false, error: `No widget with id "${id}".` };
        return { ok: true, widget };
      }),
  );

  server.registerTool(
    'lcars_get_layout',
    {
      description:
        'The whole layout document. Pass summary: true for just counts and canvas size.',
      inputSchema: { summary: z.boolean().optional() },
    },
    ({ summary }) =>
      run(() => {
        store.syncFromDisk();
        if (summary) return { ok: true, layout: store.summary };
        return { ok: true, layout: store.layout };
      }),
  );

  // -- Mutations -----------------------------------------------------------

  server.registerTool(
    'lcars_add_widget',
    {
      description:
        'Add a widget by type with position/size/label/props; returns its id. When col/row are omitted the first free slot is used. Overlaps are allowed with a warning, matching the Studio editor.',
      inputSchema: {
        type: z.enum(WIDGET_TYPES),
        col: z.number().int().min(1).optional(),
        row: z.number().int().min(1).optional(),
        colSpan: z.number().int().min(1).optional(),
        rowSpan: z.number().int().min(1).optional(),
        label: z.string().optional(),
        sublabel: z.string().optional(),
        color: colorTokenSchema.optional(),
        props: z.record(z.string(), z.unknown()).optional(),
      },
    },
    (input) =>
      run(() => {
        store.syncFromDisk();
        const createdBox: { current: LcarsWidget | null } = { current: null };
        let warnings: unknown[] = [];
        store.apply((doc) => {
          const result = addWidget(doc, input);
          createdBox.current = result.widget;
          warnings = result.warnings;
        });
        return {
          ok: true,
          widget: createdBox.current && widgetSummary(createdBox.current),
          widgetId: createdBox.current?.id,
          warnings,
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_update_widget',
    {
      description:
        'Patch any widget field by id (label, colours, typography sizes, power-flow nodes, strip items, …). Unknown fields are rejected, never silently dropped. Locked widgets cannot be edited.',
      inputSchema: {
        id: z.string(),
        patch: z.record(z.string(), z.unknown()),
      },
    },
    ({ id, patch }) =>
      run(() => {
        store.syncFromDisk();
        const updatedBox: { current: LcarsWidget | null } = { current: null };
        let warnings: unknown[] = [];
        store.apply((doc) => {
          const result = updateWidget(doc, id, patch);
          updatedBox.current = result.widget;
          warnings = result.warnings;
        });
        return {
          ok: true,
          widget: updatedBox.current && widgetSummary(updatedBox.current),
          warnings,
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_move_widget',
    {
      description:
        'Move a widget to a grid cell. The position is clamped to the canvas; overlaps return a warning, not an error.',
      inputSchema: {
        id: z.string(),
        col: z.number().int().min(1),
        row: z.number().int().min(1),
      },
    },
    ({ id, col, row }) =>
      run(() => {
        store.syncFromDisk();
        const movedBox: { current: LcarsWidget | null } = { current: null };
        let warnings: unknown[] = [];
        store.apply((doc) => {
          const result = moveWidget(doc, id, col, row);
          movedBox.current = result.widget;
          warnings = result.warnings;
        });
        return {
          ok: true,
          widget: movedBox.current && widgetSummary(movedBox.current),
          warnings,
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_resize_widget',
    {
      description: 'Resize a widget (grid spans). The size is clamped to the canvas.',
      inputSchema: {
        id: z.string(),
        colSpan: z.number().int().min(1),
        rowSpan: z.number().int().min(1),
      },
    },
    ({ id, colSpan, rowSpan }) =>
      run(() => {
        store.syncFromDisk();
        const resizedBox: { current: LcarsWidget | null } = { current: null };
        let warnings: unknown[] = [];
        store.apply((doc) => {
          const result = resizeWidget(doc, id, colSpan, rowSpan);
          resizedBox.current = result.widget;
          warnings = result.warnings;
        });
        return {
          ok: true,
          widget: resizedBox.current && widgetSummary(resizedBox.current),
          warnings,
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_remove_widget',
    {
      description:
        'Delete a widget by id. Destructive: a .bak of the previous layout is written first.',
      inputSchema: { id: z.string() },
    },
    ({ id }) =>
      run(() => {
        store.syncFromDisk();
        const removedBox: { current: LcarsWidget | null } = { current: null };
        store.apply(
          (doc) => {
            removedBox.current = removeWidget(doc, id).removed;
          },
          { destructive: true },
        );
        return {
          ok: true,
          removed: removedBox.current && widgetSummary(removedBox.current),
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_duplicate_widget',
    {
      description:
        'Duplicate a widget with an offset (one widget-size down-right when free, else the first open slot). Nested ids are regenerated.',
      inputSchema: { id: z.string() },
    },
    ({ id }) =>
      run(() => {
        store.syncFromDisk();
        const createdBox: { current: LcarsWidget | null } = { current: null };
        let warnings: unknown[] = [];
        store.apply((doc) => {
          const result = duplicateWidget(doc, id);
          createdBox.current = result.widget;
          warnings = result.warnings;
        });
        return {
          ok: true,
          widget: createdBox.current && widgetSummary(createdBox.current),
          widgetId: createdBox.current?.id,
          warnings,
          layout: store.summary,
        };
      }),
  );

  server.registerTool(
    'lcars_set_theme',
    {
      description:
        'Set the theme by id, or apply a custom theme object (same shape as the Studio theme export).',
      inputSchema: {
        themeId: z.string().optional(),
        customTheme: z.record(z.string(), z.unknown()).optional(),
      },
    },
    ({ themeId, customTheme }) =>
      run(() => {
        store.syncFromDisk();
        let result: { themeId: string; themeName: string } | null = null;
        store.apply((doc) => {
          result = setTheme(doc, { themeId, customTheme });
        });
        return { ok: true, theme: result, layout: store.summary };
      }),
  );

  server.registerTool(
    'lcars_set_canvas',
    {
      description:
        'Set canvas config — columns/rows/rowHeight/gap/title, or a preset (pi-10, pi-10-1, desktop, …).',
      inputSchema: {
        preset: z.string().optional(),
        columns: z.number().int().min(1).max(64).optional(),
        rows: z.number().int().min(1).max(64).optional(),
        rowHeight: z.number().int().min(8).max(256).optional(),
        gap: z.number().int().min(0).max(64).optional(),
        title: z.string().optional(),
      },
    },
    (input) =>
      run(() => {
        store.syncFromDisk();
        let config: unknown = null;
        store.apply((doc) => {
          config = setCanvas(doc, input).config;
        });
        return { ok: true, config, layout: store.summary };
      }),
  );

  // -- Validate / export / import ------------------------------------------

  server.registerTool(
    'lcars_validate_layout',
    {
      description:
        'Run the v2 schema plus the readability (§4.1) and theme-contrast checks; returns named issues.',
      inputSchema: {},
    },
    () =>
      run(() => {
        store.syncFromDisk();
        return { ok: true, ...validateLayout(store.layout) };
      }),
  );

  server.registerTool(
    'lcars_export_layout',
    {
      description:
        'Return the layout as JSON (.lcars.json), standalone HTML, or Home Assistant YAML — the same exporters the Studio uses.',
      inputSchema: {
        format: z.enum(['json', 'html', 'yaml']),
      },
    },
    ({ format }) =>
      run(() => {
        store.syncFromDisk();
        return { ok: true, format, exported: exportLayout(store.layout, format) };
      }),
  );

  server.registerTool(
    'lcars_import_layout',
    {
      description:
        'Replace the current layout from .lcars.json text (validated first). Destructive: a .bak of the previous layout is written first.',
      inputSchema: { layoutJson: z.string() },
    },
    ({ layoutJson }) =>
      run(() => {
        store.syncFromDisk();
        const doc = importLayout(layoutJson);
        store.replace(doc);
        return { ok: true, layout: store.summary };
      }),
  );

  server.registerTool(
    'lcars_apply_template',
    {
      description:
        'Load one of the built-in templates by id, replacing the current layout. Destructive: a .bak of the previous layout is written first.',
      inputSchema: { templateId: z.string() },
    },
    ({ templateId }) =>
      run(() => {
        store.syncFromDisk();
        const doc = applyTemplate(templateId);
        store.replace(doc);
        return { ok: true, templateId, layout: store.summary };
      }),
  );

  // -- Catalog --------------------------------------------------------------

  server.registerTool(
    'lcars_list_templates',
    {
      description: 'List the built-in layout templates (id, name, summary).',
      inputSchema: {},
    },
    () => run(() => ({ ok: true, templates: listTemplates() })),
  );

  server.registerTool(
    'lcars_list_themes',
    {
      description: 'List the built-in themes (id, name, colours).',
      inputSchema: {},
    },
    () => run(() => ({ ok: true, themes: listThemes() })),
  );

  server.registerTool(
    'lcars_list_widget_types',
    {
      description:
        'List the widget types the catalog knows (type, name, default size) — the valid values for lcars_add_widget.',
      inputSchema: {},
    },
    () => run(() => ({ ok: true, widgetTypes: listWidgetTypes() })),
  );

  return server;
}
