import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guessLanguage, keyOf, parseCues, problemsOf, sameCues, sameName, splitLanguage } from '../src/recipes/subtitles.ts';
import { start } from './helpers/start.ts';

const srt = (...texts: string[]) => texts.map((text, index) => `${index + 1}\r\n00:00:0${index},000 --> 00:00:0${index},900\r\n${text}\r\n`).join('\r\n');
const PL = srt('Dzień dobry, źródło światła', 'Żółta łódź płynie');
const EN = srt('Hello, this is the light', 'and you are on the boat');

test('film and subtitle names are matched whatever the numbers, accents and brackets, but never across two films', () => {
  const fits = (film: string, file: string) => sameName(keyOf(film), keyOf(splitLanguage(file).rest));
  assert.ok(fits('(01 (Wstęp_1) Czym jest żagiel', 'PL (Wstęp_1)  Czym jest żagiel'));
  assert.ok(fits('(09(Węzły_1)  Pierwszy węzeł', 'EN (Węzły_1) Pierwszy  WEZEL'));
  assert.ok(fits('Lekcja 1', 'Lekcja 1.pl') && fits('Lekcja 1', 'Lekcja 1_EN') && fits('Lekcja 1', 'Lekcja 1 (polski)'));
  assert.ok(!fits('Lekcja 1', 'Lekcja 2.pl'));
  assert.ok(!fits('01 Wstęp', '02 Wstęp.pl'));
  assert.ok(!fits('TikTok_(Węzły_1) Pierwszy węzeł', 'PL (Węzły_1) Pierwszy węzeł'));
  assert.deepEqual(splitLanguage('Kotwica do jachtu'), { rest: 'kotwica do jachtu' });
  assert.equal(splitLanguage('Film.de').language, 'de');
  assert.equal(splitLanguage('Jak to do it').language, undefined);
});

test('mistakes in subtitles are found', () => {
  const { cues, broken } = parseCues('\uFEFF1\n00:00:01,000 --> 00:00:03,000\n<i>raz</i>\n\n2\n00:00:02,000 --> 00:00:04,000\ndwa\n\n3\n00:00:09,000 --> 00:00:08,000\n\n4\n00:0x --> 1\nx');
  assert.deepEqual(cues.map(({ text }) => text), ['raz', 'dwa', '']);
  const found = problemsOf(cues, broken, 'pl', 3).join('\n');
  for (const part of [/1 entries with a damaged time/, /end before they start: 1/, /before the one before them ends: 1 \(first at 0:02\)/, /without text: 1/, /film ends at 0:03/]) assert.match(found, part);
  assert.match(problemsOf(parseCues(EN).cues, 0, 'pl', undefined).join(), /looks like "en"/);
  assert.deepEqual(problemsOf(parseCues(PL).cues, 0, 'pl', 10), []);
  assert.deepEqual(problemsOf([], 0, 'pl', 10), ['no readable subtitles in the file']);
  assert.equal(guessLanguage('123'), undefined);
  assert.ok(sameCues(parseCues(PL).cues, parseCues(`WEBVTT\n\n${PL.replaceAll(',', '.')}`).cues.map((cue, index) => ({ ...cue, text: parseCues(PL).cues[index]!.text }))));
});

async function course(t: Parameters<typeof start>[0]) {
  const fake = await start(t);
  const { add } = fake;
  add('Kurs', null, 0, 'folder', 30);
  add('Napisy', 30, 0, 'folder', 31);
  add('Pionowe', 30, 0, 'folder', 32);
  Object.assign(add('(01 (Wstęp_1) Czym jest żagiel.mp4', 30, 0, 'video', 40), { video_metadata: { duration: 62.4 }, captured_at: '2026-11-06T12:00:00.000000Z', created_at: '2026-11-07T12:00:00.000000Z' });
  add('(02(Wstęp_2) Gdzie jest ster.mp4', 30, 0, 'video', 41);
  Object.assign(add('TikTok_(Wstęp_1) Czym jest żagiel.mp4', 32, 0, 'video', 42), { video_metadata: { duration: 40, width: 1080, height: 1920 } });
  add('PL (Wstęp_1)  Czym jest żagiel.srt', 31, 0, 'text', 50, PL);
  add('EN (Wstęp_1)  Czym jest żagiel.srt', 31, 0, 'text', 51, EN);
  add('PL (Wstęp_2)  Gdzie jest ster.srt', 31, 0, 'text', 52, EN);
  add('PL (Wstęp_3)  Nie ma filmu.srt', 31, 0, 'text', 53, PL);
  return fake;
}

