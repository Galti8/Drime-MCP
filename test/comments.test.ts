import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers/start.ts';

const user = (name: string) => ({ display_name: name, email: `${name.toLowerCase()}@example.com` });
const block = (id: string, text: string) => ({ id, type: 'paragraph', props: {}, content: [{ type: 'text', text, styles: {} }], children: [] });

test('comments list as threads, nested, with block words and never the e-mail', async (t) => {
  const { call, notes, pageComments } = await start(t);
  const { result } = await call('drime_page_write', { title: 'Komentarze', workspace: 7, markdown: 'x' });
  const noteId = result.id;
  notes.get(noteId).content_json = JSON.stringify([block('b1', 'Pierwszy blok'), block('b2', 'Drugi blok')]);
  pageComments.set(noteId, [
    { id: 'c1', note_id: noteId, block_id: 'b1', parent_comment_id: null, user_id: 1, body: 'Pierwszy komentarz', is_resolved: false, created_at: '2026-12-23T10:00:00.000000Z', updated_at: '2026-12-23T10:00:00.000000Z', user: user('Anna') },
    { id: 'c2', note_id: noteId, block_id: null, parent_comment_id: 'c1', user_id: 2, body: 'Odpowiedź', is_resolved: false, created_at: '2026-12-23T10:01:00.000000Z', updated_at: '2026-12-23T10:01:00.000000Z', user: user('Jan') },
    { id: 'c3', note_id: noteId, block_id: 'b2', parent_comment_id: 'gone', user_id: 3, body: 'Sierota', is_resolved: false, created_at: '2026-12-23T10:02:00.000000Z', updated_at: '2026-12-23T10:02:00.000000Z', user: user('Ewa') },
    { id: 'gone', note_id: noteId, block_id: null, parent_comment_id: null, user_id: 4, body: 'Rozwiązany', is_resolved: true, created_at: '2026-12-23T09:00:00.000000Z', updated_at: '2026-12-23T09:00:00.000000Z', user: user('Adam') },
  ]);

  const listed = await call('drime_comments', { page: noteId, action: 'list', workspace: 7 });
  assert.equal(listed.status, 'done', JSON.stringify(listed));
  assert.equal(listed.result.count, 2);
  const [first, orphan] = listed.result.threads;
  assert.deepEqual(first, {
    id: 'c1', author: 'Anna', date: '2026-12-23T10:00:00.000000Z', text: 'Pierwszy komentarz', block: 'Pierwszy blok',
    replies: [{ id: 'c2', author: 'Jan', date: '2026-12-23T10:01:00.000000Z', text: 'Odpowiedź' }],
  });
  assert.deepEqual(orphan, { id: 'c3', author: 'Ewa', date: '2026-12-23T10:02:00.000000Z', text: 'Sierota', block: 'Drugi blok', replyToResolved: true, replies: [] });
  assert.ok(!JSON.stringify(listed).includes('@example.com'));
  assert.ok(!JSON.stringify(listed).includes('user_id'));
});

