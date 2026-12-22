// The everyday tools over stdio against a fake Drime that remembers changes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

const MB = 1024 * 1024;
test('list, info and search take paths; a missing name leads to a question about other workspaces', async (t) => {
  const { call, add, seen } = await start(t);
  const nfd = add('Łódź é'.normalize('NFD'), null, 0, 'folder');
  add('a.txt', nfd.id);
  assert.equal((await call('drime_list', {})).result.items.length, 2);
  assert.equal((await call('drime_list', { folder: '/Łódź é' })).result.items[0].name, 'a.txt');
  assert.equal((await call('drime_info', { item: '/Łódź é/a.txt' })).result.path.normalize('NFC'), '/Łódź é/a.txt');
  assert.deepEqual((await call('drime_list', { folder: 20 })).workspace, { id: 7, from: 'entry', name: 'Firma' });

  const before = seen.length;
  const missing = await call('drime_info', { item: '/Umowa najmu 2026.pdf' });
  assert.equal(missing.error.code, 'NOT_FOUND');
  assert.match(missing.next, /ask whether to look in the other workspaces: "Firma"/);
  assert.ok(seen.slice(before).every(({ url }) => !/workspaceId=[78]/.test(url)));
  assert.equal((await call('drime_info', { item: '/Umowy/Umowa najmu 2026.pdf', workspace: 'firma' })).result.id, 21);
  assert.match((await call('drime_search', { query: 'umowa najmu' })).next, /ask whether/);

  add('a.txt', nfd.id);
  const twice = await call('drime_info', { item: '/Łódź é/a.txt' });
  assert.equal(twice.error.code, 'AMBIGUOUS');
  assert.equal(twice.error.fields.length, 2);
  assert.equal((await call('drime_list', { folder: '/private.txt' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_list', { folder: '/../x' })).error.code, 'BAD_INPUT');
});

test('status shows the account, and says so when Drime refuses', async (t) => {
  const { client } = await start(t);
  const status = (await client.callTool({ name: 'drime_status', arguments: {} })).structuredContent as any;
  assert.deepEqual(status.account.workspaces.map(({ id }: { id: number }) => id), [0, 7, 8]);
  assert.equal(status.token, 'env');
});

test('mkdir creates only what is missing', async (t) => {
  const { call, entries, writes } = await start(t);
  const made = await call('drime_mkdir', { path: '/A/B/C' });
  assert.equal(made.status, 'done', JSON.stringify(made));
  assert.deepEqual(made.result.created, ['A', 'B', 'C']);
  assert.equal(entries.get(made.result.folder.id)!.path.split('/').length, 3);
  assert.equal((await call('drime_mkdir', { path: '/A/B/C' })).status, 'skipped');
  assert.deepEqual((await call('drime_mkdir', { path: '/A/D' })).result.created, ['D']);
  assert.equal(writes().length, 4);
  assert.equal((await call('drime_mkdir', { path: '/private.txt' })).error.code, 'CONFLICT');
  assert.equal((await call('drime_mkdir', { path: '/x', workspace: 999 })).error.code, 'BAD_INPUT');
});

test('downloads: where to, no silent overwrite, incomplete files are not kept', async (t) => {
  const { call, trouble, home, seen, entries } = await start(t);
  const docs = path.join(home.home, 'docs');
  const saved = await call('drime_download', { item: '/private.txt', to: docs });
  assert.equal(saved.status, 'done', JSON.stringify(saved));
  assert.equal(saved.result.sha256, createHash('sha256').update('0123456789').digest('hex'));
  assert.equal(readFileSync(path.join(docs, 'private.txt'), 'utf8'), '0123456789');
  assert.notEqual(seen.find(({ url }) => url.endsWith('/file-entries/1'))!.headers.accept, 'application/json');

  writeFileSync(path.join(docs, 'private.txt'), 'mine');
  assert.equal((await call('drime_download', { item: 1, to: docs })).error.code, 'LOCAL_EXISTS');
  assert.equal(readFileSync(path.join(docs, 'private.txt'), 'utf8'), 'mine');
  trouble.shortDownload = true;
  assert.equal((await call('drime_download', { item: 1, to: docs, overwrite: true })).status, 'failed');
  assert.equal(readFileSync(path.join(docs, 'private.txt'), 'utf8'), 'mine');
  assert.equal((await call('drime_download', { item: 20, to: docs })).status, 'failed');
  trouble.shortDownload = false;
  assert.equal((await call('drime_download', { item: 1, to: docs, overwrite: true })).status, 'done');

  await call('drime_prefs', { action: 'set', key: 'downloadDir', value: docs });
  const zip = await call('drime_download', { item: 20 });
  assert.equal(zip.result.filesInZip, 2, JSON.stringify(zip));
  assert.deepEqual([path.basename(zip.result.savedAs), zip.result.folderFrom], ['Umowy.zip', 'preference downloadDir']);
  entries.get(1)!.name = '../../evil.txt';
  assert.equal((await call('drime_download', { item: 1 })).status, 'done');
  assert.ok(existsSync(path.join(docs, '.._.._evil.txt')));
  assert.equal((await call('drime_download', { item: 1, to: path.join(home.home, '.ssh') })).error.code, 'LOCAL_PATH_DENIED');
  assert.ok(!readdirSync(docs).some((name) => name.endsWith('.part')));
});

test('text files can be read in pieces', async (t) => {
  const { call, add } = await start(t);
  const long = add('long.txt', null, 0, 'text', 50, 'ż'.repeat(25_000));
  const first = await call('drime_download', { item: long.id, asText: true });
  assert.equal(first.result.text.length, 20_000);
  assert.match(first.next, /offset 20000/);
  assert.equal((await call('drime_download', { item: long.id, asText: true, offset: 20_000 })).result.text.length, 5000);
  add('binary', null, 0, 'text', 51, 'a\0b');
  assert.match((await call('drime_download', { item: 51, asText: true })).error.drime, /not a UTF-8 text/);
  add('huge', null, 0, 'text', 52).file_size = 2 * MB;
  assert.equal((await call('drime_download', { item: 52, asText: true })).error.code, 'BAD_INPUT');
});

test('move and rename never land on a taken name', async (t) => {
  const { call, add, entries, writes, trouble } = await start(t);
  add('Cel', null, 0, 'folder', 30);
  add('Pod', 30, 0, 'folder', 31);
  add('private.txt', 30, 0, 'text', 32);
  assert.equal((await call('drime_move', { items: [1], destination: '/Cel' })).error.code, 'CONFLICT');
  assert.equal((await call('drime_move', { items: [1], newName: 'cel' })).error.code, 'CONFLICT');
  assert.match((await call('drime_move', { items: [30], destination: 31 })).error.drime, /into itself/);
  assert.match((await call('drime_move', { items: [1, 21], destination: 30 })).error.drime, /different workspaces \(personal, Firma\)/);
  assert.equal((await call('drime_move', { items: [1, 32], newName: 'x' })).error.code, 'BAD_INPUT');
  assert.equal(writes().length, 0);

  const both = await call('drime_move', { items: ['/private.txt'], destination: '/Cel', newName: 'moje.txt' });
  assert.equal(both.status, 'done', JSON.stringify(both));
  assert.deepEqual([entries.get(1)!.parent_id, entries.get(1)!.name], [30, 'moje.txt']);
  assert.equal(writes().length, 3);
  assert.equal((await call('drime_move', { items: [1], newName: 'Moje.txt' })).status, 'done');
  trouble.staleReads = 3;
  assert.equal((await call('drime_move', { items: [1], destination: '/' })).status, 'done');

  const copied = await call('drime_copy', { items: [1], destination: '/Cel' });
  assert.equal(copied.result.entries[0].name, 'Moje.txt', JSON.stringify(copied));
});

test('move and copy into another workspace take the whole content along', async (t) => {
  const { call, run, add, entries, seen, trouble } = await start(t);
  add('Cel', null, 0, 'folder', 30);
  add('Pod', 30, 0, 'folder', 31);
  add('w środku.txt', 31, 0, 'text', 32);
  trouble.slowCopy = true;
  const copied = await call('drime_copy', { items: ['/Cel'], destination: '/Umowy', toWorkspace: 'Firma' });
  assert.equal(copied.status, 'done', JSON.stringify(copied));
  assert.equal(copied.workspace.name, 'Firma');
  assert.equal(copied.verified.checks.at(-1).check, '1 of 1 files copied');
  assert.equal(entries.get(32)!.workspace_id, 0);
  const clash = await call('drime_move', { items: ['/Cel'], destination: '/Umowy', toWorkspace: 'Firma' });
  assert.equal(clash.error.code, 'CONFLICT');
  assert.equal((await call('drime_move', { items: ['/Cel'], destination: '/', toWorkspace: 'Firma' })).status, 'done');
  assert.deepEqual([30, 31, 32].map((id) => entries.get(id)!.workspace_id), [7, 7, 7]);
  assert.equal(entries.get(30)!.parent_id, null);
  // Even when the model names the wrong workspace, the one of the destination is sent.
  assert.equal((await run('files.move', { entryIds: [1], destinationId: 20, workspaceId: 0 })).status, 'done');
  assert.match(seen.filter(({ url }) => url.includes('/move')).at(-1)!.url, /workspaceId=7/);
  assert.match((await call('drime_list', { workspace: 'nie ma' })).error.drime, /Available: personal, Firma, Archiwum/);
  const last = (await call('drime_history', { limit: 1 })).result.items[0];
  assert.deepEqual([last.target.names, last.target.workspace], [['private.txt'], 'Firma']);
});

test('a change that Drime shows late is confirmed after a moment', async (t) => {
  const { run, trouble } = await start(t);
  trouble.staleReads = 3;
  const renamed = await run('files.update', { entryId: 1, name: 'late.txt', workspaceId: 0 });
  assert.equal(renamed.verified.passed, true);
});

test('deleting: trash by default, for good only after a yes', async (t) => {
  const no = await start(t, 'decline');
  const refused = await no.call('drime_delete', { items: ['/private.txt'], permanent: true, confirm: true });
  assert.equal(refused.status, 'skipped');
  assert.equal(no.asked.length, 1);
  assert.equal(no.writes().length, 0);
  assert.equal((await no.call('drime_delete', { items: ['/private.txt'] })).status, 'done');
  assert.ok(no.entries.get(1)!.deleted_at);
  assert.equal((await no.call('drime_trash', { action: 'list' })).result.items[0].id, 1);
  assert.equal((await no.call('drime_trash', { action: 'restore', ids: [1] })).status, 'done');
  assert.equal(no.entries.get(1)!.deleted_at, null);

  const { call, entries, writes } = await start(t);
  // A yes counts only after this very list was shown.
  assert.equal((await call('drime_delete', { items: [1], permanent: true, confirm: true })).status, 'preview');
  assert.ok(entries.has(1));
  const preview = await call('drime_delete', { items: [20], permanent: true });
  assert.equal(preview.status, 'preview');
  assert.match(preview.result.wouldAffect[0], /Umowy.*1 items directly inside/);
  assert.equal(writes().length, 0);
  assert.equal((await call('drime_delete', { items: [20], permanent: true, confirm: true })).status, 'done');
  assert.equal(writes().length, 2);
  assert.ok(!entries.has(20) && !entries.has(21) && entries.has(1));
  // One bad name stops everything.
  assert.equal((await call('drime_delete', { items: [1, '/nope.txt'] })).error.code, 'NOT_FOUND');
  assert.equal(entries.get(1)!.deleted_at, null);
});

test('links: address in the answer, an existing link is left alone', async (t) => {
  const { call, links, home } = await start(t);
  const made = await call('drime_link', { item: 1, action: 'create', password: 'hunter2', allowDownload: false, expiresAt: '2099-01-31T12:00:00+01:00' });
  assert.equal(made.status, 'done', JSON.stringify(made));
  assert.equal(made.result.url, 'https://app.drime.cloud/drive/shares/linkhash');
  assert.equal(links.get(1)!.allow_download, false);
  assert.equal(made.verified.checks.length, 4);
  assert.equal(made.result.link.hasPassword, true);
  assert.ok(!JSON.stringify(made).includes('hunter2'));
  assert.equal((await call('drime_link', { item: 1, action: 'create' })).status, 'skipped');
  assert.equal((await call('drime_link', { item: 1, action: 'update', expiresAt: '2099-01-31T12:00:00' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_link', { item: 1, action: 'update', allowEdit: true })).status, 'done');
  assert.equal((await call('drime_link', { item: 1, action: 'delete' })).status, 'preview');
  assert.ok(links.has(1));
  assert.equal((await call('drime_link', { item: 1, action: 'delete', confirm: true })).status, 'done');
  assert.equal((await call('drime_link', { item: 1, action: 'get' })).error.code, 'NOT_FOUND');

  const { items } = (await call('drime_history', {})).result;
  assert.deepEqual(items.map(({ action }: { action: string }) => action), ['links.delete', 'links.update', 'links.create']);
  const files = readdirSync(home.env.DRIME_MCP_HOME, { recursive: true }).map(String).filter((name) => name.endsWith('.jsonl'));
  assert.ok(files.length > 0 && files.every((name) => !readFileSync(path.join(home.env.DRIME_MCP_HOME, name), 'utf8').includes('hunter2')));
});
