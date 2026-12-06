import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../../src/data/templates';
import { buildMcpServer } from '../src/server.js';
import { LayoutFileStore } from '../src/store.js';

/**
 * End-to-end MCP test: a real SDK client talks to the real server over an
 * in-memory transport — the same JSON-RPC the stdio transport carries.
 * The acceptance script (scripts/acceptance-stdio.mjs) repeats this
 * against the built binary over actual stdio.
 */

interface ToolTextResult {
  content?: { type?: string; text?: string }[];
}

function parseResult(result: ToolTextResult): Record<string, unknown> {
  const text = result.content?.[0]?.text ?? '{}';
  return JSON.parse(text) as Record<string, unknown>;
}

async function connect() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcars-mcp-e2e-'));
  const store = new LayoutFileStore(dir);
  const server = buildMcpServer(store);
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: 'test-client', version: '0.0.0' });
  await Promise.all([
    server.connect(serverTransport),
    client.connect(clientTransport),
  ]);
  return { client, store, dir };
}

async function call(
  client: Client,
  name: string,
  args: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const result = (await client.callTool({
    name,
    arguments: args,
  })) as unknown as ToolTextResult;
  return parseResult(result);
}

describe('MCP server end-to-end', () => {
  it('lists all 20 tools', async () => {
    const { client } = await connect();
    const { tools } = await client.listTools();
    const names = tools.map((t) => t.name);
    expect(names).toContain('lcars_add_widget');
    expect(names).toContain('lcars_validate_layout');
    expect(names).toContain('lcars_export_layout');
    expect(names).toContain('lcars_apply_template');
    expect(names).toContain('lcars_list_layouts');
    expect(names).toContain('lcars_open_layout');
    expect(names).toHaveLength(20);
  });

  it('drives a layout change end-to-end (the §8 acceptance flow)', async () => {
    const { client, store, dir } = await connect();

    // Read the starting layout.
    const start = await call(client, 'lcars_get_layout', { summary: true });
    expect(start.ok).toBe(true);
    const startCount = (start.layout as { widgetCount: number }).widgetCount;

    // Add a button, then set its label size below 16 px (warnings-only:
    // allowed, never blocked). Buttons render the label role, not the
    // value role — fontSize would not change any visible text here.
    const added = await call(client, 'lcars_add_widget', {
      type: 'button',
      label: 'MCP Test Button',
      col: 1,
      row: 1,
    });
    expect(added.ok).toBe(true);
    const widgetId = added.widgetId as string;
    expect(typeof widgetId).toBe('string');

    const updated = await call(client, 'lcars_update_widget', {
      id: widgetId,
      patch: { labelSize: 8 },
    });
    expect(updated.ok).toBe(true);

    // The change is on disk (the Studio's file watch sees it).
    const onDisk = JSON.parse(
      fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8'),
    ) as { widgets: { id: string; labelSize?: number }[] };
    expect(onDisk.widgets.length).toBe(startCount + 1);
    expect(onDisk.widgets.find((w) => w.id === widgetId)?.labelSize).toBe(8);

    // Validation reports the small label as a readability issue, not an error.
    const validation = await call(client, 'lcars_validate_layout');
    expect(validation.ok).toBe(true);
    expect(validation.valid).toBe(true);
    const issues = validation.readabilityIssues as {
      widgetId: string;
      role: string;
    }[];
    expect(
      issues.some((i) => i.widgetId === widgetId && i.role === 'label'),
    ).toBe(true);

    // Export the layout as HTML through the same exporters the Studio uses.
    const exported = await call(client, 'lcars_export_layout', { format: 'html' });
    expect(exported.ok).toBe(true);
    expect((exported.exported as string)).toContain('MCP Test Button');

    // Remove the widget again; the file on disk follows.
    const removed = await call(client, 'lcars_remove_widget', { id: widgetId });
    expect(removed.ok).toBe(true);
    expect(fs.existsSync(path.join(dir, 'current.lcars.json.bak'))).toBe(true);
    const after = await call(client, 'lcars_get_layout', { summary: true });
    expect((after.layout as { widgetCount: number }).widgetCount).toBe(startCount);
    void store;
  });

  it('returns a structured error for unknown widgets and bad input', async () => {
    const { client } = await connect();
    const missing = await call(client, 'lcars_get_widget', { id: 'nope' });
    expect(missing.ok).toBe(false);
    expect(typeof missing.error).toBe('string');

    // Unknown widget type fails input validation at the protocol layer:
    // the SDK returns an isError result rather than throwing.
    const bad = (await client.callTool({
      name: 'lcars_add_widget',
      arguments: { type: 'nope' },
    })) as unknown as { isError?: boolean };
    expect(bad.isError).toBe(true);
  });

  it('applies a template and lists templates/themes', async () => {
    const { client } = await connect();
    const templates = await call(client, 'lcars_list_templates');
    expect(templates.ok).toBe(true);
    expect(
      (templates.templates as { id: string }[]).some(
        (t) => t.id === 'power-flow-dashboard',
      ),
    ).toBe(true);

    const applied = await call(client, 'lcars_apply_template', {
      templateId: 'power-flow-dashboard',
    });
    expect(applied.ok).toBe(true);
    const layout = await call(client, 'lcars_get_layout', { summary: true });
    expect((layout.layout as { title: string }).title).toBeTruthy();

    const themes = await call(client, 'lcars_list_themes');
    expect(
      (themes.themes as { id: string }[]).some((t) => t.id === 'picard'),
    ).toBe(true);
  });

  it('patches a group\'s children (mini-plan Phase 3)', async () => {
    // Seed a layout with two buttons and an empty group, then patch
    // the membership over MCP — groups are patchable widget types, so
    // groupChildren validates against the field list and the v2
    // schema, and the change lands on disk.
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lcars-mcp-group-'));
    const doc = JSON.parse(JSON.stringify(LAYOUT_TEMPLATES[0].document)) as {
      widgets: Record<string, unknown>[];
    };
    doc.widgets = [
      {
        id: 'btn-a',
        type: 'button',
        label: 'A',
        col: 1,
        row: 1,
        colSpan: 2,
        rowSpan: 1,
        color: 'primary',
      },
      {
        id: 'btn-b',
        type: 'button',
        label: 'B',
        col: 3,
        row: 1,
        colSpan: 2,
        rowSpan: 1,
        color: 'primary',
      },
      {
        id: 'group-1',
        type: 'group',
        label: 'GROUP',
        col: 1,
        row: 1,
        colSpan: 4,
        rowSpan: 1,
        color: 'primary',
        groupChildren: [],
      },
    ];
    fs.writeFileSync(
      path.join(dir, 'current.lcars.json'),
      JSON.stringify(doc),
    );
    const store = new LayoutFileStore(dir);
    const server = buildMcpServer(store);
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    const client = new Client({ name: 'test-client', version: '0.0.0' });
    await Promise.all([
      server.connect(serverTransport),
      client.connect(clientTransport),
    ]);

    const updated = await call(client, 'lcars_update_widget', {
      id: 'group-1',
      patch: { groupChildren: ['btn-a', 'btn-b'] },
    });
    expect(updated.ok).toBe(true);
    const onDisk = JSON.parse(
      fs.readFileSync(path.join(dir, 'current.lcars.json'), 'utf8'),
    ) as { widgets: { id: string; groupChildren?: string[] }[] };
    expect(
      onDisk.widgets.find((w) => w.id === 'group-1')?.groupChildren,
    ).toEqual(['btn-a', 'btn-b']);
    void store;
  });
});
