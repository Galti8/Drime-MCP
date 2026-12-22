#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { run } from './cli.ts';
import { createServer } from './server.ts';
import { VERSION } from './version.ts';

const args = process.argv.slice(2);
if (args.length > 0) {
  process.exitCode = await run(args);
} else {
  // serveStdio, unlike server.connect(StdioServerTransport), serves both protocol eras (2025-11-25 and 2026-07-28).
  serveStdio(({ era }) => {
    const server = createServer();
    // Diagnostics for client setup problems: which protocol and what the client declares (no secrets involved).
    const describe = () =>
      `drime-mcp ${VERSION}: ${era} protocol, client ${JSON.stringify(server.server.getClientVersion() ?? {})}, ` +
      `capabilities ${JSON.stringify(Object.keys(server.server.getClientCapabilities() ?? {}))}`;
    if (era === 'legacy') server.server.oninitialized = () => console.error(describe());
    else console.error(`drime-mcp ${VERSION}: ${era} protocol (client details arrive per request)`);
    return server;
  });
}
