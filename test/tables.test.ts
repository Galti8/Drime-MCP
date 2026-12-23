import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setTimeout as wait } from 'node:timers/promises';
import type { TestContext } from 'node:test';
import { start } from './helpers/start.ts';

async function table(t: TestContext, columns: Array<{ name: string; type: string }> = [], add: object[] = [{ Film: 'A' }]) {
  const drime = await start(t);
  await drime.call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  await drime.call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }, ...columns] }, add });
  const stored: any = [...drime.tables.values()][0];
  const history = async () => (await drime.call('drime_history', {})).result.items.filter((item: any) => item.action === 'table.write').map((item: any) => [item.status, item.target.name]);
  return { ...drime, stored, history };
}

test('old values that do not fit in the answer are counted in a warning', async (t) => {
  const films = Array.from({ length: 100 }, (_, i) => `F${i}`);
  const { call } = await table(t, [{ name: 'Opis', type: 'text' }], films.map((Film) => ({ Film, Opis: 'x'.repeat(400) })));
  const answer = await call('drime_table_write', { table: 'T', update: films.map((row) => ({ row, set: { Opis: 'new' } })) });
  assert.ok(answer.result.before.length < 100);
  assert.match(answer.warnings.join(), new RegExp(`only ${answer.result.before.length} of 100 rows`));
});

test('a cancelled write is in the history with the rows that were done', async (t) => {
  const { client, tables, trouble, seen, history } = await table(t);
  trouble.hangRows = 2;
  const stop = new AbortController();
  const sent = () => seen.filter((request) => request.method === 'POST' && request.url.endsWith('/rows')).length;
  const before = sent();
  const running = client.callTool({ name: 'drime_table_write', arguments: { table: 'T', add: [{ Film: 'B' }, { Film: 'C' }] } }, { signal: stop.signal }).catch(() => undefined);
  while (sent() < before + 2) await wait(10);
  stop.abort();
  await running;
  await wait(300);
  assert.equal([...tables.values()][0].rows.length, 2);
  assert.deepEqual(await history(), [['cancelled', 'T (1 of 2 rows)']]);
});

test('a table that cannot be read again after new columns is in the history', async (t) => {
  const { call, tables, stored, history } = await table(t);
  const get = tables.get.bind(tables);
  tables.get = (id: string) => (stored.fields.length > 1 ? undefined : get(id));
  const answer = await call('drime_table_write', { table: 'T', columns: { add: [{ name: 'C1', type: 'text' }] }, add: [{ Film: 'B' }] });
  assert.equal(answer.status, 'uncertain');
  assert.deepEqual(await history(), [['UNCERTAIN', 'T (0 of 1 rows)']]);
});

test('a filter set while the rows are written stays when the widths are set', async (t) => {
  const { call, stored } = await table(t, [{ name: 'YT', type: 'checkbox' }]);
  stored.views[0].config = {};
  const push = stored.rows.push.bind(stored.rows);
  stored.rows.push = (row: any) => {
    stored.views[0] = { ...stored.views[0], config: { filters: ['by a person'] } };
    return push(row);
  };
  await call('drime_table_write', { table: 'T', add: [{ Film: 'B' }] });
  assert.deepEqual(stored.views[0].config.filters, ['by a person']);
  assert.ok(stored.views[0].config.column_widths);
});

test('a table that left its original page is not called gone', async (t) => {
  const { call, notes } = await table(t);
  [...notes.values()][0].content_json = '[]';
  const { error } = await call('drime_table_read', { table: 'T' });
  assert.match(error.drime, /not on its original page any more; it may be on another one.*name of that page, or give the id/);
  assert.doesNotMatch(error.drime, /only its data/);
});

test('when a column fails the answer says how many rows were not sent', async (t) => {
  const { call, trouble, history } = await table(t);
  trouble.fieldsUntil = 2;
  const answer = await call('drime_table_write', { table: 'T', columns: { add: [{ name: 'C1', type: 'text' }, { name: 'C2', type: 'text' }] }, update: [{ row: 'A', set: { C1: 'x' } }], add: [{ Film: 'B' }] });
  assert.equal(answer.status, 'partial');
  assert.match(answer.warnings[0], /1 of 2 columns and 0 of 2 rows.*No row was sent/);
  assert.match(answer.next, /No row was sent/);
  assert.doesNotMatch(answer.next, /rows may be changed/);
  assert.match(answer.verified.checks[1].check, /^0 of 2 rows/);
  assert.deepEqual(await history(), [['partial', 'T (0 of 2 rows)']]);
});

