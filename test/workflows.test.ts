import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

const stages = [{ title: 'Sprawdź', steps: 'Poszukaj strony.\n### szczegóły\n- a' }, { title: 'Zaproponuj', steps: 'Zapytaj.' }];
const films = { action: 'save', name: 'nowe filmy', description: 'Po nowych filmach', when: { actions: ['upload', 'move', 'copy'], workspace: 'firma', folder: '/Umowy', files: ['video'] }, stages };
const names = (reply: any) => (reply.workflows ?? []).map(({ workflow, stage }: any) => `${workflow} ${stage}`);

async function ready(t: any, asks = true) {
  const drime = await start(t, asks ? 'accept' : undefined);
  // In "Firma" (7) there is the folder "Umowy" (20).
  drime.add('Kurs', 20, 7, 'folder', 80);
  drime.add('Inne', null, 7, 'folder', 81);
  drime.add('Paczka', null, 0, 'folder', 82);
  drime.add('w środku.mp4', 82, 0, 'video', 83);
  for (const id of [84, 85, 86]) drime.add(`film ${id}.mp4`, null, 0, 'video', id);
  drime.add('notatka.txt', null, 0, 'text', 87);
  return drime;
}

test('fitting work starts a workflow, its ticks lead through the stages, and nothing else starts it', async (t) => {
  const { call, asked } = await ready(t);
  const saved = await call('drime_workflow', films);
  assert.deepEqual([saved.status, saved.verified.passed], ['done', true]);
  assert.match(asked[0]!, /Save this Drime workflow[^]*workspace "Firma", folder \/Umowy and below[^]*## Zaproponuj/);

  // Wrong kind of file, wrong folder, wrong workspace, wrong action.
  assert.deepEqual(names(await call('drime_move', { items: [87], destination: 80 })), []);
  assert.deepEqual(names(await call('drime_copy', { items: [84], destination: 81 })), []);
  assert.deepEqual(names(await call('drime_copy', { items: [84], destination: 82 })), []);
  assert.deepEqual(names(await call('drime_mkdir', { path: '/Umowy/x', workspace: 'Firma' })), []);

  const first = await call('drime_move', { items: [84], destination: 80 });
  assert.equal(first.status, 'done');
  assert.deepEqual([first.workflows[0].do, first.workflows[0].list], [stages[0]!.steps, ['[now] 1. Sprawdź', '[ ] 2. Zaproponuj']]);
  assert.match(first.workflows[0].about[0], /move in "\/Umowy\/Kurs" of workspace "Firma": "film 84.mp4"/);
  assert.match(first.next, /has started by itself[^]*action "done", name "nowe filmy", stage 1/);

  // A folder with a film in it, sent through drime_run: joins the open run, with a short reminder.
  const second = await call('drime_run', { id: 'files.move', params: { entryIds: [82], destinationId: 80 } });
  assert.deepEqual([names(second), second.workflows[0].do], [['nowe filmy 1'], undefined]);
  const status = await call('drime_status', {});
  assert.equal(status.workflows[0].openAtStage, 1);
  assert.ok(status.warnings.some((text: string) => text.includes('waiting at stage 1 of 2')));
  assert.match((await call('drime_workflow', { action: 'get', name: 'Nowe Filmy' })).result.open.about[1], /w środku\.mp4/);

  assert.equal((await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 2, note: 'x' })).error.code, 'CONFLICT');
  assert.equal((await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 1 })).error.code, 'BAD_INPUT');
  const two = await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 1, note: 'nie ma strony' });
  assert.deepEqual([two.result.do, two.result.list[0]], ['Zapytaj.', '[x] 1. Sprawdź - nie ma strony']);
  assert.equal((await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 1, note: 'jeszcze raz' })).error.code, 'CONFLICT');
  assert.equal((await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 2, note: 'zgoda' })).result.finished, true);
  assert.equal((await call('drime_status', {})).workflows[0].openAtStage, undefined);
  assert.equal((await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 2, note: 'x' })).error.code, 'CONFLICT');
});

