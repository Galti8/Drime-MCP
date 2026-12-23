import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromMarkdown } from '../src/pages/markdown.ts';
import { gridWidths, textWidth } from '../src/pages/widths.ts';
import { start } from './helpers/start.ts';

test('numbers and ticks get the width of their name, the films the rest', () => {
  const [table] = fromMarkdown('| Nr | Nazwa filmu | Wersja pionowa | Napisy SRT |\n|---|---|---|---|\n| 01 | Czym jest spawanie | ✅ | ❌ |\n| 02 | Rodzaje | ❌ | ✅ |');
  const [nr, name, vertical, subtitles] = table!.content.columnWidths;
  assert.deepEqual([nr, vertical, subtitles], ['02', 'Wersja pionowa', 'Napisy SRT'].map((text) => textWidth(text) + 28));
  assert.equal(nr + name + vertical + subtitles, 730);
  // Many wide columns: the main one keeps a readable width.
  const wide = fromMarkdown(`|${' Dość długa nazwa kolumny |'.repeat(6)}\n|${'---|'.repeat(6)}\n|${' x |'.repeat(5)} ${'bardzo długi tekst '.repeat(9)}|`)[0]!;
  assert.equal(wide.content.columnWidths[5], 280);
  const fields = [{ id: 'f', name: 'Film', type: 'text', is_primary: true }, { id: 'y', name: 'YouTube', type: 'checkbox' }];
  const long = '(Wstęp_1) Czym jest spawanie i do czego służy w praktyce zawodowej ucznia';
  assert.deepEqual(gridWidths(fields, ['x']), { f: 680 - gridWidths(fields).y!, y: textWidth('YouTube') + 48 });
  assert.equal(gridWidths([...fields, { id: 't', name: 'Opis', type: 'text' }, { id: 'u', name: 'Link', type: 'url' }], [long]).f, Math.min(560, textWidth(long) + 24));
  assert.ok(fromMarkdown('| A | B |\n|---|---|\n| 1 | 2 |')[0]!.content.columnWidths.every((width: number) => width < 60));
});

test('tables to tick: a new one gets widths, and those a person set stay', async (t) => {
  const { call, tables } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  const columns = [{ name: 'Film', type: 'text' }, { name: 'YT Shorts', type: 'checkbox' }, { name: 'Opis', type: 'text' }];
  assert.equal((await call('drime_table_write', { create: { title: 'Publikacja', page: 'Kurs', columns }, add: [{ Film: 'a' }] })).status, 'done');
  const table: any = [...tables.values()][0];
  const [film, shorts, text] = table.fields.map(({ id }: any) => id);
  const widths = () => table.views[0].config.column_widths;
  assert.deepEqual(widths(), gridWidths(table.fields));
  assert.deepEqual([widths()[film], widths()[text]], [680 - 200 - widths()[shorts], undefined]);
  table.views[0].config = { sorts: ['s'], column_widths: { [film]: 555 } };
  await call('drime_table_write', { table: 'Publikacja', update: [{ row: 'a', set: { 'YT Shorts': true } }] });
  assert.deepEqual([table.views[0].config.sorts, widths()[film], widths()[shorts]], [['s'], 555, gridWidths(table.fields)[shorts]]);
});

test('an unchanged page table keeps widths set by hand and gets ours when it has none', async (t) => {
  const { call, notes } = await start(t);
  const page = await call('drime_page_write', { title: 'P', markdown: '| Nr | Nazwa |\n|---|---|\n| 1 | długa nazwa |\n\nkoniec' });
  const note: any = [...notes.values()][0];
  const set = (columnWidths: unknown[]) => { const blocks = JSON.parse(note.content_json); blocks[0].content.columnWidths = columnWidths; note.content_json = JSON.stringify(blocks); };
  const edit = async (old: string, next: string) => { assert.equal((await call('drime_page_write', { page: page.result.id, edits: [{ old, new: next }] })).status, 'done'); return JSON.parse(note.content_json)[0].content.columnWidths; };
  set([300, 90]);
  assert.deepEqual(await edit('koniec', 'dalej'), [300, 90]);
  set([null, null]);
  assert.equal((await edit('dalej', 'stop')).reduce((a: number, b: number) => a + b), 730);
});

test('a new table does not take back what somebody wrote on the page while it was made', async (t) => {
  const { call, notes, tables } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  const note: any = [...notes.values()][0];
  const set = tables.set.bind(tables);
  tables.set = (id: string, table: any) => {
    note.content_json = JSON.stringify([...JSON.parse(note.content_json), { id: 'k', type: 'paragraph', content: [{ type: 'text', text: 'dopisek kolegi', styles: {} }] }]);
    return set(id, table);
  };
  assert.equal((await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] } })).status, 'done');
  assert.match(note.content_json, /dopisek kolegi[^]*inlineDatabase/);
});
