import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fileURLToPath } from 'node:url';
import { writeFileAtomic } from '../src/config/atomic.ts';
import { prefsFile, readPrefs, setPref, unsetPref } from '../src/config/prefs.ts';
import { deleteToken, loadSecret, saveToken } from '../src/config/secrets.ts';
import { tempHome, useTempHome } from './helpers/home.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));

test('preferences are saved, read back and removed', (t) => {
  const home = useTempHome(t);
  const docs = path.join(home, 'docs');
  assert.deepEqual(readPrefs(), { version: 1 });
  setPref('downloadDir', docs);
  setPref('uploadFolder', '/Inbox');
  setPref('places.faktury', 'drime:/Firma/Faktury');
  setPref('places.pobrane', `local:${docs}`);
  unsetPref('places.pobrane');
  unsetPref('uploadFolder');
  assert.deepEqual(readPrefs(), { version: 1, downloadDir: docs, places: { faktury: 'drime:/Firma/Faktury' } });
  assert.deepEqual(readdirSync(path.dirname(prefsFile())), ['prefs.json']);
});

test('bad values are refused and change nothing', (t) => {
  const home = useTempHome(t);
  setPref('verify', 'full');
  const cases: Array<[string, unknown, string]> = [
    ['downloadDir', path.join(home, '.ssh'), 'LOCAL_PATH_DENIED'],
    ['places.x', `local:${path.join(home, '.ssh')}`, 'LOCAL_PATH_DENIED'],
    ['downloadDir', path.join(home, 'missing'), 'BAD_INPUT'],
    ['downloadDir', 'docs', 'BAD_INPUT'],
    ['uploadFolder', 'Inbox', 'BAD_INPUT'],
    ['uploadFolder', '/a/../b', 'BAD_INPUT'],
    ['places.x', 'drime:/a/../b', 'BAD_INPUT'],
    ['places.x', '/Inbox', 'BAD_INPUT'],
    ['places.a b', 'drime:/x', 'BAD_INPUT'],
    ['places.__proto__', 'drime:/x', 'BAD_INPUT'],
    ['constructor', 'x', 'BAD_INPUT'],
    ['version', 2, 'BAD_INPUT'],
    ['workspaceId', '0', 'BAD_INPUT'],
    ['onConflict', 'replace', 'BAD_INPUT'],
    ['localAccess', { mode: 'allowlist', allow: ['docs'] }, 'BAD_INPUT'],
  ];
  for (const [key, value, code] of cases) assert.throws(() => setPref(key, value), { code }, `${key} ${JSON.stringify(value)}`);
  assert.deepEqual(readPrefs(), { version: 1, verify: 'full' });
});

test('a broken file is reported and never overwritten, since it may restrict access', (t) => {
  useTempHome(t);
  for (const broken of ['{"version":1,', '{"version":1,"localAcces":{}}']) {
    writeFileAtomic(prefsFile(), broken);
    assert.throws(() => readPrefs(), { code: 'PREFS_BROKEN' });
    assert.throws(() => setPref('verify', 'full'), { code: 'PREFS_BROKEN' });
    assert.equal(readFileSync(prefsFile(), 'utf8'), broken);
  }
});

test('a failed write keeps the old content and leaves no temporary file', (t) => {
  const home = useTempHome(t);
  const target = path.join(home, 'docs', 'target');
  mkdirSync(path.join(target, 'in the way'), { recursive: true });
  assert.throws(() => writeFileAtomic(target, 'new'));
  assert.deepEqual(readdirSync(path.join(home, 'docs')), ['target']);
});

test('token file: saved, preferred over the environment, deleted', (t) => {
  useTempHome(t);
  assert.equal(loadSecret(), undefined);
  process.env.DRIME_API_TOKEN = 'from-env';
  assert.deepEqual(loadSecret(), { token: 'from-env', source: 'env' });
  saveToken('from-file');
  assert.deepEqual(loadSecret(), { token: 'from-file', source: 'file' });
  assert.equal(deleteToken(), true);
  assert.equal(deleteToken(), false);
  assert.equal(loadSecret()?.source, 'env');
});

for (const era of ['legacy', 'modern'] as const) {
  for (const answer of ['accept', 'decline', 'cannot ask'] as const) {
    test(`drime_prefs, ${era} era, user: ${answer}`, async (t) => {
      const { home, env } = tempHome(t);
      const client = new Client(
        { name: 'prefs-test', version: '1' },
        {
          capabilities: answer === 'cannot ask' ? {} : { elicitation: { form: {} } },
          ...(era === 'modern' ? { versionNegotiation: { mode: 'auto' as const } } : {}),
        },
      );
      const asked: string[] = [];
      if (answer !== 'cannot ask') {
        client.setRequestHandler('elicitation/create', async (request) => {
          asked.push(request.params.message);
          return answer === 'accept' ? { action: 'accept' as const, content: { confirm: true } } : { action: 'decline' as const };
        });
      }
      await client.connect(new StdioClientTransport({ command: process.execPath, args: [ENTRY], env: { ...process.env, ...env } as Record<string, string> }));
      t.after(() => client.close());
      const call = async (args: Record<string, unknown>) => {
        const result = await client.callTool({ name: 'drime_prefs', arguments: args });
        return { isError: result.isError === true, ...JSON.parse((result.content as Array<{ text: string }>)[0]!.text) };
      };

      // An ordinary preference needs no question; a bad one is an error the model can read.
      assert.deepEqual((await call({ action: 'set', key: 'downloadDir', value: path.join(home, 'docs') })).prefs.downloadDir, path.join(home, 'docs'));
      assert.equal((await call({ action: 'set', key: 'downloadDir', value: path.join(home, '.ssh') })).code, 'LOCAL_PATH_DENIED');
      assert.equal((await call({ action: 'set', key: 'verify' })).code, 'BAD_INPUT');
      assert.deepEqual(asked, []);

      const access = { mode: 'allowlist', allow: [path.join(home, 'docs')], denyExtra: [] };
      const changed = await call({ action: 'set', key: 'localAccess', value: access });
      const { prefs } = await call({ action: 'get' });
      if (answer === 'accept') {
        assert.deepEqual(prefs.localAccess, access);
        assert.match(asked[0]!, /allowlist/);
      } else {
        assert.equal(changed.isError, true);
        assert.equal(changed.code, answer === 'decline' ? 'DECLINED' : 'TERMINAL_ONLY');
        assert.equal(prefs.localAccess, undefined);
      }
    });
  }
}