test('the films of a folder are shown with dates, length, subtitles and what is wrong', async (t) => {
  const { call, writes } = await course(t);
  const { result, status } = await call('drime_films', { folder: '/Kurs', text: 'pl' });
  assert.equal(status, 'done');
  assert.deepEqual([result.filmsInFolder, result.subtitleFiles, result.subtitlesWithoutFilm], [3, 4, ['Napisy/PL (Wstęp_3)  Nie ma filmu.srt']]);
  const [first, second, vertical] = result.films;
  assert.match(first.made, /^2026-11-06 \d\d:00$/);
  assert.equal(first.duration, '1:02');
  assert.deepEqual(first.files.map(({ language, state }: any) => [language, state]).sort(), [['en', 'not linked'], ['pl', 'not linked']]);
  assert.equal(first.text, 'Dzień dobry, źródło światła Żółta łódź płynie');
  assert.match(second.files[0].problems.join(), /looks like "en"/);
  assert.deepEqual([vertical.film, vertical.files], ['Pionowe/TikTok_(Wstęp_1) Czym jest żagiel.mp4', []]);
  assert.deepEqual([first.vertical, vertical.vertical], [undefined, true]);
  assert.deepEqual([first.notMeasured, second.notMeasured, vertical.notMeasured], [['vertical'], ['duration', 'vertical'], undefined]);
  assert.equal(writes().length, 0);
});

test('films Drime has not measured yet are named as such, and vertical ones are told by folder and name', async (t) => {
  const { call, add } = await start(t);
  add('Kurs', null, 0, 'folder', 30);
  add('Pionowe', 30, 0, 'folder', 31);
  for (const [index, [film, folder]] of ([['1 Spawanie w pozycji pionowej.mp4', 30], ['TikTok_1 Pozycja.mp4', 30], ['2 Łuk.mp4', 31]] as const).entries()) add(film, folder, 0, 'video', 40 + index);
  Object.assign(add('Shorts, ale poziomy.mp4', 30, 0, 'video', 43), { video_metadata: { duration: 5, width: 1920, height: 1080 } });
  add('PL TikTok_1 Pozycja.srt', 30, 0, 'text', 50, PL);
  const { result, warnings, next } = await call('drime_films', { folder: '/Kurs' });
  assert.deepEqual(Object.fromEntries(result.films.map(({ id, vertical, notMeasured }: any) => [id, [vertical, notMeasured?.length]])), { 40: [undefined, 2], 41: [true, 2], 42: [true, 2], 43: [undefined, undefined] });
  assert.match(warnings.join(), /not measured 3 of these films/);
  assert.match(next, /which lengths are missing/);
  const linked = await call('drime_subtitles', { folder: '/Kurs', defaultLanguage: 'pl' });
  assert.deepEqual([linked.status, linked.result.lengthNotChecked.length], ['done', 1]);
  assert.match(linked.warnings.join(), /nothing checked whether these are longer/);
});

test('numbers that the Drime app keeps as text are read as numbers', async (t) => {
  const { call, tables } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }, { name: 'Ile', type: 'number' }] }, add: [{ Film: '7', Ile: 1 }, { Film: 'B', Ile: 24 }] });
  const [table]: any[] = [...tables.values()];
  const field = table.fields.find(({ name }: any) => name === 'Ile').id;
  table.rows[0].values[field] = '58';
  assert.deepEqual((await call('drime_table_read', { table: 'T' })).result.rows.map(({ Film, Ile }: any) => [Film, Ile]), [['7', 58], ['B', 24]]);
});

