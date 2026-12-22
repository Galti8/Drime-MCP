// What the audit of December 2026 found (docs/research/16-audyt.md): each of these once went wrong.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';
import { fromMarkdown } from '../src/pages/markdown.ts';
import { findOperations } from '../src/registry/search.ts';

test('two uploads of one name at the same time: the second one is refused, nothing is replaced', async (t) => {
  const { call, entries } = await start(t);
  const replies = await Promise.all(['one', 'two'].map((text) => call('drime_upload', { text, name: 'same.txt' })));
  assert.deepEqual(replies.map((reply) => reply.status ?? reply.error.code).sort(), ['done', 'failed']);
  assert.equal(replies.find((reply) => reply.isError)!.error.code, 'CONFLICT');
  assert.deepEqual([...entries.values()].filter(({ name }) => name === 'same.txt').length, 1);
  const both = await Promise.all(['a', 'b'].map((text) => call('drime_upload', { text, name: 'same.txt', onConflict: 'rename' })));
  assert.deepEqual(both.map((reply) => reply.result.file.name).sort(), ['same (1).txt', 'same (2).txt']);
});

test('two changes of one page at the same time are both kept', async (t) => {
  const { call } = await start(t);
  await call('drime_page_write', { title: 'P', markdown: 'raz\n\ndwa' });
  await Promise.all([['raz', 'RAZ'], ['dwa', 'DWA']].map(([old, next]) => call('drime_page_write', { page: 'P', edits: [{ old, new: next }] })));
  assert.equal((await call('drime_page_read', { page: 'P' })).result.markdown, 'RAZ\n\nDWA');
});

test('a page that was changed but cannot be read back is "uncertain", and undo still works', async (t) => {
  const { call, notes, trouble } = await start(t);
  const { result } = await call('drime_page_write', { title: 'P', markdown: 'raz' });
  Object.assign(trouble, { pageUnread: true, unreadAfter: notes.get(result.id).updated_at });
  const unread = await call('drime_page_write', { page: 'P', edits: [{ old: 'raz', new: 'dwa' }] });
  assert.equal(unread.status, 'uncertain', JSON.stringify(unread));
  assert.equal(unread.result.id, result.id);
  trouble.pageUnread = false;
  assert.equal((await call('drime_page_write', { page: 'P', undo: true })).status, 'done');
  assert.equal((await call('drime_page_read', { page: 'P' })).result.markdown, 'raz');
});

test('a long page comes in parts, and an id inside a title is not taken for the page', async (t) => {
  const { call } = await start(t);
  const title = 'Raport 7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d';
  await call('drime_page_write', { title, markdown: Array.from({ length: 9000 }, (_line, index) => `w${index}`).join('\n\n') });
  const first = await call('drime_page_read', { page: title });
  const offset = Number(first.next.match(/offset (\d+)/)[1]);
  const second = await call('drime_page_read', { page: title, offset });
  assert.match(first.result.markdown + second.result.markdown, /^w0\n[^]*\nw8999$/);
  assert.equal(second.next, undefined);
});

test('the folder decides about the workspace, whatever the call says', async (t) => {
  const { run } = await start(t);
  assert.equal((await run('folders.create', { name: 'x', parentId: 20, workspaceId: 0 })).result.folder.workspaceId, 7);
  assert.equal((await run('files.list', { folderId: 20, workspaceId: 0 })).result.items.length, 2);
});

test('a yes counts only for the entry that was shown, also when another looks the same', async (t) => {
  const { call, add, entries } = await start(t);
  const [a, b] = [add('raport.pdf', null), add('raport.pdf', 20, 7)];
  assert.equal((await call('drime_delete', { items: [a.id], permanent: true })).status, 'preview');
  assert.equal((await call('drime_delete', { items: [b.id], permanent: true, confirm: true })).status, 'preview');
  assert.ok(entries.has(a.id) && entries.has(b.id));
});

