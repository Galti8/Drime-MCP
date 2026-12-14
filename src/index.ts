#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer, VERSION } from './server.ts';

const [command] = process.argv.slice(2);
if (command !== undefined) {
  // stdout belongs to the MCP protocol; messages go to stderr.
  console.error(`drime-mcp ${VERSION}: unknown command "${command}". Run without arguments to start the MCP server (stdio).`);
  process.exitCode = 2;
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