test('columns are added and renamed without losing ticks, and deleted only after a yes', async (t) => {
  const { call, run, tables, writes, trouble } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }, { name: 'YT', type: 'checkbox' }, { name: 'Gdzie', type: 'multi_select', options: ['Insta', 'TikTok'] }] }, add: [{ Film: 'A', YT: true, Gdzie: ['Insta'] }, { Film: 'B' }] });
  const quiet = writes().length;
  for (const [input, message] of [
    [{ columns: { add: [{ name: 'yt', type: 'checkbox' }] } }, /two columns "yt"/], [{ columns: { rename: [{ from: 'Brak', to: 'X' }] } }, /no column "Brak"/],
    [{ columns: { add: [{ name: 'Insta', type: 'checkbox' }] }, update: [{ row: 'A', set: { Insta: 'tak' } }] }, /true or false/], [{ columns: { add: [{ name: 'Insta', type: 'checkbox' }] }, update: [{ row: 'C', set: { Insta: true } }] }, /no row "C"/],
  ] as const) assert.match((await call('drime_table_write', { table: 'T', ...input })).error.drime, message);
  assert.equal(writes().length, quiet);

  const changed = await call('drime_table_write', { table: 'T', columns: { rename: [{ from: 'YT', to: 'YouTube' }], add: [{ name: 'Insta', type: 'checkbox' }, { name: 'TikTok', type: 'checkbox' }] }, update: [{ row: 'A', set: { Insta: true } }] });
  assert.deepEqual([changed.status, changed.result.columns], ['done', ['Insta', 'TikTok', 'YouTube']], JSON.stringify(changed));
  const read = (await call('drime_table_read', { table: 'T' })).result;
  assert.deepEqual(read.rows.map(({ id, ...row }: any) => row), [{ Film: 'A', YouTube: true, Gdzie: ['Insta'], Insta: true, TikTok: false }, { Film: 'B', YouTube: false, Gdzie: null, Insta: false, TikTok: false }]);

  const column = (name: string) => ({ tableId: read.id, columnId: read.columns.find((one: any) => one.name === name).id });
  assert.deepEqual((await run('tables.deleteColumn', column('Gdzie'))).result.wouldAffect, ['the column "Gdzie" of the table "T", filled or ticked in 1 rows']);
  assert.equal((await run('tables.deleteColumn', column('Gdzie'), true)).status, 'done');
  assert.equal((await run('tables.deleteColumn', column('Film'))).error.code, 'BAD_INPUT');
  const [table]: any[] = [...tables.values()];
  assert.deepEqual(table.fields.map(({ name }: any) => name), ['Film', 'YouTube', 'Insta', 'TikTok']);

  trouble.fieldsUntil = 5;
  const part = await call('drime_table_write', { table: 'T', columns: { add: [{ name: 'C1', type: 'text' }, { name: 'C2', type: 'text' }] }, update: [{ row: 'B', set: { C1: 'x' } }] });
  assert.deepEqual([part.status, part.isError, part.result.columns], ['partial', true, ['C1']]);
  assert.match(part.warnings[0], /after 1 of 2 columns/);
});

test('a table that was taken off its page is not taken for the one people see', async (t) => {
  const { call, notes } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  const create = { title: 'Publikacja', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] };
  await call('drime_table_write', { create, add: [{ Film: 'stara' }] });
  const [note]: any[] = [...notes.values()];
  note.content_json = '[]';
  assert.match((await call('drime_table_read', { table: 'Publikacja' })).error.drime, /not on its original page any more/);
  await call('drime_table_write', { create, add: [{ Film: 'nowa' }] });
  assert.deepEqual((await call('drime_table_read', { table: 'Publikacja' })).result.rows.map(({ Film }: any) => Film), ['nowa']);
});

test('clear subtitles are linked once, doubtful ones wait for the user', async (t) => {
  const { call, tracks, entries } = await course(t);
  const linked = await call('drime_subtitles', { folder: '/Kurs', defaultLanguage: 'pl' });
  assert.deepEqual([linked.status, linked.result.linked.length, linked.result.leftOut.length, linked.result.subtitlesWithoutFilm.length], ['done', 2, 1, 1]);
  assert.deepEqual(tracks.get(40)!.map(({ language, is_default }) => [language, is_default]).sort(), [['en', false], ['pl', true]]);
  assert.equal(tracks.has(41), false);

  const again = await call('drime_subtitles', { folder: '/Kurs' });
  assert.deepEqual([again.status, again.result.linked, again.result.alreadyLinked.length], ['skipped', [], 2]);
  entries.get(50)!.content = srt('Nowy tekst');
  assert.match((await call('drime_subtitles', { folder: '/Kurs', languages: ['pl'] })).result.leftOut.join(), /other "pl" subtitles are linked already/);
  assert.equal(tracks.get(40)!.length, 2);

  const pair = await call('drime_subtitles', { pairs: [{ film: 42, subtitles: '/Kurs/Napisy/EN (Wstęp_1)  Czym jest żagiel.srt', language: 'en' }] });
  assert.equal(pair.status, 'done');
  assert.equal(tracks.get(42)!.length, 1);
  assert.equal((await call('drime_subtitles', { pairs: [{ film: 50, subtitles: 51, language: 'en' }] })).error.code, 'BAD_INPUT');
  assert.equal((await call('drime_subtitles', {})).error.code, 'BAD_INPUT');
});

