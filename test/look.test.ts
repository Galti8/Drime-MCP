import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findBrowser } from '../src/local/browser.ts';
import { start } from './helpers/start.ts';

const skip = findBrowser() ? false : 'no browser on this computer';

test('a page is shown as a picture, and a new layout before it is saved', { skip }, async (t) => {
  const { call, client, writes } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: '# Filmy\n\nTekst' });
  await call('drime_table_write', { create: { title: 'T', page: 'Kurs', columns: [{ name: 'Film', type: 'text' }] }, add: [{ Film: 'A' }] });
  const before = writes().length;
  const pictures = async (name: string, args: Record<string, unknown>) => {
    const { content, isError } = (await client.callTool({ name, arguments: args })) as { content: any[]; isError?: boolean };
    assert.ok(!isError, content[0].text);
    return { answer: JSON.parse(content[0].text), images: content.slice(1).map(({ type, mimeType, data }) => [type, mimeType, data.length > 5000]) };
  };
  const seen = await pictures('drime_page_look', { page: 'Kurs' });
  assert.deepEqual([seen.answer.status, seen.answer.result.parts, seen.answer.pictures], ['done', 1, undefined]);
  assert.deepEqual(seen.images, [['image', 'image/jpeg', true]]);

  const { updatedAt } = (await call('drime_page_read', { page: 'Kurs' })).result;
  const long = await pictures('drime_page_write', { page: 'Kurs', updatedAt, dropKept: true, preview: true, markdown: Array.from({ length: 200 }, (_, i) => `Akapit ${i}`).join('\n\n') });
  assert.deepEqual([long.answer.status, long.images.length], ['preview', 3]);
  assert.match(long.answer.next, /Nothing was saved/);
  await pictures('drime_page_write', { title: 'Nowa', markdown: 'x', icon: '🎬', cover: 'ocean', preview: true });
  assert.equal(writes().length, before);
  assert.equal((await call('drime_page_look', { page: 'Kurs', part: 9 })).error.code, 'BAD_INPUT');
});
