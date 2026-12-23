import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers/start.ts';

const time = (n: number) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`;
const srt = (...texts: string[]) => texts.map((text, index) => `${index + 1}\r\n${time(index)},000 --> ${time(index + 1)},000\r\n${text}\r\n`).join('\r\n');

test('subtitles whose read-back fails are not reported as failed', async (t) => {
  const { call, add, tracks, trouble } = await start(t);
  add('Kurs', null, 0, 'folder', 30);
  add('Film.mp4', 30, 0, 'video', 40);
  add('PL Film.srt', 30, 0, 'text', 50, srt('Dzień dobry, źródło światła', 'Żółta łódź płynie'));
  trouble.readBackFails = true;
  const linked = await call('drime_subtitles', { folder: '/Kurs', defaultLanguage: 'pl' });
  assert.equal(linked.status, 'uncertain');
  assert.equal(linked.verified.passed, null);
  assert.match(linked.verified.note, /film back failed/);
  assert.deepEqual(linked.result.linked, []);
  assert.equal(linked.result.failed, undefined);
  assert.deepEqual(linked.result.notConfirmed, ['PL Film.srt → Film.mp4']);
  assert.match(linked.next, /drime_films/);
  assert.equal(tracks.get(40)!.length, 1);
});

test('many long films are studied a little at a time and every one is shown once', async (t) => {
  const { call, add, seen } = await start(t);
  add('Kurs', null, 0, 'folder', 30);
  const subtitles: number[] = [];
  for (let i = 0; i < 20; i++) {
    add(`Film ${String(i + 1).padStart(2, '0')}.mp4`, 30, 0, 'video', 100 + i);
    const cues = Array.from({ length: 100 }, (_, c) => `kwestia ${c + 1} o filmie ${i + 1} ` + 'żółta łódź płynie po jeziorze '.repeat(8));
    subtitles.push(add(`PL Film ${String(i + 1).padStart(2, '0')}.srt`, 30, 0, 'text', 200 + i, srt(...cues)).id);
  }
  const shown = new Set<number>();
  const downloads = (slice: typeof seen) => slice.filter(({ method, url }) => method === 'GET' && subtitles.some((id) => url.endsWith(`/file-entries/${id}`))).length;
  let offset = 0;
  let calls = 0;
  for (;;) {
    assert.ok(calls < 40, 'too many calls');
    const start = seen.length;
    const { result, next } = await call('drime_films', { folder: '/Kurs', text: 'pl', offset });
    calls++;
    assert.ok(result.films.length >= 1, 'at least one film is shown');
    for (const film of result.films) {
      assert.ok(!shown.has(film.id), `film ${film.id} shown twice`);
      shown.add(film.id);
    }
    assert.ok(downloads(seen.slice(start)) <= result.films.length + 4, `too many downloads in call ${calls}`);
    const found = /offset (\d+)/.exec(next ?? '');
    if (!found) break;
    offset = Number(found[1]);
  }
  assert.equal(shown.size, 20);
});

test('a film without subtitles gives the transcript that Drime made, with the corrections of people', async (t) => {
  const { call, add, transcripts, seen } = await start(t);
  add('Kurs', null, 0, 'folder', 30);
  for (const id of [40, 41, 42]) add(`Film ${id}.mp4`, 30, 0, 'video', id);
  add('Film 42.pl.srt', 30, 0, 'text', 50, srt('Z napisów'));
  transcripts.set(40, { id: 1, status: 'completed', text: 'a b', segments: [{ start: 0, text: ' Dzień dobri. ' }, { start: 2, text: 'Koniec.' }], overrides: { 0: 'Dzień dobry.' } });
  const asked = () => seen.filter(({ url }) => url.endsWith('/transcript')).map(({ method, url }) => [method, url.split('/').at(-2)]);
  // Never without a yes, and the first call with transcripts only asks.
  const without = await call('drime_films', { folder: 30, text: 'pl' });
  assert.deepEqual(without.result.films.map((film: any) => film.text), ['', '', 'Z napisów']);
  assert.match(without.next, /^2 of these films .*ask the user/);
  assert.equal((await call('drime_films', { folder: 30, text: 'pl', transcripts: true })).status, 'preview');
  assert.deepEqual(asked(), []);
  const { result, warnings } = await call('drime_films', { folder: 30, text: 'pl', transcripts: true, confirm: true });
  assert.deepEqual(result.films.map((film: any) => [film.text, film.textFrom]), [['Dzień dobry. Koniec.', 'transcript made by Drime'], ['', undefined], ['Z napisów', undefined]]);
  assert.match(warnings.join(), /may have mistakes/);
  assert.deepEqual(asked().sort(), [['GET', '40'], ['GET', '41']]);
  await call('drime_films', { folder: 30 });
  assert.equal(asked().length, 2);
  // The yes holds for this folder, also for the next part of the list.
  assert.equal((await call('drime_films', { folder: 30, text: 'pl', transcripts: true })).status, 'done');
});

test('a transcript that Drime fails to give is not shown as silence', async (t) => {
  const { call, add, trouble } = await start(t);
  add('Kurs', null, 0, 'folder', 31);
  add('Film.mp4', 31, 0, 'video', 40);
  // Subtitles can be read here, only the transcript cannot.
  Object.assign(trouble, { filmUnread: 40, readBackFails: true });
  await call('drime_films', { folder: 31, text: 'pl', transcripts: true });
  const { result, warnings } = await call('drime_films', { folder: 31, text: 'pl', transcripts: true, confirm: true });
  assert.deepEqual([result.films[0].text, result.films[0].textUnknown], [undefined, true]);
  assert.match(warnings.join(), /Do not say that nothing is said/);
});

test('one film that cannot be read does not hide what was linked to the others', async (t) => {
  const { call, add, tracks, trouble } = await start(t);
  add('Kurs', null, 0, 'folder', 30);
  for (let id = 40; id < 48; id++) add(`Film ${id}.mp4`, 30, 0, 'video', id), add(`Film ${id}.pl.srt`, 30, 0, 'text', id + 20, srt('Dzień dobry, źródło światła', 'Żółta łódź płynie'));
  trouble.filmUnread = 41;
  const { status, result } = await call('drime_subtitles', { folder: 30 });
  assert.deepEqual([status, result.linked.length, tracks.size], ['partial', 7, 7]);
  assert.match(result.failed.join(), /^Film 41\.pl\.srt → Film 41\.mp4: not tried/);
});
