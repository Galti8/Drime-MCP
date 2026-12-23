import { test } from 'node:test';
import assert from 'node:assert/strict';
import { start } from './helpers/start.ts';
import { fromMarkdown, same, toMarkdown, wordsIn } from '../src/pages/markdown.ts';

const T = (text: string, styles = {}) => ({ type: 'text', text, styles });
const page = [
  { type: 'heading', props: { level: 2, textColor: 'blue', textAlignment: 'center' }, content: [T('1. Mapa '), T('ważna', { bold: true })] },
  { type: 'paragraph', content: [] },
  { type: 'paragraph', content: [T('**nie** gwiazdki, #, [x], a_b_c, <b> i {color=red}')] },
  { type: 'paragraph', content: [T('Kliknij '), T('„Udostępnij"', { bold: true }), T('w rogu', { italic: true }), T(' i '), T('Ctrl + K', { code: true, textColor: 'red' }), T('\nnowa linia')] },
  { type: 'paragraph', content: [T('- nie lista')] },
  { type: 'paragraph', content: [T('Zobacz '), { type: 'link', href: 'https://a.pl/x_(y)', content: [T('stronę', { bold: true })] }, T(' od '), { type: 'mention', props: { label: 'Jan *K*' } }, T(' dziś')] },
  { type: 'bulletListItem', content: [T('a')], children: [{ type: 'numberedListItem', props: { start: 3 }, content: [T('trzy')] }, { type: 'numberedListItem', content: [T('cztery')], children: [{ type: 'paragraph', content: [T('głęboko')] }] }] },
  { type: 'checkListItem', props: { checked: true }, content: [T('zrobione')] },
  { type: 'bulletListItem', content: [T('b')], children: [{ type: 'toggleListItem', content: [T('zwinięte')], children: [{ type: 'paragraph', content: [T('w środku')] }] }] },
  { type: 'callout', props: { variant: 'warning', emoji: '⚠️', bgColor: 'yellow' }, content: [T('Uwaga', { bold: true }), T('\ndruga')], children: [{ type: 'bulletListItem', content: [T('punkt')] }] },
  { type: 'quote', props: { textColor: 'gray' }, content: [T('cytat')] },
  { type: 'inlineDatabase', props: { databaseId: 'x', showTitle: true } },
  { type: 'columnList', children: [{ type: 'column', props: { ratio: 2 }, children: [{ type: 'heading', props: { level: 3, isToggleable: true }, content: [T('L')], children: [{ type: 'divider' }] }] }, { type: 'column', props: [], children: [{ type: 'paragraph', content: [T('P')] }] }] },
  { type: 'table', content: { type: 'tableContent', headerRows: 1, rows: [{ cells: [[T('a|b')], { type: 'tableCell', props: { backgroundColor: 'green', colspan: 1 }, content: [T('B')] }] }, { cells: [[], [T('2')]] }] } },
  { type: 'table', content: { type: 'tableContent', rows: [{ cells: ['x', 'y'] }] } },
  { type: 'codeBlock', props: { language: 'js' }, content: [T('::: x\n```\n- a')] },
  { type: 'paragraph', content: [T('rodzic')], children: [{ type: 'paragraph', content: [T('dziecko')] }] },
  { type: 'tableOfContents' },
  // Found by random pages: each of these once lost something.
  { type: 'paragraph', content: [T('    pisz na a@b.pl, https://a.pl/x albo www.a.pl!'), { type: 'link', href: 'https://a.pl', content: [T('!l')] }] },
  { type: 'heading', props: { level: 2 }, content: [T('Język C#')] },
  { type: 'paragraph', content: [T('a', { code: true }), T('b', { code: true }), T('[[keep 1]]', { code: true }), T('c', { code: true, bold: true })] },
  { type: 'checkListItem', props: { checked: false }, content: [], children: [{ type: 'bulletListItem', content: [] }, { type: 'inlineDatabase', props: { databaseId: 'y' } }] },
  { type: 'numberedListItem', props: { start: 1, textColor: 'red' }, content: [] },
  { type: 'quote', content: [T('cytat')], children: [{ type: 'paragraph', content: [T('pod')], children: [{ type: 'codeBlock', props: { language: 'js' }, content: [T('x  \n\ny')] }] }] },
  { type: 'table', content: { type: 'tableContent', headerRows: 1, rows: [{ cells: [[], []] }, { cells: [[T('1')], []] }] } },
];