test('uploads of files and folders start it; an abandoned run begins anew and keeps what it was about', async (t) => {
  const { call, home } = await ready(t);
  await call('drime_workflow', { ...films, when: { actions: ['upload'], workspace: 'Firma', files: ['text'] } });
  const sent = await call('drime_upload', { text: 'a', name: 'a.txt', destination: 81 });
  assert.deepEqual([sent.status, names(sent)], ['done', ['nowe filmy 1']]);
  await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 1, note: 'ok' });
  const file = path.join(home.env.DRIME_MCP_HOME!, 'state', 'workflows', 'nowe filmy.json');
  writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), updated: new Date(Date.now() - 86_400_000).toISOString() }));
  const local = path.join(home.env.DRIME_MCP_HOME!, '..', 'paczka');
  mkdirSync(local, { recursive: true });
  writeFileSync(path.join(local, 'b.txt'), 'b');
  const folder = await call('drime_upload', { localPath: local, destination: 81 });
  assert.deepEqual([folder.status, folder.workflows?.[0].stage, folder.workflows?.[0].about.length], ['done', 1, 2]);
  assert.equal((await call('drime_workflow', { action: 'stop', name: 'nowe filmy' })).status, 'done');
  assert.equal((await call('drime_workflow', { action: 'stop', name: 'nowe filmy' })).status, 'skipped');
});

test('a new session is told once about a run that waits, also when its first call fails', async (t) => {
  const { call, home } = await ready(t);
  const config = path.join(home.env.DRIME_MCP_HOME!, 'config', 'workflows');
  const state = path.join(home.env.DRIME_MCP_HOME!, 'state', 'workflows');
  for (const folder of [config, state]) mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(config, 'x.md'), '---\ndescription: d\n---\n## A\na\n\n## B\nb\n');
  const now = new Date().toISOString();
  writeFileSync(path.join(state, 'x.json'), JSON.stringify({ started: now, updated: now, stage: 1, notes: ['n'], about: ['folder Kurs'] }));
  assert.match((await call('drime_page_read', { page: 'nie ma' })).next, /"x" at stage 2 of 2 \("B"; d\)/);
  assert.doesNotMatch((await call('drime_page_read', { page: 'nie ma' })).next ?? '', /at stage/);
});

test('pages and tables start one too, but not again while it is open; by hand works without conditions', async (t) => {
  const { call } = await ready(t);
  await call('drime_workflow', { action: 'save', name: 'strony', description: 'd', when: { actions: ['page', 'table'] }, stages });
  await call('drime_workflow', { action: 'save', name: 'ręcznie', description: 'd', stages });
  assert.deepEqual(names(await call('drime_page_write', { title: 'Kurs', markdown: 'x' })), ['strony 1']);
  const table = await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] } });
  assert.deepEqual([names(table), table.workflows[0].do], [['strony 1'], undefined]);
  assert.equal((await call('drime_workflow', { action: 'start', name: 'recznie', note: 'folder Kurs' })).result.about[0], 'folder Kurs');
});

