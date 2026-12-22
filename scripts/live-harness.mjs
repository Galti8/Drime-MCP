// Shared by the live tests: the real server in a throw-away profile, and a table of results.
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

export const FOLDER = '_drime-mcp-test';
export const local = mkdtempSync(path.join(tmpdir(), 'drime-live-'));
const client = new Client({ name: 'test-live', version: '1' }, { capabilities: {}, versionNegotiation: { mode: 'auto' } });
await client.connect(
  new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('../src/index.ts', import.meta.url))],
    // Own preferences and journal, so the user's are neither used nor changed.
    env: { ...process.env, DRIME_MCP_HOME: path.join(local, 'home') },
  }),
);
export const results = [];
export const need = (condition, message) => {
  if (!condition) throw new Error(message);
};
export async function call(name, args = {}, options = {}) {
  // A yes counts only after the preview, and here nobody has to read it.
  if (args.confirm) await client.callTool({ name, arguments: { ...args, confirm: false } }, { timeout: 300_000 });
  const result = await client.callTool({ name, arguments: args }, { timeout: 300_000, ...options });
  return JSON.parse(result.content[0].text);
}
/** Calls a tool that has to succeed, including its read-back. */
export async function done(name, args, options) {
  const reply = await call(name, args, options);
  need(reply.status === 'done' && reply.verified?.passed !== false, `${name}: ${JSON.stringify({ status: reply.status, error: reply.error, verified: reply.verified, warnings: reply.warnings })}`);
  return reply;
}
export const run = (id, params) => done('drime_run', { id, params });
export async function check(name, action) {
  const start = Date.now();
  try {
    results.push([name, 'ok', JSON.stringify((await action()) ?? ''), Date.now() - start]);
  } catch (error) {
    results.push([name, 'FAILED', error.message, Date.now() - start]);
  }
}

export async function finish() {
  await client.close();
  rmSync(local, { recursive: true, force: true });
  console.log('| Check | Result | Details | ms |\n|---|---|---|---|');
  for (const row of results) console.log(`| ${row.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`);
  process.exitCode = results.some(([, state]) => state !== 'ok') ? 1 : 0;
}