test('two links at the same time make one track, and a lost track is not called done', async (t) => {
  const { call, tracks, trouble } = await course(t);
  await Promise.all([1, 2].map(() => call('drime_subtitles', { folder: '/Kurs' })));
  assert.equal(tracks.get(40)!.length, 2);
  tracks.clear();
  trouble.trackLost = true;
  const lost = await call('drime_subtitles', { folder: '/Kurs' });
  assert.deepEqual([lost.status, lost.isError, lost.result.failed.length], ['failed', true, 2]);
});

test('linked subtitles are changed, and removed only after a yes', async (t) => {
  const { call, run, tracks } = await course(t);
  await call('drime_subtitles', { folder: '/Kurs' });
  const { trackId } = (await call('drime_films', { folder: '/Kurs' })).result.films[0].linkedSubtitles.find(({ language }: any) => language === 'en');
  assert.equal((await run('subtitles.update', { entryId: 40, trackId, language: 'en', label: 'English', is_default: true })).status, 'done');
  const asked = await run('subtitles.delete', { entryId: 40, trackId });
  assert.deepEqual([asked.status, asked.result.wouldAffect], ['preview', ['the "en" subtitles of "(01 (Wstęp_1) Czym jest żagiel.mp4"']]);
  assert.equal(tracks.get(40)!.length, 2);
  assert.equal((await run('subtitles.delete', { entryId: 40, trackId }, true)).status, 'done');
  assert.equal(tracks.get(40)!.length, 1);
});

test('a table is created on a page, ticked by names, and wrong names change nothing', async (t) => {
  const { call, tables, notes, writes, run } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'Wstęp' });
  const create = { title: 'Do wstawienia', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }, { name: 'YouTube', type: 'checkbox' }, { name: 'Data', type: 'date' }, { name: 'Stan', type: 'select', options: ['Do zrobienia', 'Gotowe'] }] };
  const quiet = writes().length;
  assert.match((await call('drime_table_write', { create, add: [{ Film: 'A', Stan: 'Może' }] })).error.drime, /one of: Do zrobienia, Gotowe/);
  assert.equal(writes().length, quiet);

  const made = await call('drime_table_write', { create, add: [{ Film: 'Żagiel', YouTube: false, Data: '2026-11-06', Stan: 'gotowe' }, { Film: 'Ster' }] });
  assert.equal(made.status, 'done', JSON.stringify(made));
  assert.match([...notes.values()][0].content_json, /Wstęp.*inlineDatabase/);
  assert.deepEqual((await call('drime_page_read', { page: 'Kurs' })).result.tables.map(({ title }: any) => title), ['Do wstawienia']);

  const ticked = await call('drime_table_write', { table: 'do wstawienia', update: [{ row: 'zagiel', set: { youtube: true } }] });
  assert.deepEqual([ticked.status, ticked.result.before], ['done', [{ row: 'Żagiel', YouTube: false }]]);
  const read = (await call('drime_table_read', { table: 'Kurs' })).result;
  assert.deepEqual(read.rows.map(({ id, ...row }: any) => row), [{ Film: 'Żagiel', YouTube: true, Data: '2026-11-06', Stan: 'Gotowe' }, { Film: 'Ster', YouTube: false, Data: null, Stan: null }]);

  const before = JSON.stringify([...tables.values()]);
  for (const [update, message] of [
    [[{ row: 'Ster', set: { YouTube: true } }, { row: 'Maszt', set: { YouTube: true } }], /no row "Maszt"/],
    [[{ row: 'Ster', set: { TikTok: true } }], /no column "TikTok"/], [[{ row: 'Ster', set: { YouTube: 'tak' } }], /true or false/], [[{ row: 'Ster', set: { Data: '6.11.2026' } }], /a date like/],
    [[{ row: 'Ster', set: { YouTube: true } }, { row: 'Ster', set: { YouTube: false } }], /given twice/],
  ] as const) assert.match((await call('drime_table_write', { table: 'Kurs', update })).error.drime, message);
  assert.equal(JSON.stringify([...tables.values()]), before);

  const [table] = tables.values();
  assert.equal((await run('tables.deleteRow', { tableId: table.database.id, rowId: table.rows[1].id })).result.wouldAffect[0], 'the row "Ster" of the table "Do wstawienia"');
  assert.equal((await run('tables.deleteRow', { tableId: table.database.id, rowId: table.rows[1].id }, true)).status, 'done');
  assert.equal(table.rows.length, 1);
});

test('a table that is filled only in part says so', async (t) => {
  const { call, trouble } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'x' });
  trouble.rowsUntil = 1;
  const part = await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] }, add: [{ Film: 'A' }, { Film: 'B' }] });
  assert.deepEqual([part.status, part.isError], ['partial', true]);
  assert.match(part.warnings[0], /after 1 of 2 rows/);
});
