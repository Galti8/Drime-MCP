import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

const routine = { action: 'save', name: 'Podsumuj', description: 'Spis filmów z folderu', steps: '1. drime_films\n\n---\n2. Strona: zażółć' };

test('a routine is saved only after a yes, then every session sees it, and it can be changed and deleted', async (t) => {
  const { call, writes } = await start(t);
  assert.equal((await call('drime_routine', { ...routine, confirm: true })).status, 'preview');
  assert.deepEqual((await call('drime_routine', { action: 'list' })).result.routines, []);
  const saved = await call('drime_routine', { ...routine, confirm: true });
  assert.deepEqual([saved.status, saved.verified.passed], ['done', true]);

  assert.deepEqual((await call('drime_status', {})).routines, [{ name: 'Podsumuj', description: 'Spis filmów z folderu' }]);
  assert.equal((await call('drime_routine', { action: 'get', name: 'podsumuj' })).result.steps, routine.steps);

  const change = { ...routine, name: 'PODSUMUJ', steps: 'inaczej' };
  const preview = await call('drime_routine', change);
  assert.match(preview.result.wouldAffect[0], /inaczej/);
  assert.equal((await call('drime_routine', { action: 'get', name: 'podsumuj' })).result.steps, routine.steps);
  // A yes to one text is no yes to another.
  assert.equal((await call('drime_routine', { ...change, steps: 'coś innego', confirm: true })).status, 'preview');
  assert.equal((await call('drime_routine', { ...change, confirm: true })).result.before.steps, routine.steps);
  assert.equal((await call('drime_routine', { action: 'list' })).result.routines.length, 1);

  await call('drime_routine', { action: 'delete', name: 'podsumuj' });
  assert.equal((await call('drime_routine', { action: 'delete', name: 'podsumuj', confirm: true })).status, 'done');
  assert.equal((await call('drime_routine', { action: 'get', name: 'podsumuj' })).error.code, 'NOT_FOUND');
  assert.equal(writes().length, 0);
});

test('the user is asked with the whole text, and a no saves nothing', async (t) => {
  const { call, asked } = await start(t, 'decline');
  assert.equal((await call('drime_routine', routine)).status, 'skipped');
  assert.match(asked[0]!, /Save this routine for all later sessions\?[^]*zażółć/);
  assert.deepEqual((await call('drime_routine', { action: 'list' })).result.routines, []);
});

test('names that could leave the folder or break Windows are refused; hand-made files work', async (t) => {
  const { call, home } = await start(t, 'accept');
  for (const name of ['../x', 'a/b', 'a.b', 'con', 'NUL', '-x']) assert.equal((await call('drime_routine', { ...routine, name })).error.code, 'BAD_INPUT', name);
  assert.equal((await call('drime_routine', { action: 'save', name: 'x' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_routine', routine)).status, 'done');
  const { config } = (await call('drime_status', {})).dirs;
  const folder = path.join(config, 'routines');
  assert.ok(folder.startsWith(home.env.DRIME_MCP_HOME!));
  assert.deepEqual(readdirSync(folder), ['Podsumuj.md']);
  assert.match(readFileSync(path.join(folder, 'Podsumuj.md'), 'utf8'), /^---\ndescription: Spis filmów z folderu\n---\n1\./);
  writeFileSync(path.join(folder, 'porządki.md'), '\uFEFFZrób porządek\r\nw folderze');
  assert.equal((await call('drime_routine', { action: 'get', name: 'porzadki' })).result.steps, 'Zrób porządek\nw folderze');
});
