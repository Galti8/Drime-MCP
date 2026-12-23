import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

const skill = { action: 'save', name: 'Podsumuj', description: 'Spis filmów z folderu', steps: '1. drime_films\n\n---\n2. Strona: zażółć' };

test('a skill is saved only after a yes, then every session sees it, and it can be changed and deleted', async (t) => {
  const { call, writes } = await start(t);
  assert.equal((await call('drime_skill', { ...skill, confirm: true })).status, 'preview');
  assert.deepEqual((await call('drime_skill', { action: 'list' })).result.skills, []);
  const saved = await call('drime_skill', { ...skill, confirm: true });
  assert.deepEqual([saved.status, saved.verified.passed], ['done', true]);

  assert.deepEqual((await call('drime_status', {})).skills, [{ name: 'Podsumuj', description: 'Spis filmów z folderu' }]);
  assert.equal((await call('drime_skill', { action: 'get', name: 'podsumuj' })).result.steps, skill.steps);

  assert.equal((await call('drime_skill', { ...skill, name: 'linia', steps: 'zasada: data\n---\npotem', confirm: false })).status, 'preview');
  assert.equal((await call('drime_skill', { ...skill, name: 'linia', steps: 'zasada: data\n---\npotem', confirm: true })).verified.passed, true);
  await call('drime_skill', { action: 'delete', name: 'linia' });
  await call('drime_skill', { action: 'delete', name: 'linia', confirm: true });

  const change = { ...skill, name: 'PODSUMUJ', steps: 'inaczej' };
  const preview = await call('drime_skill', change);
  assert.match(preview.result.wouldAffect[0], /inaczej/);
  assert.equal((await call('drime_skill', { action: 'get', name: 'podsumuj' })).result.steps, skill.steps);
  // A yes to one text is no yes to another.
  assert.equal((await call('drime_skill', { ...change, steps: 'coś innego', confirm: true })).status, 'preview');
  assert.equal((await call('drime_skill', { ...change, confirm: true })).result.before.steps, skill.steps);
  assert.equal((await call('drime_skill', { action: 'list' })).result.skills.length, 1);

  await call('drime_skill', { action: 'delete', name: 'podsumuj' });
  assert.equal((await call('drime_skill', { action: 'delete', name: 'podsumuj', confirm: true })).status, 'done');
  assert.equal((await call('drime_skill', { action: 'get', name: 'podsumuj' })).error.code, 'NOT_FOUND');
  assert.equal(writes().length, 0);
});

test('the user is asked with the whole text, and a no saves nothing', async (t) => {
  const { call, asked } = await start(t, 'decline');
  assert.equal((await call('drime_skill', skill)).status, 'skipped');
  assert.match(asked[0]!, /Save this Drime Skill for all later sessions\?[^]*zażółć/);
  assert.deepEqual((await call('drime_skill', { action: 'list' })).result.skills, []);
});

test('names that could leave the folder or break Windows are refused; hand-made files work', async (t) => {
  const { call, home } = await start(t, 'accept');
  for (const name of ['../x', 'a/b', 'a.b', 'con', 'NUL', '-x']) assert.equal((await call('drime_skill', { ...skill, name })).error.code, 'BAD_INPUT', name);
  assert.equal((await call('drime_skill', { action: 'save', name: 'x' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_skill', skill)).status, 'done');
  const { config } = (await call('drime_status', {})).dirs;
  const folder = path.join(config, 'skills');
  assert.ok(folder.startsWith(home.env.DRIME_MCP_HOME!));
  assert.deepEqual(readdirSync(folder), ['Podsumuj.md']);
  assert.match(readFileSync(path.join(folder, 'Podsumuj.md'), 'utf8'), /^---\ndescription: Spis filmów z folderu\n---\n1\./);
  writeFileSync(path.join(folder, 'porządki.md'), '\uFEFFZrób porządek\r\nw folderze');
  assert.equal((await call('drime_skill', { action: 'get', name: 'porzadki' })).result.steps, 'Zrób porządek\nw folderze');
});
