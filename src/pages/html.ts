// One self-contained HTML document that looks like the page in the Drime app, for a headless browser to photograph.
// The text is data from other people: everything is escaped, no resource is loaded and no script can run.
import { plain, type Block } from './markdown.ts';

type Inline = Record<string, any>;
type Table = { title: string; columns: Array<{ name: string; type: string; width: number }>; rows: unknown[][] };
type Tables = Map<string, Table>;
type Page = { title: string; icon?: string; cover?: string; blocks: Block[]; tables?: Tables };

/** Measured on the real app: width of the content, and the column with the row numbers. */
const WIDTH = 858;
const ROW_NUMBER = 40;
/** Words and background; the soft shades of the editor. */
const COLORS: Record<string, [string, string]> = {
  gray: ['#9b9a97', '#ebeced'], brown: ['#64473a', '#e9e5e3'], red: ['#e03e3e', '#fbe4e4'], orange: ['#d9730d', '#f6e9d9'], yellow: ['#dfab01', '#fbf3db'],
  green: ['#4d6461', '#ddedea'], blue: ['#0b6e99', '#ddebf1'], purple: ['#6940a5', '#eae4f2'], pink: ['#ad1a72', '#f4dfeb'],
};
// The same names as COVERS in src/recipes/pages.ts.
const COVER_NAMES = ['peach', 'rose', 'citrus', 'sunset', 'amber', 'lavender', 'mint', 'ocean', 'meadow', 'aurora', 'plum', 'linen', 'midnight', 'forest', 'cosmos', 'graphite'];
const COVER_GRADIENTS: Record<string, string> = {
  peach: 'linear-gradient(135deg,#ffd6b0,#ff9a8b)',
  rose: 'linear-gradient(135deg,#ffb6c1,#ff6b81)',
  citrus: 'linear-gradient(135deg,#fff3a0,#ffd166)',
  sunset: 'linear-gradient(135deg,#ff9a8b,#ff6a88)',
  amber: 'linear-gradient(135deg,#ffca28,#ff9800)',
  lavender: 'linear-gradient(135deg,#cbb8f2,#9c7de8)',
  mint: 'linear-gradient(135deg,#b7f2d1,#64d8a0)',
  ocean: 'linear-gradient(135deg,#8ec5ff,#4f9cf0)',
  meadow: 'linear-gradient(135deg,#b5e48c,#76c893)',
  aurora: 'linear-gradient(135deg,#a1c4fd,#c2e9fb)',
  plum: 'linear-gradient(135deg,#c084fc,#a855f7)',
  linen: 'linear-gradient(135deg,#f2e9e4,#dcc9bc)',
  midnight: 'linear-gradient(135deg,#2c3e50,#4ca1af)',
  forest: 'linear-gradient(135deg,#2d6a4f,#40916c)',
  cosmos: 'linear-gradient(135deg,#8b5cf6,#ec4899)',
  graphite: 'linear-gradient(135deg,#4b5563,#1f2937)',
};
const CALLOUT_EMOJI: Record<string, string> = { info: '💡', success: '✅', warning: '⚠️', danger: '🚫', tip: '💡' };

const esc = (text: string): string => text.replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]!);

// Drime sends empty objects as [].
const propsOf = (block: Block): Record<string, any> => (Array.isArray(block.props) ? {} : (block.props ?? {}));
const contentOf = (block: Block): Inline[] => (typeof block.content === 'string' ? [{ type: 'text', text: block.content }] : Array.isArray(block.content) ? block.content : []);
const childrenOf = (block: Block): Block[] => block.children ?? [];

const shade = (value: unknown, which: 0 | 1): string | undefined => (typeof value === 'string' && Object.hasOwn(COLORS, value) ? COLORS[value]![which] : undefined);
const colorOf = (value: unknown) => shade(value, 0);
const backgroundOf = (value: unknown) => shade(value, 1);
const alignOf = (value: unknown): string | undefined => (value === 'center' || value === 'right' || value === 'justify' ? value : undefined);
const numberSize = (value: unknown): number => (typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0);

const blockStyle = (props: Record<string, any>): string => {
  const parts: string[] = [];
  const color = colorOf(props.textColor);
  if (color) parts.push(`color:${color}`);
  const background = backgroundOf(props.backgroundColor);
  if (background) parts.push(`background-color:${background}`);
  const alignment = alignOf(props.textAlignment);
  if (alignment) parts.push(`text-align:${alignment}`);
  return parts.length ? ` style="${parts.join(';')}"` : '';
};