test('comments can be added, replied to, resolved and reopened, each checked by reading back', async (t) => {
  const { call, notes, pageComments } = await start(t);
  const { result } = await call('drime_page_write', { title: 'Komentarze', workspace: 7, markdown: 'x' });
  const noteId = result.id;
  notes.get(noteId).content_json = JSON.stringify([block('b1', 'blok')]);
  pageComments.set(noteId, [{ id: 'c1', note_id: noteId, block_id: 'b1', parent_comment_id: null, user_id: 1, body: 'pierwszy', is_resolved: false, created_at: 't', updated_at: 't', user: user('Anna') }]);

  const added = await call('drime_comments', { page: noteId, action: 'add', text: '  nowy  ', workspace: 7 });
  assert.equal(added.status, 'done', JSON.stringify(added));
  assert.equal(added.verified.passed, true);
  assert.equal(pageComments.get(noteId).find((one) => one.id === added.result.id).body, 'nowy');

  const replied = await call('drime_comments', { page: noteId, action: 'reply', comment: 'c1', text: 'odpowiedź', workspace: 7 });
  assert.equal(replied.status, 'done', JSON.stringify(replied));
  assert.equal(pageComments.get(noteId).find((one) => one.id === replied.result.id).parent_comment_id, 'c1');

  await call('drime_comments', { page: noteId, action: 'reply', comment: replied.result.id, text: 'głębiej', workspace: 7 });
  const { threads } = (await call('drime_comments', { page: noteId, workspace: 7 })).result;
  assert.deepEqual(threads.find((one: any) => one.id === 'c1').replies.map((one: any) => one.text), ['odpowiedź', 'głębiej']);

  const resolved = await call('drime_comments', { page: noteId, action: 'resolve', comment: 'c1', workspace: 7 });
  assert.equal(resolved.status, 'done', JSON.stringify(resolved));
  assert.equal(pageComments.get(noteId).find((one) => one.id === 'c1').is_resolved, true);

  const reopened = await call('drime_comments', { page: noteId, action: 'reopen', comment: 'c1', workspace: 7 });
  assert.equal(reopened.status, 'done', JSON.stringify(reopened));
  assert.equal(pageComments.get(noteId).find((one) => one.id === 'c1').is_resolved, false);
});

test('mistakes are refused before any write', async (t) => {
  const { call, notes, pageComments, writes } = await start(t);
  const { result } = await call('drime_page_write', { title: 'Komentarze', workspace: 7, markdown: 'x' });
  const noteId = result.id;
  notes.get(noteId).content_json = JSON.stringify([block('b1', 'blok')]);
  pageComments.set(noteId, [{ id: 'c1', note_id: noteId, block_id: null, parent_comment_id: null, user_id: 1, body: 'pierwszy', is_resolved: false, created_at: 't', updated_at: 't', user: user('Anna') }]);

  const before = writes().length;
  for (const [args, code] of [
    [{ page: noteId, action: 'add' }, 'BAD_INPUT'],
    [{ page: noteId, action: 'list', text: 'x' }, 'BAD_INPUT'],
    [{ page: noteId, action: 'resolve', comment: 'c1', text: 'x' }, 'BAD_INPUT'],
    [{ page: noteId, action: 'resolve', comment: 'none' }, 'NOT_FOUND'],
    [{ page: noteId, action: 'reply', comment: 'none', text: 'x' }, 'NOT_FOUND'],
  ] as const) {
    const answer = await call('drime_comments', { workspace: 7, ...args });
    assert.equal(answer.error.code, code, JSON.stringify(answer));
    assert.match(answer.error.drime, /Nothing was changed/);
    assert.equal(writes().length, before, JSON.stringify(answer));
  }
});

test('a made-up comment id cannot lead a write to another address', async (t) => {
  const { call, client, writes } = await start(t);
  await call('drime_page_write', { title: 'Komentarze', markdown: 'x' });
  const before = writes().length;
  const answer: any = await client.callTool({ name: 'drime_comments', arguments: { page: 'Komentarze', action: 'reopen', comment: '../../../../file-entries/delete?x=' } });
  assert.equal(answer.isError, true);
  assert.equal(writes().length, before);
});

test('a comment that cannot be read back is uncertain, not done', async (t) => {
  const { call, notes, pageComments, writes, trouble } = await start(t);
  const { result } = await call('drime_page_write', { title: 'Komentarze', workspace: 7, markdown: 'x' });
  const noteId = result.id;
  notes.get(noteId).content_json = JSON.stringify([block('b1', 'blok')]);

  trouble.commentsUnread = true;
  const before = writes().length;
  const added = await call('drime_comments', { page: noteId, action: 'add', text: 'nie odczyta', workspace: 7 });
  assert.equal(added.status, 'uncertain', JSON.stringify(added));
  assert.equal(writes().length, before + 1);
  trouble.commentsUnread = false;
  assert.ok(pageComments.get(noteId).some((one) => one.body === 'nie odczyta'));
});
