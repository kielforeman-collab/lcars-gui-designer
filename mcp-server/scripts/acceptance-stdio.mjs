#!/usr/bin/env node
/**
 * Phase 5 (§8) acceptance test: drive a layout change end-to-end through
 * the MCP server over real stdio — no browser clicks, no SDK client.
 *
 * Spawns the built server (dist/index.js), speaks raw newline-delimited
 * JSON-RPC to it, and verifies:
 *   initialize + tools/list
 *   add a widget -> set its font size -> validate (warnings-only) ->
 *   export HTML -> the .lcars.json on disk reflects the change ->
 *   an external (Studio-side) edit is picked up -> remove the widget
 *   (with a .bak written first).
 *
 * Usage: node scripts/acceptance-stdio.mjs [--layouts-dir <dir>]
 * Exit 0 on PASS, 1 on FAIL. Leaves the layouts dir behind for inspection
 * unless --layouts-dir was not given (then a temp dir is removed).
 */
import { spawn } from 'node:child_process';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SERVER = path.join(__dirname, '..', 'dist', 'index.js');

let failures = 0;
function check(name, ok, detail = '') {
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures += 1;
}

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--layouts-dir') out.layoutsDir = argv[++i];
  }
  return out;
}

class JsonRpcClient {
  constructor(proc) {
    this.proc = proc;
    this.nextId = 1;
    this.pending = new Map();
    this.buffer = '';
    proc.stdout.on('data', (chunk) => this.onData(chunk));
  }

  onData(chunk) {
    this.buffer += chunk.toString('utf8');
    let idx;
    while ((idx = this.buffer.indexOf('\n')) >= 0) {
      const line = this.buffer.slice(0, idx).trim();
      this.buffer = this.buffer.slice(idx + 1);
      if (!line) continue;
      let msg;
      try {
        msg = JSON.parse(line);
      } catch {
        console.error('Unparsable server output:', line);
        continue;
      }
      const pending = this.pending.get(msg.id);
      if (pending) {
        this.pending.delete(msg.id);
        if (msg.error) pending.reject(new Error(JSON.stringify(msg.error)));
        else pending.resolve(msg.result);
      }
    }
  }