const calloutStyle = (props: Record<string, any>): string => {
  const parts: string[] = [];
  const color = colorOf(props.fgColor);
  if (color) parts.push(`color:${color}`);
  const background = backgroundOf(props.bgColor);
  if (background) parts.push(`background-color:${background}`);
  return parts.length ? ` style="${parts.join(';')}"` : '';
};

function inlineHtml(items: Inline[]): string {
  return items.map((item) => {
    if (item.type === 'link') return inlineHtml(contentOf(item));
    if (item.type === 'mention') return esc(String(item.props?.label ?? item.props?.name ?? ''));
    if (item.type !== 'text') return esc(plain([item]));
    const styles = (item.styles ?? {}) as Record<string, any>;
    let out = esc(String(item.text ?? '')).replaceAll('\n', '<br>');
    if (styles.code) out = `<code>${out}</code>`;
    if (styles.underline) out = `<u>${out}</u>`;
    if (styles.strike) out = `<s>${out}</s>`;
    if (styles.italic) out = `<em>${out}</em>`;
    if (styles.bold) out = `<strong>${out}</strong>`;
    const color = colorOf(styles.textColor);
    const background = backgroundOf(styles.backgroundColor);
    if (color || background) out = `<span style="${[color && `color:${color}`, background && `background-color:${background}`].filter(Boolean).join(';')}">${out}</span>`;
    return out;
  }).join('');
}

const isList = (type: string): boolean => type === 'bulletListItem' || type === 'numberedListItem' || type === 'checkListItem';

const toggle = (summary: string, body: string): string => `<details open><summary>${summary}</summary><div class="toggle-body">${body}</div></details>`;
const columnRatio = (column: Block): number => numberSize(propsOf(column).ratio) || 1;
const colgroup = (widths: number[]): string => `<colgroup>${widths.map((width) => `<col style="width:${width}px">`).join('')}</colgroup>`;

function cellAt(cells: unknown[], at: number): { content: Inline[]; props: Record<string, any> } {
  const cell = cells[at];
  if (Array.isArray(cell)) return { content: cell as Inline[], props: {} };
  if (typeof cell === 'string') return { content: [{ type: 'text', text: cell }], props: {} };
  if (cell && typeof cell === 'object') return { content: contentOf(cell as Block), props: propsOf(cell as Block) };
  return { content: [], props: {} };
}

function columnWidths(given: unknown, rows: unknown[]): number[] {
  const count = Math.max(1, ...rows.map((row) => (Array.isArray(row) ? row.length : (row as Record<string, any>)?.cells?.length ?? 0)));
  const wanted = Array.isArray(given) ? given : [];
  return Array.from({ length: count }, (_, index) => numberSize(wanted[index]) || 120);
}

function tableHtml(block: Block): string {
  const content = (block.content ?? {}) as Record<string, any>;
  const rows = Array.isArray(content.rows) ? content.rows : [];
  const widths = columnWidths(content.columnWidths, rows);
  const total = widths.reduce((sum, width) => sum + width, 0);
  const body = rows.map((row: unknown, index: number) => {
    const cells = Array.isArray(row) ? row : (row as Record<string, any>)?.cells ?? [];
    const tag = index === 0 ? 'th' : 'td';
    return `<tr>${widths.map((_width, at) => {
      const { content: cellContent, props } = cellAt(cells, at);
      return `<${tag}${blockStyle(props)}>${inlineHtml(cellContent) || '<br>'}</${tag}>`;
    }).join('')}</tr>`;
  }).join('');
  return `<div class="table-wrap"><table style="table-layout:fixed;width:${total}px">${colgroup(widths)}${body}</table></div>`;
}

function dbCell(type: string, value: unknown): string {
  if (type === 'checkbox') return `<span class="check">${value === true || value === 1 || value === '1' || value === 'true' ? '☑' : '☐'}</span>`;
  if (Array.isArray(value)) return esc(value.map((one) => String(one ?? '')).join(', '));
  return esc(String(value ?? ''));
}

