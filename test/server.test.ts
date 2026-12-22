// The real entry point over stdio: tool list, drime_status, both protocol eras, CLI misuse.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));

for (const era of ['legacy', 'modern'] as const) {
  describe(`drime-mcp server, ${era} era`, () => {
    test('lists drime_status and reports itself, its folders and the client', async (t) => {
      const home = mkdtempSync(path.join(tmpdir(), 'drime mcp home '));
      t.after(() => rmSync(home, { recursive: true, force: true }));
      const client = new Client(
        { name: 'f0-test', version: '1.2.3' },
        { capabilities: { elicitation: { form: {} } }, ...(era === 'modern' ? { versionNegotiation: { mode: 'auto' as const } } : {}) },
      );
      await client.connect(
        new StdioClientTransport({ command: process.execPath, args: [ENTRY], env: { ...process.env, DRIME_MCP_HOME: home, DRIME_MCP_SECRET_BACKEND: 'file', DRIME_API_TOKEN: '' } as Record<string, string> }),
      );
      t.after(() => client.close());

      const { tools } = await client.listTools();
      const status = tools.find((tool) => tool.name === 'drime_status');
      assert.ok(status, 'drime_status missing');
      assert.equal(status.annotations?.readOnlyHint, true);
      assert.equal(status.outputSchema?.type, 'object');

      const result = await client.callTool({ name: 'drime_status', arguments: {} });
      assert.notEqual(result.isError, true);
      const out = result.structuredContent as {
        server: { name: string; version: string };
        dirs: { config: string; state: string };
        token: string;
        warnings: string[];
        client: { era: string; name?: string; version?: string; elicitation: boolean };
      };
      assert.equal(out.server.name, 'drime-mcp');
      assert.deepEqual(out.dirs, { config: path.join(home, 'config'), state: path.join(home, 'state') });
      assert.deepEqual(out.client, { era, name: 'f0-test', version: '1.2.3', elicitation: true });
      assert.equal(out.token, 'missing');
      assert.match(out.warnings.join(), /drime-mcp setup/);
      assert.deepEqual(JSON.parse((result.content as Array<{ text: string }>)[0]!.text), out);
    });
  });
}

test('unknown command: exit 2, message on stderr, nothing on stdout', () => {
  const run = spawnSync(process.execPath, [ENTRY, 'bogus'], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.equal(run.stdout, '');
  assert.match(run.stderr, /Wrong command/);
});

test('setup refuses a token typed as an argument and does not echo it', () => {
  const run = spawnSync(process.execPath, [ENTRY, 'setup', '99|SENTINEL-typed-by-mistake'], { encoding: 'utf8' });
  assert.equal(run.status, 2);
  assert.ok(!(run.stdout + run.stderr).includes('SENTINEL'));
});
