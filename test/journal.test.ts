import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { dirs } from '../src/config/dirs.ts';
import { setPref } from '../src/config/prefs.ts';
import { freeName } from '../src/recipes/upload.ts';
import { safeName, zipEntries } from '../src/recipes/download.ts';
import { clearJournal, readJournal, record } from '../src/result/journal.ts';
import { useTempHome } from './helpers/home.ts';

test('journal: newest first, old days go, damaged lines are skipped, can be switched off and cleared', (t) => {
  useTempHome(t);
  const folder = path.join(dirs().state, 'history');
  mkdirSync(folder, { recursive: true });
  const old = path.join(folder, '2020-01-01.jsonl');
  writeFileSync(old, '{"action":"old"}\n');
  record('one', { entryId: 1, password: 'hunter2', text: 'content' }, Date.now(), 'done', true);
  assert.ok(!existsSync(old));
  writeFileSync(path.join(folder, `${new Date().toISOString().slice(0, 10)}.jsonl`), '{"act', { flag: 'a' });
  writeFileSync(path.join(folder, `${new Date().toISOString().slice(0, 10)}.jsonl`), '\n', { flag: 'a' });
  record('two', {}, Date.now(), 'failed');
  assert.deepEqual(readJournal(10).map(({ action }) => action), ['two', 'one']);
  assert.deepEqual(readJournal(10)[1]!.target, { entryId: 1 });
  assert.equal(readJournal(1).length, 1);
  setPref('journal', false);
  record('three', {}, Date.now(), 'done');
  assert.equal(readJournal(10).length, 2);
  clearJournal();
  assert.deepEqual(readJournal(10), []);
});

test('two processes writing at once lose nothing', async (t) => {
  useTempHome(t);
  const module = new URL('../src/result/journal.ts', import.meta.url).href;
  const code = `import(${JSON.stringify(module)}).then(({ record }) => { for (let i = 0; i < 150; i++) record('x', { entryId: i }, Date.now(), 'done'); })`;
  await Promise.all([1, 2].map(() => new Promise((resolve) => spawn(process.execPath, ['-e', code], { stdio: 'inherit' }).on('close', resolve))));
  assert.equal(readJournal(1000).length, 300);
});

test('names', () => {
  assert.equal(freeName('a.tar.gz', new Set(['a.tar (1).gz'])), 'a.tar (2).gz');
  for (const [name, safe] of [['a:b?.txt', 'a_b_.txt'], ['..', '_'], ['CON.txt', '_CON.txt'], ['x. ', 'x'], ['zażółć.pdf', 'zażółć.pdf']]) assert.equal(safeName(name!), safe);
  assert.equal(zipEntries(Buffer.from('PK\x03\x04')), undefined);
});
