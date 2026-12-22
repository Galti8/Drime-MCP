// drime_upload over stdio against a fake Drime.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, readdirSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { start } from './helpers/start.ts';

const MB = 1024 * 1024;
const field = (body: string, name: string) => body.match(new RegExp(`name="${name}"\\r\\n\\r\\n([^\\r]*)`))?.[1];
const until = async (ready: () => boolean) => {
  for (let i = 0; !ready(); i++) {
    assert.ok(i < 200, 'waited too long');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
};

test('small uploads: fields, name conflicts, preferences', async (t) => {
  const { call, entries, writes, seen, home } = await start(t);
  const local = path.join(home.home, 'docs', 'raport.txt');
  writeFileSync(local, 'hello');
  const sent = await call('drime_upload', { localPath: local, destination: '/Umowy', workspace: 'Firma', verify: 'full' });
  assert.equal(sent.status, 'done', JSON.stringify(sent));
  assert.equal(sent.verified.checks.length, 4);
  const { body } = seen.find(({ url }) => url.endsWith('/uploads'))!;
  assert.deepEqual([field(body, 'parentId'), field(body, 'relativePath'), field(body, 'workspaceId')], ['20', 'raport.txt', '7']);
  assert.equal(entries.get(sent.result.file.id)!.content, 'hello');

  const count = writes().length;
  // Case differs on purpose.
  const clash = await call('drime_upload', { text: 'new', name: 'PRIVATE.txt' });
  assert.equal(clash.error.code, 'CONFLICT');
  assert.equal(clash.error.fields.existing.id, 1);
  assert.equal((await call('drime_upload', { text: 'new', name: 'private.txt', onConflict: 'skip' })).status, 'skipped');
  assert.equal((await call('drime_upload', { text: 'x' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_upload', { text: 'x', name: 'a/b.txt' })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_upload', { text: 'x', name: 'x.txt', workspace: 999 })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_upload', { localPath: path.join(home.home, '.ssh', 'id_rsa') })).error.code, 'LOCAL_PATH_DENIED');
  assert.equal(writes().length, count);
  assert.ok(entries.has(1));

  await call('drime_prefs', { action: 'set', key: 'onConflict', value: 'rename' });
  const renamed = await call('drime_upload', { base64: Buffer.from('zażółć').toString('base64'), name: 'private.txt' });
  assert.equal(renamed.result.file.name, 'private (1).txt');
  assert.match(renamed.warnings[0], /was taken/);
  await call('drime_mkdir', { path: '/Inbox' });
  await call('drime_prefs', { action: 'set', key: 'uploadFolder', value: '/Inbox' });
  const inbox = await call('drime_upload', { text: '', name: 'empty.txt' });
  assert.equal(inbox.result.destination, 'Inbox (prefs.uploadFolder)');
  assert.equal(inbox.status, 'done', JSON.stringify(inbox));
});

test('an upload that worked although Drime answered 520 is recognised', async (t) => {
  const { call, trouble } = await start(t);
  trouble.next = 'after';
  const sent = await call('drime_upload', { text: 'abc', name: 'a.txt' });
  assert.equal(sent.status, 'done', JSON.stringify(sent));
  assert.match(sent.warnings[0], /there anyway/);
  trouble.next = 'before';
  assert.equal((await call('drime_upload', { text: 'abc', name: 'b.txt' })).status, 'uncertain');
});

test('big uploads go in parts, straight to the storage without the token', async (t) => {
  const { call, client, entries, seen, trouble, home } = await start(t);
  const local = path.join(home.home, 'docs', 'big');
  const content = ['a', 'b', 'c'].map((letter) => letter.repeat(letter === 'c' ? 2 * MB : 5 * MB)).join('');
  writeFileSync(local, content);

  const progress: number[] = [];
  const result = await client.callTool({ name: 'drime_upload', arguments: { localPath: local } }, { onprogress: (p) => progress.push(p.progress) });
  const sent = JSON.parse((result.content as any)[0].text);
  assert.equal(sent.status, 'done', JSON.stringify(sent));
  assert.equal(entries.get(sent.result.file.id)!.content, content);
  assert.equal(progress.at(-1), 12 * MB);
  const puts = seen.filter(({ url }) => url.startsWith('/storage/'));
  assert.equal(puts.length, 3);
  assert.ok(puts.every(({ headers }) => headers.authorization === undefined));
  const complete = JSON.parse(seen.find(({ url }) => url.endsWith('/complete'))!.body);
  assert.deepEqual(complete.parts, [1, 2, 3].map((number) => ({ PartNumber: number, ETag: `"etag-${number}"` })));
  const entry = JSON.parse(seen.find(({ url }) => url.endsWith('/s3/entries'))!.body);
  assert.deepEqual([entry.filename, entry.clientName, entry.clientExtension, entry.parentId, entry.workspaceId], ['the-uuid', 'big', 'bin', null, 0]);

  // Cancelled in the middle: Drime is told to drop the parts, and the journal knows.
  trouble.hangPart = 2;
  const controller = new AbortController();
  const cancelled = client.callTool({ name: 'drime_upload', arguments: { localPath: local, name: 'cancelled.bin' } }, { signal: controller.signal });
  cancelled.catch(() => {});
  await until(() => seen.filter(({ url }) => url === '/storage/2').length === 2);
  controller.abort('user');
  await assert.rejects(cancelled);
  await until(() => seen.some(({ url }) => url.endsWith('/abort')));
  await until(() => readdirSync(path.join(home.env.DRIME_MCP_HOME), { recursive: true }).some((name) => String(name).endsWith('.jsonl')));
  let last: any;
  for (let i = 0; i < 40 && last?.status !== 'cancelled'; i++) last = (await call('drime_history', { limit: 1 })).result.items[0];
  assert.equal(last.status, 'cancelled');
  assert.ok(![...entries.values()].some(({ name }) => name === 'cancelled.bin'));
});

test('a part the storage keeps refusing: the upload is dropped', async (t) => {
  const { call, seen, trouble, entries, home } = await start(t);
  const local = path.join(home.home, 'docs', 'big.bin');
  writeFileSync(local, 'x'.repeat(6 * MB));
  trouble.part = 2;
  const failed = await call('drime_upload', { localPath: local });
  assert.equal(failed.status, 'failed', JSON.stringify(failed));
  assert.equal(seen.filter(({ url }) => url === '/storage/2').length, 4);
  assert.ok(seen.some(({ url }) => url.endsWith('/abort')));
  assert.ok(!seen.some(({ url }) => url.endsWith('/s3/entries')));
  assert.equal(entries.size, 3);
});

test('a folder goes with its subfolders, links are left out, and it never mixes with an existing one', async (t) => {
  const { call, entries, trouble, home } = await start(t);
  const top = path.join(home.home, 'docs', 'Zdjęcia');
  mkdirSync(path.join(top, 'a', 'b'), { recursive: true });
  mkdirSync(path.join(top, 'pusty'));
  for (let i = 0; i < 9; i++) writeFileSync(path.join(top, 'a', `${i}.txt`), `x${i}`);
  writeFileSync(path.join(top, 'a', 'b', 'ż.txt'), '');
  const sent = await call('drime_upload', { localPath: top, destination: 20, verify: 'full' });
  assert.equal(sent.status, 'done', JSON.stringify(sent));
  assert.deepEqual([sent.result.files, sent.result.folders, sent.result.workspace], [10, 4, 'Firma']);
  const deep = [...entries.values()].find(({ name }) => name === 'ż.txt')!;
  assert.deepEqual(deep.path.split('/').map((id) => entries.get(Number(id))!.name), ['Umowy', 'Zdjęcia', 'a', 'b', 'ż.txt']);

  const size = entries.size;
  assert.equal((await call('drime_upload', { localPath: top, destination: 20 })).error.code, 'CONFLICT');
  assert.equal(entries.size, size);
  symlinkSync(path.join(home.home, '.ssh'), path.join(top, 'link'), 'junction');
  const again = await call('drime_upload', { localPath: top, destination: 20, onConflict: 'rename' });
  assert.equal(again.result.folder, 'Zdjęcia (1)');
  assert.equal(again.status, 'partial');
  assert.match(again.warnings.at(-1), /Not sent: link/);

  writeFileSync(path.join(top, 'big.bin'), 'x'.repeat(6 * MB));
  trouble.part = 2;
  const broken = await call('drime_upload', { localPath: top, name: 'Trzeci' });
  assert.equal(broken.status, 'partial');
  assert.match(broken.result.failed[0], /^big\.bin: /);
  assert.match(broken.verified.checks[0].check, /^10 of 11 files/);
});
