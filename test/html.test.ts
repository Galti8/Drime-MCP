import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fromMarkdown } from '../src/pages/markdown.ts';
import { toHtml } from '../src/pages/html.ts';

test('every block type appears with its text', () => {
  const markdown = '# Nagłówek\n\nzwykły\n\n- punkt\n  - w środku\n- [ ] do zrobienia\n\n> cytat\n\n```js\nconst x = 1\n```\n\n---\n\n> [!TIP]\n> rada\n\n::: columns\n::: column\nlewa\n:::\n::: column\nprawa\n:::\n:::\n\n::: toggle Więcej\n- ukryte\n:::\n\n| A | B |\n|---|---|\n| 1 | 2 |\n\n[[toc]]';
  const blocks = [
    ...fromMarkdown(markdown),
    { type: 'paragraph', content: [{ type: 'text', text: 'Zobacz ' }, { type: 'mention', props: { label: 'Jan *K*' } }, { type: 'text', text: ' dziś' }] },
    { type: 'image', props: { url: 'https://a.pl/k.png', name: 'kot' } },
    { type: 'inlineDatabase', props: { databaseId: 'db' } },
  ];
  const tables = new Map([['db', {
    title: 'Zadania',
    columns: [{ name: 'Name', type: 'text', width: 200 }, { name: 'Gotowe', type: 'checkbox', width: 80 }],
    rows: [['Ala', true], ['Bardzo długi tekst który ma być ucięty', false]],
  }]]);
  const html = toHtml({ title: 'Tytuł', icon: '📖', cover: 'ocean', blocks, tables });

  for (const text of ['Tytuł', '📖', 'Nagłówek', 'zwykły', 'punkt', 'w środku', 'do zrobienia', 'cytat', 'const x = 1', 'rada', 'lewa', 'prawa', 'Więcej', 'ukryte', 'A', '2', 'Table of contents', 'Jan *K*', 'image: kot', 'Zadania', 'Ala', '☑', '☐']) {
    assert.ok(html.includes(text), text);
  }
  assert.ok(html.includes('<hr>'));
  assert.ok(html.includes('<details open>'));
  assert.ok(html.includes('linear-gradient(135deg,#8ec5ff,#4f9cf0)'));
});

test('nesting and given widths survive', () => {
  const nested = toHtml({ title: 'x', blocks: fromMarkdown('- a\n  1. jeden\n  2. dwa') });
  assert.ok(nested.includes('<ul>'));
  assert.ok(nested.includes('<ol>'));
  assert.ok(nested.includes('jeden'));
  assert.ok(nested.includes('dwa'));

  const widths = toHtml({ title: 'x', blocks: [{ type: 'table', content: { type: 'tableContent', headerRows: 1, columnWidths: [200, 300], rows: [{ cells: [['A'], ['B']] }, { cells: [['1'], ['2']] }] } }] });
  assert.ok(widths.includes('style="width:200px"'));
  assert.ok(widths.includes('style="width:300px"'));

  const defaults = toHtml({ title: 'x', blocks: [{ type: 'table', content: { rows: [{ cells: [['A'], ['B']] }] } }] });
  assert.ok(defaults.includes('style="width:120px"'));

  const columns = toHtml({ title: 'x', blocks: fromMarkdown('::: columns\n::: column 2\nlewa\n:::\n::: column\nprawa\n:::\n:::') });
  assert.ok(columns.includes('style="flex:2 1 0%"'));
});

test('an unknown block keeps its name and children', () => {
  const html = toHtml({ title: 'x', blocks: [{ type: 'whatever', content: [{ type: 'text', text: 'niewidoczny' }], children: [{ type: 'paragraph', content: [{ type: 'text', text: 'dziecko' }] }] }] });
  assert.ok(html.includes('unknown'));
  assert.ok(html.includes('whatever'));
  assert.ok(html.includes('niewidoczny'));
  assert.ok(html.includes('dziecko'));
});

test('hostile text and props never reach the output unescaped', () => {
  const blocks = [
    { type: 'paragraph', content: [{ type: 'text', text: '<img src=x onerror=alert(1)>' }, { type: 'text', text: '"</style><script>"' }] },
    { type: 'paragraph', content: [{ type: 'text', text: 'kliknij ' }, { type: 'link', href: 'javascript:alert(1)', content: [{ type: 'text', text: 'zły link' }] }] },
    { type: 'image', props: { url: 'https://evil.example/x.png', name: 'kot' } },
    { type: 'paragraph', props: { textColor: 'red"><script>alert(1)</script>', backgroundColor: 'yellow' }, content: [{ type: 'text', text: 'kolor' }] },
    { type: 'table', content: { columnWidths: ['100px"]</td><script>'], rows: [{ cells: [['a']] }] } },
  ] as any;
  const html = toHtml({ title: '<script>', icon: '<img>', cover: 'https://evil.example/c.png', blocks, tables: new Map([['x', { title: 't', columns: [{ name: 'a', type: 'text', width: 999 }], rows: [['x']] }]]) });

  assert.ok(!/<script/i.test(html));
  assert.ok(!/https?:\/\//.test(html));
  assert.ok(!html.includes('javascript:'));
  assert.ok(!html.includes('<img'));
  assert.ok(!html.includes('red'));
  assert.ok(!html.includes('100px'));
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'));
  assert.ok(html.includes('&lt;/style&gt;&lt;script&gt;'));
  assert.ok(html.includes('zły link'));
  assert.ok(html.includes('image: kot'));
});

test('a page converted with fromMarkdown keeps callouts, columns, toggle, table and colours', () => {
  const markdown = '> [!TIP] 💡\n> rada\n\n::: columns\n::: column 2\n# Lewy\n:::\n::: column\nprawy {color=blue bg=yellow align=center}\n:::\n:::\n\n::: toggle Więcej\n- ukryte\n:::\n\n| A | B |\n|---|---|\n| 1 | 2 |';
  const html = toHtml({ title: 'Strona', blocks: fromMarkdown(markdown) });

  assert.ok(html.includes('callout-tip'));
  assert.ok(html.includes('💡'));
  assert.ok(html.includes('rada'));
  assert.ok(html.includes('columns'));
  assert.ok(html.includes('Lewy'));
  assert.ok(html.includes('prawy'));
  assert.ok(html.includes('style="color:#0b6e99;background-color:#fbf3db;text-align:center"'));
  assert.ok(html.includes('<details open>'));
  assert.ok(html.includes('ukryte'));
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('>A</th>'));
  assert.ok(html.includes('>2</td>'));
});

test('an uploaded icon is drawn as a box, not as its address', () => {
  assert.ok(!toHtml({ title: 'T', icon: '/api/v1/branding-media/1?signature=abc', blocks: [] }).includes('signature'));
});
