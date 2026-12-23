import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { OPERATIONS } from '../src/registry/ops.ts';
import { start } from './helpers/start.ts';

type Fake = Awaited<ReturnType<typeof start>>;
const limit = ({ home }: Fake, writeWorkspaces: number[]) => {
  const folder = path.join(home.env.DRIME_MCP_HOME, 'config');
  mkdirSync(folder, { recursive: true });
  writeFileSync(path.join(folder, 'prefs.json'), JSON.stringify({ version: 1, writeWorkspaces }));
};

test('with a limit every operation that changes something is refused outside it', async (t) => {
  const drime = await start(t, 'accept');
  const { add, run, writes, call, tables, notes } = drime;
  add('film.mp4', null, 0, 'video', 123);
  add('F', null, 0, 'folder', 456);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] } });
  limit(drime, [7]);
  const before = writes().length;
  const noteId = [...notes.keys()][0];
  const tableId = [...tables.keys()][0];
  for (const op of OPERATIONS.filter(({ risk }) => risk !== 'read')) {
    const keys = { ...op.inPath, ...op.inQuery, ...op.inBody };
    const params = {
      ...op.example, ...('entryId' in keys ? { entryId: 123 } : {}), ...('entryIds' in keys ? { entryIds: [123] } : {}), ...('noteId' in keys ? { noteId } : {}), ...('tableId' in keys ? { tableId } : {}),
      ...('workspaceId' in keys ? { workspaceId: 0 } : {}), ...('file' in keys ? { file: 456 } : {}), ...('file_id' in keys ? { file_id: 123 } : {}), ...('destinationId' in keys ? { destinationId: null } : {}), ...('parentId' in keys ? { parentId: 456 } : {}),
      ...(op.id.startsWith('comments.') && op.id !== 'comments.delete' && op.id !== 'comments.update' ? { id: 123 } : {}), ...(op.id.startsWith('workspaces.') && 'id' in keys ? { id: 8 } : {}),
    };
    const answer = await run(op.id, params);
    assert.equal(answer.error?.code, 'WORKSPACE_LOCKED', `${op.id}: ${JSON.stringify(answer).slice(0, 300)}`);
  }
  assert.equal(writes().length, before);
  assert.deepEqual(drime.asked, []);
});

test('with a limit the own tools write inside it and nowhere else', async (t) => {
  const drime = await start(t, 'accept');
  const { add, call, writes, entries } = drime;
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nTo jest tekst i nie ma w nim nic\n';
  for (const [space, top] of [[0, 50], [7, 60]] as const) {
    add('Kurs', null, space, 'folder', top);
    add('Film.mp4', top, space, 'video', top + 1);
    add('Film.pl.srt', top, space, 'text', top + 2, srt);
    await call('drime_page_write', { title: `Strona ${space}`, markdown: 'x', workspace: space });
    await call('drime_table_write', { create: { title: `T${space}`, page: `Strona ${space}`, columns: [{ name: 'Film', type: 'text' }] }, workspace: space, add: [{ Film: 'A' }] });
  }
  limit(drime, [7]);
  const jobs = (space: number, top: number): Array<[string, object]> => [
    ['drime_upload', { text: 'x', name: 'a.txt', destination: top }],
    ['drime_mkdir', { path: '/Kurs/Nowy', workspace: space }],
    ['drime_move', { items: [top + 2], newName: 'Film.pl.srt.txt' }],
    ['drime_move', { items: [top + 2], newName: 'Film.pl.srt' }],
    ['drime_copy', { items: [top + 2], destination: top }],
    ['drime_subtitles', { folder: top }],
    ['drime_link', { action: 'create', item: top + 1 }],
    ['drime_page_write', { page: `Strona ${space}`, edits: [{ old: 'x', new: 'y' }], workspace: space }],
    ['drime_page_write', { title: 'Nowa', markdown: 'x', workspace: space }],
    ['drime_comments', { page: `Strona ${space}`, workspace: space, action: 'add', text: 'x' }],
    ['drime_page_copy', { page: `Strona ${space}`, title: 'Kopia', workspace: space }],
    ['drime_table_write', { table: `T${space}`, workspace: space, add: [{ Film: 'B' }] }],
    ['drime_table_write', { create: { title: 'T2', page: `Strona ${space}`, columns: [{ name: 'Film', type: 'text' }] }, workspace: space }],
    ['drime_delete', { items: [top + 2] }],
  ];
  const before = writes().length;
  for (const [name, args] of jobs(0, 50)) assert.equal((await call(name, args as Record<string, unknown>)).error?.code, 'WORKSPACE_LOCKED', name);
  add('Inny.mp4', 50, 0, 'video', 70);
  // From a free workspace into the allowed one is a change of both.
  assert.equal((await call('drime_move', { items: [70], destination: 60 })).error?.code, 'WORKSPACE_LOCKED');
  assert.equal(writes().length, before);
  assert.equal(entries.get(70)!.parent_id, 50);
  for (const [name, args] of jobs(7, 60)) {
    const answer = await call(name, args as Record<string, unknown>);
    assert.ok(['done', 'skipped'].includes(answer.status), `${name}: ${JSON.stringify(answer).slice(0, 400)}`);
  }
});

test('the limit is set by names, and only a person can set or lift it', async (t) => {
  const { call, asked, add } = await start(t, 'accept');
  add('Kurs', null, 0, 'folder', 50);
  const answer = await call('drime_prefs', { action: 'set', key: 'writeWorkspaces', value: ['Firma'] });
  assert.deepEqual(answer.prefs.writeWorkspaces, [7]);
  assert.match(asked[0]!, /writeWorkspaces = \["Firma"\]/);
  assert.equal((await call('drime_mkdir', { path: '/Kurs/A', workspace: 0 })).error.code, 'WORKSPACE_LOCKED');
  assert.equal((await call('drime_list', { folder: 50 })).status, 'done');
  await call('drime_prefs', { action: 'unset', key: 'writeWorkspaces' });
  assert.equal(asked.length, 2);
  assert.equal((await call('drime_mkdir', { path: '/Kurs/A' })).status, 'done');

  const no = await start(t, 'decline');
  assert.equal((await no.call('drime_prefs', { action: 'set', key: 'writeWorkspaces', value: ['Firma'] })).code, 'DECLINED');
  const alone = await start(t);
  const terminal = await alone.call('drime_prefs', { action: 'set', key: 'writeWorkspaces', value: ['Firma'] });
  assert.equal(terminal.code, 'TERMINAL_ONLY');
  assert.match(JSON.stringify(terminal), /prefs set writeWorkspaces \[7\]/);
});
