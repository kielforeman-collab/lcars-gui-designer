#!/usr/bin/env node
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { buildMcpServer } from './server';
import { resolveLayoutsDir, LayoutFileStore } from './store';

/**
 * LCARdS Studio MCP server — stdio entry point (§7.3).
 *
 * The AI client launches this as a child process; it speaks MCP over
 * stdin/stdout, so NOTHING except protocol JSON may go to stdout — all
 * diagnostics go to stderr.
 *
 * Usage:
 *   lcars-studio-mcp [--layouts-dir <dir>]
 *
 * The layouts folder defaults to ./layouts, or $LCARS_LAYOUTS_DIR. It is
 * created if missing and seeded with the first built-in template as
 * current.lcars.json on first run. Only files inside that folder are
 * ever read or written.
 */

function printUsage(): void {
  console.error(`Usage: lcars-studio-mcp [--layouts-dir <dir>]

Options:
  --layouts-dir <dir>   Folder holding .lcars.json layouts
                        (default: ./layouts, or $LCARS_LAYOUTS_DIR)
  --help                Show this help

The server speaks MCP over stdio. See mcp-server/README.md for client
configs (Claude Code, Cursor, VS Code, Gemini CLI).`);
}

function parseArgs(argv: string[]): { layoutsDir?: string; help: boolean } {
  let layoutsDir: string | undefined;
  let help = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      help = true;
    } else if (arg === '--layouts-dir') {
      const value = argv[i + 1];
      if (!value) {
        console.error('Error: --layouts-dir needs a directory.');
        process.exit(2);
      }
      layoutsDir = value;
      i += 1;
    } else {
      console.error(`Error: unknown argument "${arg}".`);
      printUsage();
      process.exit(2);
    }
  }
  return { layoutsDir, help };
}

async function main(): Promise<void> {
  const { layoutsDir, help } = parseArgs(process.argv.slice(2));
  if (help) {
    printUsage();
    process.exit(0);
  }
  const dir = resolveLayoutsDir(layoutsDir);
  const store = new LayoutFileStore(dir);
  console.error(
    `[lcars-studio-mcp] layouts folder: ${dir} (active: ${store.activeFileName}, ${store.layout.widgets.length} widgets)`,
  );
  const server = buildMcpServer(store);
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  console.error(`[lcars-studio-mcp] fatal: ${err instanceof Error ? err.message : err}`);
  process.exit(1);
});