test('a page survives the way to text and back', () => {
  for (const block of page) {
    const { markdown, exact } = toMarkdown([block]);
    assert.ok(exact, `${block.type}:\n${markdown}\n${JSON.stringify(fromMarkdown(markdown, [block], true), null, 1)}`);
  }
  const { markdown, keep, exact } = toMarkdown(page);
  assert.ok(exact, markdown);
  assert.deepEqual(keep.map(({ type }) => type), ['mention', 'inlineDatabase', 'inlineDatabase']);
  assert.ok(same(fromMarkdown(markdown.replaceAll('\n', '\r\n'), keep), page));
  assert.ok(!same(fromMarkdown(markdown.replace('druga', 'inna'), keep), page));
});

test('what cannot be written as text is admitted', () => {
  assert.equal(toMarkdown([{ type: 'paragraph', props: { decoration: 'frame' }, content: [T('x')] }]).exact, false);
});

test('Markdown as models write it', () => {
  const blocks = fromMarkdown('# Tytuł\n\n> [!NOTE]\n> **Ważne**\n> tekst\n> - punkt\n\n::: columns\n::: column\nlewa\n:::\n::: column\nprawa\n:::\n:::\n\n1. raz\n2. dwa\n   - w środku\n\n![kot](https://a.pl/k.png)');
  assert.deepEqual(blocks.map(({ type }) => type), ['heading', 'callout', 'columnList', 'numberedListItem', 'numberedListItem', 'image']);
  assert.equal(blocks[1]!.props.variant, 'info');
  assert.equal(blocks[1]!.children[0].type, 'bulletListItem');
  assert.equal(blocks[4]!.children[0].content[0].text, 'w środku');
  assert.deepEqual(wordsIn(blocks), ['tytuł', 'ważne', 'tekst', 'punkt', 'lewa', 'prawa', 'raz', 'dwa', 'w', 'środku']);
});

test('mistakes are refused with a reason', () => {
  for (const [markdown, message] of [
    ['x {color=turquoise}', /Unknown colour/], ['> [!HAPPY]\n> x', /Unknown box/], ['::: columns\nx\n:::', /at least two/], ['::: toggle x\ny', /never closed/], [':::', /without an open/],
    ['::: card\nx\n:::', /Unknown section/], ['[a](javascript:alert)', /not allowed/], ['![a](http://x.pl/a.png)', /https/], ['[[keep 3: x]]', /not on this page/], ['::: column\nx\n:::', /belongs inside/],
  ] as const) assert.throws(() => fromMarkdown(markdown), { code: 'BAD_INPUT', message }, markdown);
  const database = [{ type: 'inlineDatabase', props: {} }];
  assert.throws(() => fromMarkdown('tekst', database), { message: /would be lost: \[\[keep 1\]\] \(inlineDatabase\)/ });
  assert.equal(fromMarkdown('tekst', database, true).length, 1);
  assert.throws(() => fromMarkdown('[[keep 1]]\n\n[[keep 1]]', database), { message: /twice/ });
});

test('a page is created, changed, undone and copied to another workspace', async (t) => {
  const { call, notes, run } = await start(t);
  const made = await call('drime_page_write', { title: 'Instrukcja', icon: '📖', cover: 'ocean', workspace: 7, markdown: '# Raz\n\ndwa **trzy**' });
  assert.equal(made.status, 'done');
  assert.deepEqual([made.result.icon, made.result.cover, made.result.workspace], ['📖', 'ocean', 'Firma']);
  const note = notes.get(made.result.id);
  note.content_json = JSON.stringify(JSON.parse(note.content_json).map((block: object, index: number) => ({ ...block, id: `b${index}` })));

  assert.equal((await call('drime_page_read', { page: 'instrukcja' })).error.code, 'NOT_FOUND');
  const read = (await call('drime_page_read', { page: 'instrukcja', workspace: 7 })).result;
  assert.equal(read.markdown, '# Raz\n\ndwa **trzy**');

  const edited = await call('drime_page_write', { page: made.result.link, edits: [{ old: 'dwa **trzy**', new: '> [!TIP]\n> dwa' }] });
  assert.equal(edited.status, 'done');
  assert.deepEqual(edited.result.wordsNoLongerThere, ['trzy']);
  assert.deepEqual(JSON.parse(note.content_json).map(({ id, type }: any) => [id, type]), [['b0', 'heading'], [undefined, 'callout']]);

  const stale = { page: made.result.id, markdown: 'nowa' };
  assert.equal((await call('drime_page_write', stale)).error.code, 'CONFLICT');
  assert.equal((await call('drime_page_write', { ...stale, updatedAt: read.updatedAt })).error.code, 'CONFLICT');
  assert.equal((await call('drime_page_write', { page: made.result.id, edits: [{ old: 'nie ma', new: '' }] })).error.code, 'BAD_INPUT');

  assert.equal((await call('drime_page_write', { page: made.result.id, undo: true })).status, 'done');
  assert.equal(toMarkdown(JSON.parse(note.content_json)).markdown, read.markdown);
  note.updated_at = 'by a person';
  assert.equal((await call('drime_page_write', { page: made.result.id, undo: true })).error.code, 'CONFLICT');

  const [version] = (await run('notes.versions', { noteId: made.result.id })).result.versions;
  assert.equal((await run('notes.restoreVersion', { noteId: made.result.id, version: version.id })).status, 'done');

  const before = note.content_json;
  const copy = await call('drime_page_copy', { page: 'Instrukcja', workspace: 7, toWorkspace: 'personal' });
  assert.deepEqual([copy.status, copy.result.workspace, copy.result.icon], ['done', 'personal', '📖']);
  assert.equal(note.content_json, before);
});

