#!/usr/bin/env node
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { createServer } from './server.ts';
import { setup } from './setup.ts';
import { VERSION } from './version.ts';

const args = process.argv.slice(2);
const [command] = args;
if (command === 'setup' && args.length === 2 && args[1] === '--stdin') {
  await setup().catch((error: Error) => {
    console.error(`Setup failed: ${error.message}`);
    process.exitCode = 1;
  });
} else if (command === 'setup') {
  // Arguments are not echoed: someone may have typed the token there.
  console.error('Usage: drime-mcp setup --stdin < file-with-token');
  process.exitCode = 2;
} else if (command !== undefined) {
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