test('conditions that can never fit are refused, nothing is saved without a yes, templates only need their blanks', async (t) => {
  const { call, home } = await ready(t, false);
  const refused = async (change: object) => (await call('drime_workflow', { ...films, ...change })).error?.code;
  assert.equal(await refused({ when: { actions: ['upload'], workspace: 'Frima' } }), 'BAD_INPUT');
  assert.equal(await refused({ when: { actions: ['upload'], workspace: 'Firma', folder: '/nie ma' } }), 'NOT_FOUND');
  assert.equal(await refused({ when: { actions: ['page'], workspace: 'Firma', folder: '/Umowy' } }), 'BAD_INPUT');
  assert.equal(await refused({ stages: [{ title: 'a', steps: 'b\n## c' }] }), 'BAD_INPUT');
  assert.equal(await refused({ name: '../x' }), 'BAD_INPUT');

  const guide = (await call('drime_workflow', { action: 'guide' })).result;
  assert.match(guide.guide, /Conditions/);
  assert.deepEqual(guide.templates.find(({ name }: any) => name === 'summary-after-new-films').fill, ['workspace']);
  const fromTemplate = { action: 'save', name: 'z wzoru', template: 'summary-after-new-films' };
  assert.match((await call('drime_workflow', fromTemplate)).error.drime ?? (await call('drime_workflow', fromTemplate)).error.message, /Missing: workspace/);
  assert.equal((await call('drime_workflow', { ...fromTemplate, fill: { workspace: 'Firma' } })).status, 'preview');
  assert.deepEqual((await call('drime_workflow', { action: 'list' })).result.workflows, []);
  assert.equal((await call('drime_workflow', { ...fromTemplate, fill: { workspace: 'Firma' }, confirm: true })).status, 'done');
  assert.deepEqual((await call('drime_workflow', { action: 'get', name: 'z wzoru' })).result.when, { actions: ['upload', 'move', 'copy'], workspace: 'Firma', files: ['video'] });

  // A broken file must not break the work itself, and one without a head only starts by hand.
  const folder = path.join(home.env.DRIME_MCP_HOME!, 'config', 'workflows');
  writeFileSync(path.join(folder, 'własny.md'), 'Zrób porządek');
  writeFileSync(path.join(folder, 'dobry.md'), '---\n\nDescription: d\nActions: Move\n\n---\n## A\na\n\n---\nb');
  writeFileSync(path.join(folder, 'zły.md'), '---\nactions: move, wyślij\n---\nx');
  mkdirSync(path.join(folder, 'folder.md'));
  mkdirSync(path.join(home.env.DRIME_MCP_HOME!, 'state', 'workflows', 'zły.json'), { recursive: true });
  const listed = (await call('drime_workflow', { action: 'list' })).result.workflows;
  assert.match(listed.find(({ name }: any) => name === 'zły').starts, /do not exist: wyślij/);
  const moved = await call('drime_move', { items: [85], destination: 81 });
  assert.equal(moved.status, 'done');
  assert.match(moved.warnings[0], /could not be checked/);
  assert.deepEqual(names(moved), ['dobry 1', 'z wzoru 1']);
  assert.equal(moved.workflows[0].do, 'a\n\n---\nb');
});

test('every template is complete: it has conditions or blanks as its guide says, and no blank is left', async (t) => {
  const { call, client } = await ready(t, false);
  const tools = (await client.listTools()).tools.map(({ name }) => name);
  for (const [tool, kind] of [['drime_skill', 'skills'], ['drime_workflow', 'workflows']] as const) {
    const { templates } = (await call(tool, { action: 'guide' })).result;
    assert.equal(templates.length, readdirSync(new URL(`../guide/templates/${kind}/`, import.meta.url)).length);
    for (const { name, description, fill } of templates) {
      assert.ok(description, name);
      const values = Object.fromEntries(fill.map((key: string) => [key, key === 'workspace' ? 'Firma' : key === 'folder' ? '/Umowy' : `wartość ${key}`]));
      const preview = await call(tool, { action: 'save', name, template: name, fill: values });
      assert.equal(preview.status, 'preview', `${name}: ${JSON.stringify(preview.error)}`);
      const [text] = preview.result.wouldAffect;
      assert.doesNotMatch(text, /\{\{/);
      for (const [used] of text.matchAll(/drime_[a-z_]+/g)) assert.ok(tools.includes(used), used);
    }
  }
});

test('a folder copied from another workspace is looked through, and what comes in after stage 1 is not forgotten', async (t) => {
  const { call } = await ready(t);
  await call('drime_workflow', films);
  assert.match((await call('drime_copy', { items: [82], destination: 80 })).workflows?.[0].about[0], /copy in "\/Umowy\/Kurs"[^]*w środku\.mp4/);
  await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 1, note: 'ok' });
  assert.match((await call('drime_copy', { items: [84], destination: 80 })).next, /do again for it/);
  const end = await call('drime_workflow', { action: 'done', name: 'nowe filmy', stage: 2, note: 'ok' });
  assert.match(end.result.cameInMeanwhile[0], /film 84/);
  assert.match(end.next, /start the workflow again/);
});

test('a text too long to be shown cannot be saved, also not with confirm', async (t) => {
  const { call } = await ready(t, false);
  const long = { ...films, stages: Array.from({ length: 6 }, (_, index) => ({ title: `${index}`, steps: 'x'.repeat(4000) })) };
  for (const confirm of [false, true, true]) assert.equal((await call('drime_workflow', { ...long, confirm })).error.code, 'BAD_INPUT');
});