test('random pages never lose a word', () => {
  let seed = 7;
  const random = (max: number) => ((seed = (seed * 48271) % 2147483647), seed % max);
  const bits = ['ala', '`k`', '**', '~~', '[a](b)', '![x](y)', '<b>', '[[toc]]', '- ', '1. ', '# ', '> ', '|', ':::', '\\', '\n', ' ', '{color=red}', '&amp;', 'www.a.pl', 'a@b.pl', '```', '!'];
  const texts = () => Array.from({ length: random(4) }, () => T(Array.from({ length: 1 + random(4) }, () => bits[random(bits.length)]).join(''), [{}, { bold: true }, { code: true }, { italic: true, strike: true }][random(4)]));
  const kinds = ['paragraph', 'heading', 'bulletListItem', 'numberedListItem', 'quote', 'callout', 'toggleListItem', 'checkListItem'];
  const make = (depth: number): any => ({ type: kinds[random(kinds.length)], props: {}, content: texts(), children: depth ? Array.from({ length: random(3) }, () => make(depth - 1)) : [] });
  for (let i = 0; i < 3000; i++) {
    const blocks = [make(2), make(1)];
    const { markdown, keep } = toMarkdown(blocks);
    assert.deepEqual(wordsIn(fromMarkdown(markdown, keep)), wordsIn(blocks), markdown);
  }
});

test('locked pages, lost changes and pages of the same name are reported', async (t) => {
  const { call, notes, trouble } = await start(t);
  const { result } = await call('drime_page_write', { title: 'A', markdown: 'x' });
  notes.get(result.id).options_json = { locked: true };
  assert.equal((await call('drime_page_write', { page: 'A', title: 'B' })).error.code, 'CONFLICT');
  notes.get(result.id).options_json = null;
  trouble.pageLost = true;
  const lost = await call('drime_page_write', { page: 'A', edits: [{ old: 'x', new: 'y' }] });
  assert.deepEqual([lost.isError, lost.ok, lost.verified.passed], [true, false, false]);
  await call('drime_page_write', { title: 'A', markdown: 'x' });
  assert.equal((await call('drime_page_read', { page: 'A' })).error.code, 'AMBIGUOUS');
});

test('a page write that Drime answers with an error is repeated only while nobody else changed the page', async (t) => {
  const { call, notes, trouble } = await start(t);
  await call('drime_page_write', { title: 'Kurs', markdown: 'jeden' });
  const note: any = [...notes.values()][0];
  const write = async (markdown: string) => call('drime_page_write', { page: 'Kurs', markdown, updatedAt: (await call('drime_page_read', { page: 'Kurs' })).result.updatedAt });
  trouble.next = 'before';
  assert.equal((await write('jeden\n\ndwa')).status, 'done');
  trouble.next = 'after';
  assert.equal((await write('jeden\n\ntrzy')).status, 'done');

  trouble.personAfterError = () => Object.assign(note, { content_json: JSON.stringify([{ type: 'paragraph', content: [{ type: 'text', text: 'dopisek kolegi', styles: {} }] }]), updated_at: 'kolega' });
  trouble.next = 'before';
  const lost = await write('jeden\n\ncztery');
  assert.deepEqual([lost.status, lost.isError], ['uncertain', true]);
  assert.match(lost.error.drime, /somebody changed the page meanwhile/);
  assert.match(note.content_json, /dopisek kolegi/);
});