  request(method, params = {}) {
    const id = this.nextId;
    this.nextId += 1;
    const payload = JSON.stringify({ jsonrpc: '2.0', id, method, params });
    this.proc.stdin.write(`${payload}\n`);
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          reject(new Error(`Timeout waiting for ${method}`));
        }
      }, 15000);
    });
  }

  notify(method, params = {}) {
    this.proc.stdin.write(
      `${JSON.stringify({ jsonrpc: '2.0', method, params })}\n`,
    );
  }

  async callTool(name, args = {}) {
    const result = await this.request('tools/call', {
      name,
      arguments: args,
    });
    const text = result.content?.[0]?.text ?? '{}';
    return JSON.parse(text);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const layoutsDir = args.layoutsDir
    ? path.resolve(args.layoutsDir)
    : fs.mkdtempSync(path.join(os.tmpdir(), 'lcars-acceptance-'));
  const ownDir = !args.layoutsDir;

  if (!fs.existsSync(SERVER)) {
    console.error(`FAIL  built server not found at ${SERVER} — run "npm run build" first`);
    process.exit(1);
  }

  const proc = spawn(process.execPath, [SERVER, '--layouts-dir', layoutsDir], {
    stdio: ['pipe', 'pipe', 'pipe'],
  });
  let stderr = '';
  proc.stderr.on('data', (chunk) => {
    stderr += chunk.toString('utf8');
  });
  const client = new JsonRpcClient(proc);

  try {
    const init = await client.request('initialize', {
      protocolVersion: '2024-11-05',
      capabilities: {},
      clientInfo: { name: 'acceptance-stdio', version: '0.1.0' },
    });
    check('initialize', init?.serverInfo?.name === 'lcars-studio-mcp', `server: ${init?.serverInfo?.name}`);
    client.notify('notifications/initialized');

    const tools = await client.request('tools/list');
    check('tools/list returns 20 tools', tools?.tools?.length === 20, `got ${tools?.tools?.length}`);
    check(
      'tools include lcars_add_widget and lcars_export_layout',
      tools.tools.some((t) => t.name === 'lcars_add_widget') &&
        tools.tools.some((t) => t.name === 'lcars_export_layout'),
    );

    const start = await client.callTool('lcars_get_layout', { summary: true });
    check('get_layout ok', start.ok === true, JSON.stringify(start.error ?? ''));
    const startCount = start.layout?.widgetCount ?? 0;

    const added = await client.callTool('lcars_add_widget', {
      type: 'button',
      label: 'Acceptance Button',
      col: 1,
      row: 1,
    });
    check('add_widget ok', added.ok === true, JSON.stringify(added.error ?? ''));
    const widgetId = added.widgetId;
    check('add_widget returns an id', typeof widgetId === 'string', String(widgetId));

    const updated = await client.callTool('lcars_update_widget', {
      id: widgetId,
      patch: { labelSize: 8 },
    });
    check('update_widget ok (8px label — warnings-only, allowed)', updated.ok === true, JSON.stringify(updated.error ?? ''));

    const validation = await client.callTool('lcars_validate_layout');
    check('validate_layout ok', validation.ok === true);
    check('layout still valid after 8px label', validation.valid === true);
    check(
      '8px label flagged as a readability issue, not an error',
      (validation.readabilityIssues ?? []).some(
        (i) => i.widgetId === widgetId && i.role === 'label',
      ),
    );

    const exported = await client.callTool('lcars_export_layout', { format: 'html' });
    check(
      'export_layout html contains the new button',
      exported.ok === true && exported.exported?.includes('Acceptance Button'),
    );

    const onDiskPath = path.join(layoutsDir, 'current.lcars.json');
    const onDisk = JSON.parse(fs.readFileSync(onDiskPath, 'utf8'));
    const diskWidget = onDisk.widgets.find((w) => w.id === widgetId);
    check('change is on disk (.lcars.json)', !!diskWidget, `widgets on disk: ${onDisk.widgets.length}`);
    check('label size on disk is 8', diskWidget?.labelSize === 8, `got ${diskWidget?.labelSize}`);

    // Simulate the Studio editing the file while the server runs.
    onDisk.config.title = 'Acceptance Edit From Studio';
    fs.writeFileSync(onDiskPath, JSON.stringify(onDisk, null, 2));
    const afterExternal = await client.callTool('lcars_get_layout', { summary: true });
    check(
      'external (Studio) edit picked up via file watch',
      afterExternal.layout?.title === 'Acceptance Edit From Studio',
      `got ${afterExternal.layout?.title}`,
    );

    const removed = await client.callTool('lcars_remove_widget', { id: widgetId });
    check('remove_widget ok', removed.ok === true, JSON.stringify(removed.error ?? ''));
    check('.bak written before the destructive remove', fs.existsSync(`${onDiskPath}.bak`));
    const after = await client.callTool('lcars_get_layout', { summary: true });
    check('widget count back to the start', after.layout?.widgetCount === startCount, `got ${after.layout?.widgetCount}`);
  } catch (err) {
    check(`no exception during acceptance run`, false, String(err));
  } finally {
    proc.kill();
    await new Promise((resolve) => proc.once('exit', resolve));
    if (stderr.trim()) console.log(`server stderr:\n${stderr.trim()}`);
    if (ownDir) fs.rmSync(layoutsDir, { recursive: true, force: true });
  }

  console.log(failures === 0 ? '\nACCEPTANCE: PASS' : `\nACCEPTANCE: FAIL (${failures} check(s) failed)`);
  process.exit(failures === 0 ? 0 : 1);
}

main();