test('a day that does not exist is refused before anything is written', async (t) => {
  const { call, writes } = await table(t, [{ name: 'Data', type: 'date' }]);
  const quiet = writes().length;
  for (const Data of ['2026-02-31', '2027-02-29', '2026-04-31']) {
    assert.match((await call('drime_table_write', { table: 'T', add: [{ Film: 'B', Data }] })).error.drime, /a date like/);
  }
  assert.equal(writes().length, quiet);
  assert.equal((await call('drime_table_write', { table: 'T', add: [{ Film: 'B', Data: '2028-02-29' }] })).status, 'done');
});

const read = async (call: any) => (await call('drime_table_read', { table: 'T' })).result.rows.map(({ id, ...row }: any) => row);
const undo = { table: 'T', undo: true };

test('undo puts cells back, removes added rows and renames columns back, but keeps added columns', async (t) => {
  const { call, stored, history } = await table(t, [{ name: 'YT', type: 'checkbox' }], [{ Film: 'A' }, { Film: 'B' }]);
  const changed = await call('drime_table_write', { table: 'T', columns: { rename: [{ from: 'YT', to: 'YouTube' }], add: [{ name: 'Opis', type: 'text' }] }, update: [{ row: 'A', set: { YouTube: true, Opis: 'x' } }], add: [{ Film: 'C', Opis: 'y' }] });
  assert.match(changed.next, /undo: true/);
  // A cell the write did not touch may change.
  stored.rows[1].values[stored.fields[0].id] = 'B2';
  const answer = await call('drime_table_write', undo);
  assert.equal(answer.status, 'done', JSON.stringify(answer));
  assert.match(answer.warnings.join(), /"Opis".*tables\.deleteColumn/);
  assert.deepEqual(await read(call), [{ Film: 'A', YT: false, Opis: null }, { Film: 'B2', YT: false, Opis: null }]);
  assert.equal((await call('drime_history', {})).result.items[0].action, 'table.undo');
  assert.equal((await call('drime_table_write', undo)).error.code, 'NOT_FOUND');
});

test('undo changes nothing when a person changed something since', async (t) => {
  const { call, stored } = await table(t, [{ name: 'Opis', type: 'text' }], [{ Film: 'A', Opis: 'old' }, { Film: 'B', Opis: 'old' }]);
  await call('drime_table_write', { table: 'T', columns: { rename: [{ from: 'Opis', to: 'Tekst' }] }, update: [{ row: 'A', set: { Tekst: 'new' } }, { row: 'B', set: { Tekst: 'new' } }], add: [{ Film: 'C' }] });
  const [, text] = stored.fields.map(({ id }: any) => id);
  stored.rows[1].values[text] = 'by a person';
  stored.rows[2].values[text] = 'ticked by a person';
  stored.fields[1].name = 'Inna';
  const before = JSON.stringify(stored);
  const { error } = await call('drime_table_write', undo);
  assert.equal(error.code, 'CONFLICT');
  assert.match(error.drime, /row "B", column "Inna".*added row "C".*column "Tekst" is now "Inna"/);
  assert.equal(JSON.stringify(stored), before);
});

test('an interrupted write can be undone, also after an undo that stopped half-way', async (t) => {
  const { call, client, trouble, seen, tables } = await table(t, [{ name: 'Opis', type: 'text' }], [{ Film: 'A', Opis: 'old' }]);
  trouble.hangRows = 2;
  const stop = new AbortController();
  const sent = () => seen.filter((request) => request.method === 'POST' && request.url.endsWith('/rows')).length;
  const before = sent();
  const running = client.callTool({ name: 'drime_table_write', arguments: { table: 'T', update: [{ row: 'A', set: { Opis: 'new' } }], add: [{ Film: 'B' }, { Film: 'C' }] } }, { signal: stop.signal }).catch(() => undefined);
  while (sent() < before + 2) await wait(10);
  stop.abort();
  await running;
  await wait(300);
  delete trouble.hangRows;
  const stored: any = [...tables.values()][0];
  const splice = stored.rows.splice.bind(stored.rows);
  stored.rows.splice = () => [];
  assert.equal((await call('drime_table_write', undo)).status, 'partial');
  stored.rows.splice = splice;
  assert.equal((await call('drime_table_write', undo)).status, 'done');
  assert.deepEqual(await read(call), [{ Film: 'A', Opis: 'old' }]);
});

