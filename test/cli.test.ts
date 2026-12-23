import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { text } from 'node:stream/consumers';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { clientConfig } from '../src/cli.ts';
import { maskEmail } from '../src/setup.ts';
import { fakeDrime } from './helpers/fake-drime.ts';
import { tempHome } from './helpers/home.ts';
import { mockDrime, type Reply, type Seen } from './helpers/mock-drime.ts';

const file = (name: string) => fileURLToPath(new URL(name, import.meta.url));
const TOKEN = '99|SENTINEL-token-that-must-never-leak';

/** Drime that knows one token. */
const account = (seen: Seen): Reply =>
  seen.headers.authorization !== `Bearer ${TOKEN}`
    ? { status: 401, json: { message: 'Unauthenticated.' } }
    : seen.url.includes('/me/workspaces')
      ? { json: { workspaces: [{ id: 7, name: 'Firma' }] } }
      : { json: { user: { display_name: 'Anna', email: 'anna@example.com', access_token: TOKEN } } };

async function cli(t: TestContext) {
  const { home, env } = tempHome(t);
  const { baseUrl } = await mockDrime(t, account);
  const run = async (args: string[], input = '', extra: Record<string, string> = {}, node: string[] = []) => {
    const child = spawn(process.execPath, [...node, file('../src/index.ts'), ...args], { env: { ...process.env, ...env, DRIME_BASE_URL: baseUrl, ...extra } });
    child.stdin.end(input);
    const [out, err, code] = await Promise.all([text(child.stdout), text(child.stderr), new Promise((resolve) => child.on('close', resolve))]);
    assert.ok(!(out + err).includes('SENTINEL'), 'token shown');
    return { out, err, code };
  };
  const keys = (...lines: string[]) =>
    run(['setup'], '', { FAKE_KEYS: JSON.stringify(lines) }, ['--import', pathToFileURL(file('./fixtures/fake-tty.mjs')).href]);
  return { home, run, keys, secret: path.join(home, 'mcp', 'config', 'secret') };
}

test('setup --stdin, status and logout', async (t) => {
  const { run, secret } = await cli(t);
  assert.equal((await run(['status'])).code, 1);
  const setup = await run(['setup', '--stdin'], `${TOKEN}\n`);
  assert.equal(setup.code, 0, setup.err);
  assert.match(setup.out, /Anna <a\*\*\*@example\.com>/);
  assert.equal(readFileSync(secret, 'utf8'), TOKEN);
  const status = await run(['status']);
  assert.equal(status.code, 0);
  assert.match(status.out, /token +file/);
  assert.equal((await run(['logout'])).code, 0);
  assert.ok(!existsSync(secret));
});

test('a refused token is not saved', async (t) => {
  const { run, secret } = await cli(t);
  const setup = await run(['setup', '--stdin'], '99|SENTINEL-but-not-the-right-one');
  assert.equal(setup.code, 1);
  assert.match(setup.err, /Unauthenticated/);
  assert.ok(!existsSync(secret));
});

test('interactive setup: hidden token, second try, defaults with a refused folder', async (t) => {
  const { home, keys, run, secret } = await cli(t);
  const docs = path.join(home, 'docs');
  const { out, err, code } = await keys('99|SENTINEL-mistyped-token', TOKEN, path.join(home, '.ssh'), docs, '/Inbox', '7', '');
  assert.equal(code, 0, err + out);
  assert.match(out, /did not accept/);
  assert.match(out, /protected locations/);
  assert.match(out, /7 = Firma/);
  assert.match(out, /mcpServers/);
  assert.equal(readFileSync(secret, 'utf8'), TOKEN);
  assert.deepEqual(JSON.parse((await run(['prefs', 'get'])).out), { version: 1, downloadDir: docs, uploadFolder: '/Inbox', workspaceId: 7 });
});

