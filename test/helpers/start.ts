import type { TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fakeDrime } from './fake-drime.ts';
import { tempHome } from './home.ts';

const ENTRY = fileURLToPath(new URL('../../src/index.ts', import.meta.url));

/** The real server over stdio, connected to a fake Drime. */
export async function start(t: TestContext, human?: 'accept' | 'decline', era: 'legacy' | 'modern' = 'modern') {
  const home = tempHome(t);
  const { env } = home;
  const drime = await fakeDrime(t);
  const client = new Client(
    { name: 'catalog-test', version: '1' },
    { capabilities: human ? { elicitation: { form: {} } } : {}, ...(era === 'modern' ? { versionNegotiation: { mode: 'auto' as const } } : {}) },
  );
  const asked: string[] = [];
  if (human) {
    client.setRequestHandler('elicitation/create', async (request) => {
      asked.push(request.params.message);
      return human === 'accept' ? { action: 'accept' as const, content: { confirm: true } } : { action: 'decline' as const };
    });
  }
  await client.connect(
    new StdioClientTransport({
      command: process.execPath, args: [ENTRY],
      env: { ...process.env, ...env, DRIME_API_TOKEN: '99|SENTINEL-token-that-must-never-leak', DRIME_BASE_URL: drime.baseUrl } as Record<string, string>,
    }),
  );
  t.after(() => client.close());
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const { text } = (result.content as Array<{ text: string }>)[0]!;
    assert.ok(!text.includes('SENTINEL'));
    return { isError: result.isError === true, ...JSON.parse(text) };
  };
  const writes = () => drime.seen.filter((request) => request.method === 'POST');
  return { ...drime, home, client, asked, call, writes, run: (id: string, params: object = {}, confirm?: boolean) => call('drime_run', { id, params, ...(confirm === undefined ? {} : { confirm }) }) };
}

