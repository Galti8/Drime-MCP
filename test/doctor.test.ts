import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { fakeDrime } from './helpers/fake-drime.ts';
import { tempHome } from './helpers/home.ts';
import { mockDrime } from './helpers/mock-drime.ts';

const file = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const TOKEN = '99|SENTINEL-token-that-must-never-leak';

async function cli(t: TestContext) {
  const { env } = tempHome(t);
  const run = async (extra: Record<string, string>) => {
    const child = spawn(process.execPath, [file('../src/index.ts'), 'doctor'], { env: { ...process.env, ...env, ...extra } });
    const [out, err, code] = await Promise.all([text(child.stdout), text(child.stderr), new Promise((resolve) => child.on('close', resolve))]);
    assert.ok(!(out + err).includes('SENTINEL'), 'token shown');
    return { out, err, code };
  };
  return { run };
}

const closedPort = () =>
  new Promise<number>((resolve) => {
    const server = createServer();
    server.listen(0, '127.0.0.1', () => {
      const port = (server.address() as AddressInfo).port;
      server.close(() => resolve(port));
    });
  });

test('doctor passes the token, connection and answer checks against a fake Drime', async (t) => {
  const { run } = await cli(t);
  const { baseUrl, seen } = await fakeDrime(t);
  const { out } = await run({ DRIME_API_TOKEN: TOKEN, DRIME_BASE_URL: baseUrl });
  assert.match(out, /ok    token/);
  assert.match(out, /ok    connection to Drime/);
  assert.match(out, /ok    answers of Drime look as expected/);
  assert.ok(seen.every((request) => request.method === 'GET'), 'a non-GET request was sent');
});

test('doctor reports a missing token and skips the network checks', async (t) => {
  const { run } = await cli(t);
  const { out, code } = await run({});
  assert.match(out, /FAIL  token: no token; run `drime-mcp setup`/);
  assert.match(out, /skip  connection to Drime/);
  assert.match(out, /skip  answers of Drime look as expected/);
  assert.equal(code, 1);
});

test('doctor tells a refused token apart from a network problem', async (t) => {
  const { run } = await cli(t);
  const refused = await mockDrime(t, () => ({ status: 401, json: { message: 'Unauthenticated.' } }));
  const { out: refusedOut, code: refusedCode } = await run({ DRIME_API_TOKEN: TOKEN, DRIME_BASE_URL: refused.baseUrl });
  assert.match(refusedOut, /FAIL  connection to Drime: Drime refused the token/);
  assert.match(refusedOut, /skip  answers of Drime look as expected/);
  assert.equal(refusedCode, 1);

  const { out, code } = await run({ DRIME_API_TOKEN: TOKEN, DRIME_BASE_URL: `http://127.0.0.1:${await closedPort()}/api/v1` });
  assert.match(out, /FAIL  connection to Drime: Network error \(ECONNREFUSED\)/);
  assert.match(out, /skip  answers of Drime look as expected/);
  assert.equal(code, 1);
});

test('doctor names the route whose answer changed shape', async (t) => {
  const { run } = await cli(t);
  const { baseUrl, trouble } = await fakeDrime(t);
  trouble.badWorkspaces = true;
  const { out, code } = await run({ DRIME_API_TOKEN: TOKEN, DRIME_BASE_URL: baseUrl });
  assert.match(out, /ok    connection to Drime/);
  assert.match(out, /FAIL  answers of Drime look as expected: \/me\/workspaces/);
  assert.equal(code, 1);
});
