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