test('a write that changed nothing keeps the earlier state, and a new table cannot be undone', async (t) => {
  const { call, trouble } = await table(t, [{ name: 'Opis', type: 'text' }]);
  const created = await call('drime_table_write', undo);
  assert.match(created.error.drime, /just created.*tables\.delete/);
  await call('drime_table_write', { table: 'T', update: [{ row: 'A', set: { Opis: 'new' } }] });
  await call('drime_table_write', { table: 'T', update: [{ row: 'A', set: { Opis: 'new' } }] });
  trouble.rowsUntil = 1;
  assert.equal((await call('drime_table_write', { table: 'T', add: [{ Film: 'B' }] })).status, 'failed');
  assert.equal((await call('drime_table_write', { ...undo, add: [{ Film: 'B' }] })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_table_write', undo)).status, 'done');
  assert.deepEqual(await read(call), [{ Film: 'A', Opis: null }]);
});

test('onlyMissing adds only rows whose names are not there yet', async (t) => {
  const { call, writes } = await table(t, [{ name: 'Opis', type: 'text' }], [{ Film: 'Żagiel', Opis: 'old' }]);
  const answer = await call('drime_table_write', { table: 'T', onlyMissing: true, add: [{ Film: 'zagiel', Opis: 'new' }, { film: 'Ster' }, { Film: ' STER ' }] });
  assert.deepEqual([answer.status, answer.result.alreadyThere, answer.result.added], ['done', ['zagiel'], 1]);
  assert.deepEqual(await read(call), [{ Film: 'Żagiel', Opis: 'old' }, { Film: 'Ster', Opis: null }]);
  const quiet = writes().length;
  const again = await call('drime_table_write', { table: 'T', onlyMissing: true, add: [{ Film: 'Ster' }] });
  assert.deepEqual([again.status, again.result.alreadyThere, again.workflows], ['skipped', ['Ster'], undefined]);
  for (const input of [
    { table: 'T', onlyMissing: true, add: [{ Film: 'Maszt' }, { Opis: 'x' }] },
    { create: { title: 'U', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] }, onlyMissing: true, add: [{ Film: 'A' }] },
  ]) assert.equal((await call('drime_table_write', input)).error.code, 'BAD_INPUT');
  assert.equal(writes().length, quiet);
});

test('a change that Drime made but answered with an error is found, and undo takes back that one', async (t) => {
  const { call, trouble, stored } = await table(t, [{ name: 'Opis', type: 'text' }, { name: 'YT', type: 'checkbox' }], [{ Film: 'A', Opis: 'v0' }]);
  await call('drime_table_write', { table: 'T', update: [{ row: 'A', set: { Opis: 'v1' } }] });
  // Every attempt works and is answered with an error.
  const always = () => { trouble.next = 'after'; trouble.personAfterError = () => { trouble.next = 'after'; }; };
  const calm = () => { delete trouble.next; delete trouble.personAfterError; };
  always();
  const ticked = await call('drime_table_write', { table: 'T', update: [{ row: 'A', set: { YT: true } }] });
  calm();
  assert.equal(ticked.status, 'done', JSON.stringify(ticked));
  assert.equal((await call('drime_table_write', undo)).status, 'done');
  assert.deepEqual(await read(call), [{ Film: 'A', Opis: 'v1', YT: false }]);

  trouble.next = 'after';
  assert.equal((await call('drime_table_write', { table: 'T', add: [{ Film: 'B' }] })).status, 'done');
  const undone = await call('drime_table_write', undo);
  assert.deepEqual([undone.status, undone.result.removed, stored.rows.length], ['done', 1, 1]);

  // Never made: the state before stays.
  await call('drime_table_write', { table: 'T', update: [{ row: 'A', set: { Opis: 'v2' } }] });
  trouble.next = 'before';
  const lost = await call('drime_table_write', { table: 'T', add: [{ Film: 'B' }] });
  assert.equal(lost.status, 'failed');
  assert.doesNotMatch(lost.next, /undo/);
  assert.equal((await call('drime_table_write', undo)).status, 'done');
  assert.deepEqual(await read(call), [{ Film: 'A', Opis: 'v1', YT: false }]);

  trouble.next = 'after';
  const column = await call('drime_table_write', { table: 'T', columns: { add: [{ name: 'Link', type: 'text' }] }, add: [{ Film: 'C', Link: 'x' }] });
  assert.equal(column.status, 'done', JSON.stringify(column));
  assert.match((await call('drime_table_write', undo)).warnings.join(), /"Link"/);
  assert.equal(stored.rows.length, 1);
});