function databaseHtml(block: Block, tables: Tables): string {
  const id = String(propsOf(block).databaseId ?? '');
  const table = tables.get(id);
  if (!table) return `<div class="unknown">database ${esc(id)}</div>`;
  const columns = Array.isArray(table.columns) ? table.columns : [];
  const widths = columns.map((column) => numberSize(column.width) || 120);
  const total = widths.reduce((sum, width) => sum + width, 0);
  // The app cuts the table at the edge of the page and lets people scroll sideways.
  let right = ROW_NUMBER;
  const hidden = columns.filter((_column, index) => (right += widths[index]!) > WIDTH).map(({ name }) => String(name ?? ''));
  const head = `<tr><th></th>${columns.map((column) => `<th>${esc(String(column.name ?? ''))}</th>`).join('')}</tr>`;
  const rows = Array.isArray(table.rows) ? table.rows : [];
  const body = rows.map((row, at) => `<tr><td class="row-number">${at + 1}</td>${columns.map((column, index) => `<td class="db-cell">${dbCell(String(column.type ?? 'text'), Array.isArray(row) ? row[index] : undefined)}</td>`).join('')}</tr>`).join('');
  return `<div class="database"><div class="database-title">${esc(String(table.title ?? ''))}</div><div class="table-wrap"><table class="db-table" style="table-layout:fixed;width:${total + ROW_NUMBER}px">${colgroup([ROW_NUMBER, ...widths])}${head}${body}</table></div>${hidden.length ? `<div class="hidden-columns">↔ cut off or only seen after scrolling: ${esc(hidden.join(', '))}</div>` : ''}</div>`;
}

function blockHtml(block: Block, tables: Tables): string {
  const props = propsOf(block);
  const children = childrenOf(block);
  const inline = () => inlineHtml(contentOf(block));
  const below = () => (children.length ? `<div class="nested">${blocksHtml(children, tables)}</div>` : '');
  switch (block.type) {
    case 'paragraph': return `<p${blockStyle(props)}>${inline() || '<br>'}</p>${below()}`;
    case 'heading': {
      const level = typeof props.level === 'number' && props.level >= 1 && props.level <= 6 ? Math.floor(props.level) : 1;
      const head = `<h${level}${blockStyle(props)}>${inline() || '<br>'}</h${level}>`;
      return props.isToggleable ? toggle(head, below()) : `${head}${below()}`;
    }
    case 'toggleListItem': return toggle(`<span class="toggle-title">${inline() || '<br>'}</span>`, below());
    case 'quote': return `<blockquote${blockStyle(props)}>${inline() || '<br>'}${below()}</blockquote>`;
    case 'callout': {
      const variant = Object.hasOwn(CALLOUT_EMOJI, String(props.variant)) ? String(props.variant) : 'info';
      const emoji = String(props.emoji || (CALLOUT_EMOJI[variant] ?? '💡'));
      return `<div class="callout callout-${variant}"${calloutStyle(props)}><span class="callout-emoji">${esc(emoji)}</span>${inline()}${below()}</div>`;
    }
    case 'divider': return '<hr>';
    case 'tableOfContents': return '<div class="toc">Table of contents</div>';
    case 'codeBlock': return `<pre><code>${esc(plain(contentOf(block)))}</code></pre>`;
    case 'table': return tableHtml(block);
    case 'columnList': return `<div class="columns">${children.map((column) => `<div class="column" style="flex:${columnRatio(column)} 1 0%">${blocksHtml(childrenOf(column), tables)}</div>`).join('')}</div>`;
    case 'image': return `<div class="image">image: ${esc(String(props.name ?? props.caption ?? ''))}</div>`;
    case 'inlineDatabase': return databaseHtml(block, tables);
    default: return `<div class="unknown"><span class="unknown-type">${esc(String(block.type ?? 'block'))}</span>${inline()}${below()}</div>`;
  }
}

function listHtml(blocks: Block[], kind: string, tables: Tables): string {
  const tag = kind === 'numberedListItem' ? 'ol' : 'ul';
  const first = propsOf(blocks[0]!);
  const start = typeof first.start === 'number' && first.start > 1 ? ` start="${first.start}"` : '';
  const items = blocks.map((block) => {
    const props = propsOf(block);
    const mark = kind === 'checkListItem' ? `<span class="check">${props.checked ? '☑' : '☐'}</span> ` : '';
    const body = mark + (inlineHtml(contentOf(block)) || '<br>') + blocksHtml(childrenOf(block), tables);
    return `<li${blockStyle(props)}>${body}</li>`;
  }).join('');
  return `<${tag}${kind === 'checkListItem' ? ' class="checks"' : ''}${start}>${items}</${tag}>`;
}

