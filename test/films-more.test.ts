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