test('interactive setup stops after 3 wrong tokens, and needs a terminal', async (t) => {
  const { keys, run, secret } = await cli(t);
  const wrong = await keys('short', '99|SENTINEL-wrong-token-1', '99|SENTINEL-wrong-token-2', TOKEN);
  assert.equal(wrong.code, 1);
  assert.match(wrong.err, /3 tries/);
  assert.ok(!existsSync(secret));
  const piped = await run(['setup'], TOKEN);
  assert.equal(piped.code, 1);
  assert.match(piped.err, /terminal/);
});

test('a token as an argument is refused and not repeated', async (t) => {
  const { run } = await cli(t);
  for (const args of [[TOKEN], ['setup', TOKEN], ['setup', `--token=${TOKEN}`], ['setup', '--store', TOKEN], ['status', TOKEN], ['config', TOKEN]]) {
    assert.equal((await run(args)).code, 2, args[0]);
  }
});

test('prefs from the command line understand text, numbers and JSON', async (t) => {
  const { home, run } = await cli(t);
  assert.equal((await run(['prefs', 'set', 'workspaceId', '7'])).code, 0);
  assert.equal((await run(['prefs', 'set', 'journal', 'false'])).code, 0);
  assert.equal((await run(['prefs', 'set', 'localAccess', '{"mode":"allowlist"}'])).code, 0);
  assert.equal((await run(['prefs', 'set', 'downloadDir', path.join(home, '.ssh')])).code, 1);
  assert.deepEqual(JSON.parse((await run(['prefs', 'unset', 'journal'])).out), {
    version: 1, workspaceId: 7, localAccess: { mode: 'allowlist', allow: [], denyExtra: [] },
  });
});

test('DRIME_BASE_URL cannot send the token to another computer', async (t) => {
  const { run, secret } = await cli(t);
  const setup = await run(['setup', '--stdin'], TOKEN, { DRIME_BASE_URL: 'https://example.com/api/v1' });
  assert.equal(setup.code, 1);
  assert.match(setup.err, /127\.0\.0\.1/);
  assert.ok(!existsSync(secret));
});

test('client configuration', () => {
  assert.equal(clientConfig('claude-code', 'C:\\a b\\index.js'), 'claude mcp add --transport stdio --scope user drime -- node "C:\\a b\\index.js"');
  assert.deepEqual(JSON.parse(clientConfig('claude-desktop', '/x/_npx/1/index.js')).mcpServers.drime, { command: 'npx', args: ['-y', 'drime-mcp'] });
  assert.match(clientConfig('chatgpt', 'C:\\a b\\index.js'), /^\[mcp_servers\.drime\]\ncommand = "node"\nargs = \["C:\\\\a b\\\\index\.js"\]\ntool_timeout_sec = 3600\n/);
  assert.deepEqual(JSON.parse(clientConfig('opencode', '/x/index.js')).mcp.servers.drime.command, ['node', '/x/index.js']);
});

test('maskEmail', () => assert.equal(maskEmail('Jan <jan.k@example.com>'), 'Jan <j***@example.com>'));

test('live probe against a fake Drime: everything passes and only its own entries are deleted', async (t) => {
  const { env } = tempHome(t);
  const { baseUrl, seen, entries, deleted } = await fakeDrime(t);
  const before = [...entries.keys()];
  const child = spawn(process.execPath, [file('../scripts/probe-live.mjs'), '--transport'], {
    env: { ...process.env, ...env, DRIME_API_TOKEN: TOKEN, DRIME_BASE_URL: baseUrl },
  });
  const [out, err, code] = await Promise.all([text(child.stdout), text(child.stderr), new Promise((resolve) => child.on('close', resolve))]);
  assert.equal(code, 0, err + out);
  assert.deepEqual(out.split('\n').filter((line) => line.includes('| FAILED |')).map((line) => line.split(' | ')[0]), ['| rename, override none']);
  assert.deepEqual([...entries.keys()], before);
  assert.ok(deleted.length > 0 && deleted.every((id) => id >= 100));
  assert.ok(!(out + err).includes('SENTINEL'));
  assert.ok(seen.filter((request) => request.url.includes('/uploads')).every((request) => /name="parentId"\s+100/.test(request.body)));
});
