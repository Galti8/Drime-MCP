// drime_find / drime_describe / drime_run over stdio against a fake Drime that remembers changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers/start.ts';

test('find, describe and helpful errors', async (t) => {
  const { call, run, seen } = await start(t);
  assert.equal((await call('drime_find', { query: 'udostępnij link' })).operations[0].id, 'links.create');
  assert.ok((await call('drime_find', { query: 'xyzzy' })).operations.length > 30);
  const described = await call('drime_describe', { id: 'files.move' });
  assert.deepEqual(described.params.required, ['entryIds', 'destinationId']);
  assert.match((await call('drime_describe', { id: 'files.delete' })).error.drime, /files\./);
  const bad = await run('files.move', { entryIds: ['1'], destinationId: 2 });
  assert.equal(bad.isError, true);
  assert.equal(bad.error.code, 'BAD_INPUT');
  assert.ok(bad.error.fields.schema && bad.error.fields.example);
  assert.equal(seen.length, 0);
});

test('a file missing in the default workspace: the model is told to ask about the others, and nothing else is searched', async (t) => {
  const { run, seen } = await start(t);
  const missing = await run('files.list', { query: 'umowa najmu' });
  assert.deepEqual(missing.workspace, { id: 0, from: 'default', name: 'personal' });
  assert.match(missing.next, /ask whether to look in the other workspaces: "Firma", "Archiwum"\./);
  assert.match(missing.warnings[0], /only found something similar/);
  assert.deepEqual(seen.filter((request) => request.url.includes('query=')).map((request) => new URL(request.url, 'http://x').searchParams.get('workspaceId')), ['0']);

  const found = await run('files.list', { query: 'umowa najmu', workspaceId: 7 });
  assert.equal(found.result.items.some((item: { name: string }) => item.name === 'Umowa najmu 2026.pdf'), true);
  assert.equal(found.next, undefined);
  assert.equal((await run('files.list', { query: 'private' })).next, undefined);
});

test('what cannot be taken back is shown first: the text of a note, a comment', async (t) => {
  const { run, notes, comments } = await start(t);
  const { note } = (await run('notes.create', { title: 'Lista', content: 'mleko' })).result;
  const asked = await run('notes.replaceText', { noteId: note.id, content: 'chleb' });
  assert.equal(asked.status, 'preview');
  assert.match(asked.result.wouldAffect[0], /"Lista": mleko/);
  assert.equal(notes.get(note.id).plain_text, 'mleko');
  const [comment] = (await run('comments.add', { id: 1, text: 'ważne' })).result.comment;
  assert.match((await run('comments.delete', { entryId: 1, id: comment.id })).result.wouldAffect[0], /ważne/);
  assert.equal(comments.size, 1);
  assert.equal((await run('comments.delete', { entryId: 1, id: 999 })).error.code, 'NOT_FOUND');
});

test('an entry of another workspace works without naming the workspace', async (t) => {
  const { run, seen, entries } = await start(t);
  const folder = await run('files.list', { folderId: 20 });
  assert.deepEqual(folder.workspace, { id: 7, from: 'entry', name: 'Firma' });
  assert.equal(folder.result.items.length, 1);
  assert.equal((await run('files.update', { entryId: 21, name: 'nowa.pdf' })).status, 'done');
  assert.equal(entries.get(21)!.name, 'nowa.pdf');
  assert.match(seen.find((request) => request.headers['x-http-method-override'] === 'PUT')!.url, /workspaceId=7/);
  assert.equal((await run('folders.create', { name: 'Aneksy', parentId: 20 })).result.folder.workspaceId, 7);
});

test('a workspace that does not exist is an error, not an empty list, and the preference is used', async (t) => {
  const { run, call, writes } = await start(t);
  const wrong = await run('files.list', { workspaceId: 999 });
  assert.equal(wrong.error.code, 'BAD_INPUT');
  assert.match(wrong.error.drime, /Available: personal, Firma, Archiwum/);
  assert.equal((await run('files.list', { workspaceId: 'archiwum' })).status, 'done');
  assert.equal((await run('folders.create', { name: 'x', parentId: null, workspaceId: 999 })).error.code, 'BAD_INPUT');
  assert.equal(writes().length, 0);
  await call('drime_prefs', { action: 'set', key: 'workspaceId', value: 7 });
  const listed = await run('files.list');
  assert.deepEqual(listed.workspace, { id: 7, from: 'prefs', name: 'Firma' });
  assert.equal(listed.result.items[0].name, 'Umowy');
});

test('writes are read back; an unclear answer is settled by looking', async (t) => {
  const { run, trouble, entries } = await start(t);
  const created = await run('folders.create', { name: 'Nowy', parentId: null });
  assert.equal(created.ok, true);
  assert.equal(created.verified.passed, true);
  const id = created.result.folder.id;

  trouble.next = 'after';
  const trashed = await run('files.trash', { entryIds: [1] });
  assert.equal(trashed.status, 'done', JSON.stringify(trashed));

  trouble.next = 'after';
  const unclear = await run('folders.create', { name: 'Drugi', parentId: null });
  assert.equal(unclear.status, 'uncertain');
  assert.equal(unclear.isError, true);

  trouble.next = 'before';
  const link = await run('links.create', { entryId: id, allowEdit: true });
  assert.equal(link.status, 'failed');
  assert.equal((await run('links.create', { entryId: id, allowEdit: true })).status, 'done');

  const typo = await run('files.trash', { entryIds: [555] });
  assert.equal(typo.error.code, 'INVALID_PARAMS');
  assert.ok(entries.has(id));
});

for (const era of ['legacy', 'modern'] as const) {
  test(`deleting for good, ${era} era: a person decides, the model cannot confirm for them`, async (t) => {
    const no = await start(t, 'decline', era);
    no.entries.get(1)!.deleted_at = 'now';
    const declined = await no.run('files.deleteForever', { entryIds: [1] }, true);
    assert.equal(declined.status, 'skipped');
    assert.match(no.asked[0]!, /private\.txt/);
    assert.equal(no.writes().length, 0);

    const yes = await start(t, 'accept', era);
    yes.entries.get(1)!.deleted_at = 'now';
    const gone = await yes.run('files.deleteForever', { entryIds: [1] });
    assert.equal(gone.status, 'done', JSON.stringify(gone));
    assert.equal(yes.asked.length, 1);
    assert.ok(!yes.entries.has(1));
  });
}

test('a client that cannot ask gets a preview first', async (t) => {
  const { run, writes, entries, workspaces } = await start(t);
  assert.match((await run('files.deleteForever', { entryIds: [1] }, true)).error.drime, /not in the trash/);
  entries.get(1)!.deleted_at = 'now';
  const preview = await run('files.deleteForever', { entryIds: [1] });
  assert.equal(preview.status, 'preview');
  assert.equal(preview.ok, false);
  assert.match(preview.result.wouldAffect[0], /private\.txt/);
  assert.match((await run('workspaces.delete', { id: 7 })).result.wouldAffect[0], /Firma.*2 member/);
  assert.equal(writes().length, 0);
  assert.equal((await run('files.deleteForever', { entryIds: [1] }, true)).status, 'done');
  assert.equal((await run('workspaces.delete', { id: 7 }, true)).status, 'done');
  assert.deepEqual(workspaces.map((workspace) => workspace.id), [8]);
});