test('an invitation needs the user, and the user sees who gets what', async (t) => {
  const { run, writes, asked } = await start(t, 'decline');
  const params = { entryId: 1, emails: ['anna@example.com'], permissions: ['view'] };
  assert.equal((await run('sharing.invite', params, true)).error.code, 'DECLINED');
  assert.match(asked[0]!, /"private.txt".*view for anna@example.com/);
  assert.equal(writes().length, 0);
});

test('a delete that worked before Drime answered is not reported as a failure', async (t) => {
  const { run, call, trouble, links } = await start(t);
  await call('drime_link', { item: 1, action: 'create' });
  await run('links.delete', { entryId: 1 });
  trouble.next = 'after';
  assert.equal((await run('links.delete', { entryId: 1 }, true)).status, 'done');
  assert.equal(links.size, 0);
  assert.equal((await run('links.delete', { entryId: 1 }, true)).error.code, 'NOT_FOUND');
});

test('the trash of one workspace is not emptied together with all the others', async (t) => {
  const { call } = await start(t);
  assert.equal((await call('drime_trash', { action: 'empty', workspace: 'Firma' })).error.code, 'BAD_INPUT');
});

test('drime_run moves with the same care as drime_move', async (t) => {
  const { run, add, entries } = await start(t);
  const folder = add('A', null, 0, 'folder');
  add('PRIVATE.txt', folder.id);
  assert.equal((await run('files.move', { entryIds: [1], destinationId: folder.id })).error.code, 'CONFLICT');
  assert.equal((await run('files.move', { entryIds: [folder.id], destinationId: folder.id })).error.code, 'BAD_INPUT');
  assert.equal(entries.get(1)!.parent_id, null);
  const other = add('B', null, 0, 'folder');
  assert.equal((await run('files.move', { entryIds: [1], destinationId: other.id })).status, 'done');
});

test('what is not possible is said, and taking access away is not mixed up with deleting', async (t) => {
  const { call } = await start(t);
  assert.match((await call('drime_find', { query: 'otwórz mój sejf' })).note, /Vault is not supported/);
  assert.match((await call('drime_find', { query: 'usuń członka z workspace' })).note, /members/);
  assert.equal(findOperations('usuń Annę z pliku')[0]!.id, 'sharing.remove');
  assert.equal(findOperations('remove Anna from the file')[0]!.id, 'sharing.remove');
});

test('preferences saved by an editor that adds a mark in front still work', async (t) => {
  const { call, home } = await start(t);
  await call('drime_prefs', { action: 'set', key: 'verify', value: 'full' });
  writeFileSync(path.join(home.env.DRIME_MCP_HOME, 'config', 'prefs.json'), '\uFEFF{"version":1,"verify":"basic"}');
  assert.equal((await call('drime_prefs', { action: 'get' })).prefs.verify, 'basic');
});

test('crossed tags style only their own words', () => {
  const [block] = fromMarkdown('<b>a<i>b</b>c</i>d');
  assert.deepEqual(block!.content.map(({ text, styles }: any) => [text, Object.keys(styles).join()]), [['a', 'bold'], ['b', 'bold,italic'], ['c', 'italic'], ['d', '']]);
});

test('who has access is shown, and taking it away is read back', async (t) => {
  const { call, run, entries, trouble } = await start(t);
  entries.get(1)!.users = [{ id: 3, display_name: 'Ja', email: 'ja@example.com', owns_entry: true }, { id: 9, display_name: 'Anna', email: 'anna@example.com', owns_entry: false }];
  const { result } = await call('drime_info', { item: 1 });
  assert.deepEqual([result.sharedWith, result.hasLink], [[{ id: 9, name: 'Anna', email: 'anna@example.com' }], false]);
  trouble.keepsAccess = true;
  assert.equal((await run('sharing.remove', { entryId: 1, userId: 9 })).status, 'failed');
  trouble.keepsAccess = false;
  assert.equal((await run('sharing.remove', { entryId: 1, userId: 9 })).status, 'done');
  assert.equal(findOperations('kto ma dostęp do pliku')[0]!.id, 'files.get');
});