function blocksHtml(blocks: Block[], tables: Tables): string {
  let out = '';
  for (let index = 0; index < blocks.length; index++) {
    const block = blocks[index]!;
    if (isList(block.type)) {
      const run = [block];
      while (index + 1 < blocks.length && blocks[index + 1]!.type === block.type) run.push(blocks[++index]!);
      out += listHtml(run, block.type, tables);
    } else {
      out += blockHtml(block, tables);
    }
  }
  return out;
}

const CSS = `*{box-sizing:border-box}html,body{margin:0;padding:0}body{width:1000px;background:#fff;color:#1f2328;font-family:"Inter","Segoe UI",sans-serif;font-size:15px;line-height:1.5;overflow-wrap:break-word}.cover{height:160px}.page{width:${WIDTH}px;margin:0 auto;padding:40px 0 60px}.icon{font-size:64px;line-height:1;margin-bottom:24px}.icon-picture{width:76px;height:76px;border-radius:12px;background:#b9bec4;margin-bottom:40px}.cover+.page>.icon,.cover+.page>.icon-picture{margin-top:-78px}.title{font-size:38px}h1{font-size:34px;line-height:1.2;margin:28px 0 14px;font-weight:700}h2{font-size:29px;margin:26px 0 10px}h3{font-size:21px;margin:22px 0 8px}h4{font-size:19px;margin:20px 0 6px}h5{font-size:17px;margin:18px 0 6px}h6{font-size:16px;margin:16px 0 6px}p{margin:0 0 10px}ul,ol{margin:0 0 10px;padding-left:24px}li{margin:2px 0}li>ul,li>ol{margin:4px 0}blockquote{margin:0 0 10px;padding:6px 14px;border-left:3px solid #d0d4d9;color:#5c6670}hr{border:none;border-top:1px solid #e2e5e9;margin:18px 0}pre{margin:0 0 12px;padding:12px;background:#f6f7f9;border-radius:6px;overflow-x:auto}code{font-family:Consolas,"Liberation Mono",monospace;font-size:14px;background:#f1f2f4;border-radius:3px;padding:0 3px}pre code{background:none;padding:0}.check{display:inline-block;width:18px}.checks{list-style:none;padding-left:2px}.nested{padding-left:24px}.callout>.nested,blockquote>.nested,.toggle-body>.nested{padding-left:0}.columns{display:flex;gap:16px;margin:0 0 10px}.column{min-width:0}.callout{border-radius:6px;padding:12px 14px;margin:0 0 12px}.callout-emoji{margin-right:6px}.callout-info{background:#eef4ff;border:1px solid #cfe0ff}.callout-success{background:#e9f7ef;border:1px solid #bfe6cf}.callout-warning{background:#fff6e5;border:1px solid #ffe1a8}.callout-danger{background:#fdecec;border:1px solid #f6c8c8}.callout-tip{background:#e6f6f0;border:1px solid #b9e4d3}.table-wrap{overflow-x:auto;margin:0 0 12px}table{border-collapse:collapse;table-layout:fixed;font-size:14px}th,td{border:1px solid #e2e5e9;padding:9px 10px;vertical-align:top;text-align:left}th{background:#f1f2f4;font-weight:700}.db-table th,.db-table td{padding:7px 10px}.db-table .row-number{color:#8a929a;text-align:center;padding:7px 2px}.hidden-columns{color:#b45309;font-size:13px;margin:-6px 0 12px}.db-table td{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.database-title{font-weight:700;margin:0 0 8px}.toc,.image,.unknown{background:#eef0f2;border:1px solid #d8dce0;border-radius:6px;padding:10px 12px;margin:0 0 10px;color:#5c6670}.unknown-type{font-weight:700}.toggle-body{margin-top:4px}details>summary{cursor:pointer}`;

export function toHtml(page: Page): string {
  const tables = page.tables ?? new Map<string, Table>();
  const cover = page.cover ? `<div class="cover" style="background:${COVER_NAMES.includes(page.cover) ? (COVER_GRADIENTS[page.cover] ?? '#d7dbdf') : '#d7dbdf'}"></div>` : '';
  // An uploaded icon is an address; it is not loaded.
  const icon = page.icon ? (page.icon.includes('/') ? '<div class="icon-picture"></div>' : `<div class="icon">${esc(page.icon)}</div>`) : '';
  return `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">
<title>${esc(page.title)}</title>
<style>${CSS}</style>
</head>
<body>
${cover}
<div class="page">
${icon}
<h1 class="title">${esc(page.title)}</h1>
${blocksHtml(page.blocks, tables)}
</div>
</body>
</html>`;
}
