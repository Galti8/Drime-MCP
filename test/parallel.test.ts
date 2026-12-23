// Calls that run at the same time, and how often a single call asks Drime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

type Fake = Awaited<ReturnType<typeof start>>;
const inFolder = (entries: Fake['entries'], folder: number | null) => [...entries.values()].filter((entry) => entry.parent_id === folder && !entry.deleted_at).map((entry) => entry.name);
const until = async (ready: () => boolean) => {
  for (let i = 0; !ready(); i++) {
    assert.ok(i < 200, 'waited too long');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};

test('parallel mkdir calls create the folder above only once', async (t) => {
  const { call, entries } = await start(t);
  const made = await Promise.all(['PL', 'EN', 'DE'].map((name) => call('drime_mkdir', { path: `/Kurs/${name}` })));
  assert.deepEqual(made.map((one) => one.status), ['done', 'done', 'done'], JSON.stringify(made));
  assert.equal([...entries.values()].filter((entry) => entry.name === 'Kurs').length, 1);
  assert.equal((await call('drime_list', { folder: '/Kurs' })).result.items.length, 3);
});

test('parallel moves of files with the same name leave one of them where it was', async (t) => {
  const { call, add, entries } = await start(t);
  for (const id of [30, 31, 32]) add(`F${id}`, null, 0, 'folder', id);
  add('x.txt', 30, 0, 'text', 40);
  add('x.txt', 31, 0, 'text', 41);
  const moved = await Promise.all([40, 41].map((id) => call('drime_move', { items: [id], destination: '/F32' })));
  assert.deepEqual(moved.map((one) => one.error?.code ?? one.status).sort(), ['CONFLICT', 'done'], JSON.stringify(moved));
  assert.deepEqual(inFolder(entries, 32), ['x.txt']);
});

test('a move and an upload of the same name into one folder do not both succeed', async (t) => {
  const { call, add, entries } = await start(t);
  add('A', null, 0, 'folder', 30);
  add('C', null, 0, 'folder', 32);
  add('x.txt', 30, 0, 'text', 40);
  const both = await Promise.all([
    call('drime_upload', { text: 'new', name: 'x.txt', destination: 32 }),
    call('drime_move', { items: [40], destination: 32 }),
  ]);
  assert.equal(both.filter((one) => one.error?.code === 'CONFLICT').length, 1, JSON.stringify(both));
  assert.deepEqual(inFolder(entries, 32), ['x.txt']);
});

test('a hanging upload holds up only its own name, and cancelling it frees the queue', async (t) => {
  const { call, client, add, entries, seen, trouble, home } = await start(t);
  add('A', null, 0, 'folder', 30);
  add('C', null, 0, 'folder', 32);
  add('big.bin', 30, 0, 'text', 40);
  add('other.txt', 30, 0, 'text', 41);
  const local = path.join(home.home, 'docs', 'big.bin');
  writeFileSync(local, 'a'.repeat(6 * 1024 * 1024));
  trouble.hangPart = 1;
  const stop = new AbortController();
  const hanging = client.callTool({ name: 'drime_upload', arguments: { localPath: local, destination: 32 } }, { signal: stop.signal }).catch(() => 'cancelled');
  await until(() => seen.some(({ url }) => url.startsWith('/storage/')));

  assert.equal((await call('drime_move', { items: [41], destination: 32 })).status, 'done');
  const waiting = call('drime_move', { items: [40], destination: 32 });
  await new Promise((resolve) => setTimeout(resolve, 300));
  assert.equal(entries.get(40)!.parent_id, 30);
  stop.abort();
  await hanging;
  assert.equal((await waiting).status, 'done');
});

test('drime_run files.update cannot rename onto a taken name', async (t) => {
  const { run, add, entries, seen } = await start(t);
  add('a.txt', null, 0, 'text', 40);
  add('b.txt', null, 0, 'text', 41);
  const clash = await run('files.update', { entryId: 41, name: 'A.txt' });
  assert.equal(clash.error?.code, 'CONFLICT', JSON.stringify(clash));
  assert.equal(entries.get(41)!.name, 'b.txt');
  assert.equal((await run('files.update', { entryId: 41, name: 'c.txt' })).status, 'done');
  assert.equal(entries.get(41)!.name, 'c.txt');
  await run('files.update', { entryId: 40, description: 'notes' });
  assert.equal(JSON.parse(seen.filter(({ method }) => method === 'POST').at(-1)!.body).description, 'notes');
});

test('fifty paths in one call list each folder once', async (t) => {
  const { call, add, seen } = await start(t);
  add('Kurs', null, 7, 'folder', 30);
  for (let i = 0; i < 50; i++) add(`f${i}.txt`, 30, 7, 'text', 1000 + i);
  const items = Array.from({ length: 50 }, (_, i) => `/Kurs/f${i}.txt`);
  const gone = await call('drime_delete', { items, workspace: 'Firma' });
  assert.equal(gone.status, 'done', JSON.stringify(gone));
  t.diagnostic(`requests ${seen.length}`);
  assert.equal(seen.filter(({ url }) => url.includes('/drive/file-entries')).length, 2, `requests ${seen.length}`);
  // Nothing is remembered for the next call.
  assert.equal((await call('drime_delete', { items: ['/Kurs/f0.txt'], workspace: 'Firma' })).error.code, 'NOT_FOUND');
});

test('the workspaces are asked for once, and again for one that is not remembered', async (t) => {
  const { call, run, workspaces, seen } = await start(t);
  const asked = () => seen.filter(({ url }) => url.includes('/me/workspaces')).length;
  assert.equal((await call('drime_mkdir', { path: '/A', workspace: 'Firma' })).status, 'done');
  await call('drime_list', { workspace: 'Firma' });
  assert.equal(asked(), 1);

  workspaces.push({ id: 9, name: 'Nowa', members_count: 1 });
  assert.equal((await call('drime_mkdir', { path: '/B', workspace: 'Nowa' })).status, 'done');
  assert.equal(asked(), 2);
  await call('drime_status', {});
  assert.equal(asked(), 3);

  // A workspace deleted by this server is not taken from memory.
  await run('workspaces.delete', { id: 9 });
  assert.equal((await run('workspaces.delete', { id: 9 }, true)).ok, true);
  assert.ok(!workspaces.some(({ id }) => id === 9));
  assert.equal((await call('drime_mkdir', { path: '/C', workspace: 'Nowa' })).error.code, 'BAD_INPUT');
});
