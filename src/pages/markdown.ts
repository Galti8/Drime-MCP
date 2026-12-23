// Drime pages are lists of blocks (BlockNote). Models read and write them as Markdown with a few additions, described in FORMAT.
import { Lexer, type Token, type Tokens } from 'marked';
import { DrimeError } from '../http/errors.ts';
import { pageWidths } from './widths.ts';

export type Block = Record<string, any>;
type Inline = Record<string, any>;
type Styles = Record<string, unknown>;

const COLORS = ['gray', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'purple', 'pink'];
const CALLOUTS: Record<string, string> = {
  info: 'info', note: 'info', important: 'info', success: 'success', warning: 'warning', danger: 'danger', caution: 'danger', tip: 'tip',
};
const LISTS: Record<string, string> = { bulletListItem: '- ', checkListItem: '- [ ] ', numberedListItem: '1. ' };

export const FORMAT =
  'Markdown (headings #-######, **bold**, *italic*, ~~strike~~, `code`, [link](url), lists, "- [ ]" checkboxes, tables, > quotes, --- dividers, ``` code, ![alt](https://...) images) plus:\n' +
  '- callout box: "> [!TIP] 💡" and its text on the next "> " lines. Kinds: INFO, SUCCESS, WARNING, DANGER, TIP; the emoji is optional.\n' +
  '- columns: "::: columns", then for each column "::: column", its content, ":::", and a last ":::".\n' +
  '- fold-out section: "::: toggle Title" or "::: toggle ## Title", content, ":::".\n' +
  '- [[toc]] = table of contents, <br> = line break or, on its own, an empty line.\n' +
  `- colour and alignment: {color=blue bg=yellow align=center} at the end of a heading, paragraph, list item or table cell; <span color="red" bg="yellow">words</span> and <u>underline</u> inside a line. Colours: ${COLORS.join(', ')}.\n` +
  '- [[keep 1: ...]] stands for something that text cannot show (database, image, mention). Leave each one in, and move it if you like.';

const bad = (message: string): never => {
  throw new DrimeError('BAD_INPUT', message);
};
const color = (value: string) => (value === 'default' || COLORS.includes(value) ? value : bad(`Unknown colour "${value}". Use: ${COLORS.join(', ')}`));
// Drime sends empty objects as [].
const propsOf = (block: Block): Record<string, any> => (Array.isArray(block.props) ? {} : (block.props ?? {}));
const contentOf = (block: Block): Inline[] => (typeof block.content === 'string' ? [{ type: 'text', text: block.content }] : Array.isArray(block.content) ? block.content : []);
const childrenOf = (block: Block): Block[] => block.children ?? [];
export const plain = (items: Inline[]): string => items.map((item) => item.text ?? (Array.isArray(item.content) ? plain(item.content) : (item.props?.label ?? ''))).join('');

// ---------- blocks to text

const DEFAULTS = new Set<unknown>([undefined, null, '', 'default', 'left', false]);
const styleKey = (styles: Styles | undefined) => JSON.stringify(Object.entries(styles ?? {}).filter(([, value]) => !DEFAULTS.has(value)).sort());

const ATTRS = /(?<!\\) ?\{((?:(?:color|bg|align)=[a-z]+ ?)+)\}$/;
function attrs(props: Record<string, any>, names = { color: 'textColor', bg: 'backgroundColor', align: 'textAlignment' }): string {
  const found = Object.entries(names).filter(([, prop]) => props[prop] && !['default', 'left'].includes(props[prop])).map(([name, prop]) => `${name}=${props[prop]}`);
  return found.length ? ` {${found.join(' ')}}` : '';
}
const CALLOUT_ATTRS = { color: 'fgColor', bg: 'bgColor', align: 'none' };
const escape = (text: string) =>
  text.replace(/[\\`*_~[\]<>|&{]|^!|!$/g, '\\$&')
    // Plain addresses would come back as links.
    .replace(/(https?|ftp)(:)(?=\/\/)|(www)(\.)|()(@)/gi, (_all, a = '', b = '', c = '', d = '', _e = '', f = '') => `${a}${b && `\\${b}`}${c}${d && `\\${d}`}${f && `\\${f}`}`)
    .replaceAll('\n', '<br>');
/** A line of text that would otherwise start a list, heading or container. */
const lineStart = (text: string) => text.replace(/^(\s*)([#+=-]|:::)/, '$1\\$2').replace(/^(\s*\d+)([.)])/, '$1\\$2');

/** Neighbours with the same look become one piece: `a``b` is not two pieces of code. */
function joined(items: Inline[]): Inline[] {
  const out: Inline[] = [];
  for (const item of items) {
    const last = out.at(-1);
    if (item.type === 'text' && last?.type === 'text' && styleKey(last.styles) === styleKey(item.styles)) out[out.length - 1] = { ...last, text: last.text + item.text };
    else out.push(item);
  }
  return out;
}

function inlineText(all: Inline[], keep: Inline[]): string {
  const items = joined(all);
  let out = '';
  items.forEach((item, index) => {
    if (item.type === 'link') out += `[${inlineText(contentOf(item), keep)}](${/[\s()]/.test(item.href) ? `<${item.href}>` : item.href})`;
    else if (item.type !== 'text') out += placeholder(item, keep);
    else {
      const { bold, italic, strike, underline, code, textColor, backgroundColor } = (item.styles ?? {}) as Record<string, any>;
      const [, before = '', core = '', after = ''] = item.text.match(/^(\s*)([^]*?)(\s*)$/)!;
      if (!core) return void (out += escape(item.text));
      // Markdown stars only work next to spaces and punctuation.
      const open = /(^|[\s(]|<br>)$/.test(out + before);
      const next = after || plain(items.slice(index + 1, index + 2));
      const stars = open && (next === '' || /^[\s.,;:!?)]/.test(next));
      let text = code && !out.endsWith('`') && !/[`\n|]|\[\[/.test(core) ? `\`${core}\`` : code ? `<code>${escape(core)}</code>` : escape(core);
      if (underline) text = `<u>${text}</u>`;
      if (strike) text = `<s>${text}</s>`;
      if (italic) text = `<i>${text}</i>`;
      if (bold) text = stars ? `**${text}**` : `<b>${text}</b>`;
      const colors = [textColor && textColor !== 'default' && `color="${textColor}"`, backgroundColor && backgroundColor !== 'default' && `bg="${backgroundColor}"`].filter(Boolean);
      out += escape(before) + (colors.length ? `<span ${colors.join(' ')}>${text}</span>` : text) + escape(after);
    }
  });
  return out;
}

function placeholder(item: Block, keep: Block[]): string {
  const label = [item.type, item.props?.label ?? item.props?.name ?? item.props?.caption ?? plain(contentOf(item))].filter(Boolean).join(' ');
  return `[[keep ${keep.push(item)}: ${label.replace(/[^\p{L}\p{N} .,-]/gu, ' ').slice(0, 60).trim()}]]`;
}

const indent = (text: string, by: string) => text.replace(/\n(?=(\n|$)?)/g, (_line, empty) => `\n${empty === undefined ? by : by.trimEnd()}`);
const container = (head: string, body: string) => `::: ${head}\n${body ? `${body}\n` : ''}:::`;

function tableText(block: Block, keep: Block[]): string | undefined {
  const { rows = [], headerRows = 0, headerCols = 0 } = block.content ?? {};
  const cells = rows.map((row: Block) => row.cells.map((cell: any) => (Array.isArray(cell) || typeof cell === 'string' ? { content: cell } : cell)));
  if (headerRows > 1 || headerCols || cells.flat().some((cell: Block) => propsOf(cell).colspan > 1 || propsOf(cell).rowspan > 1)) return undefined;
  const line = (row: Block[]) => `| ${row.map((cell) => inlineText(contentOf(cell), keep) + attrs(propsOf(cell))).join(' | ')} |`;
  const width = cells[0]?.length ?? 1;
  if (headerRows && !cells[0]?.some((cell: Block) => plain(contentOf(cell)).trim())) cells[0][0] = { ...cells[0][0], content: [{ type: 'text', text: '\n' }] };
  const body = cells.map(line);
  // Markdown tables always have a header; an empty one stands for none.
  if (!headerRows) body.unshift(`|${'  |'.repeat(width)}`);
  body.splice(1, 0, `|${'---|'.repeat(width)}`);
  return body.join('\n');
}

function blockText(block: Block, keep: Block[], number: number): string {
  const props = propsOf(block);
  const children = childrenOf(block);
  // Spaces at the start would turn text into code; <br> stands for an empty line.
  const inline = () => inlineText(contentOf(block), keep).trimStart() || '<br>';
  const below = () => blocksText(children, keep);
  /** In a box the first paragraphs are its own text, so paragraphs below it have to be marked. */
  const boxed = () => (children.length ? `\n\n${children[0]!.type === 'paragraph' ? container('children', below()) : below()}` : '');
  const nested = (text: string) => (children.length ? `${text}\n\n${container('children', below())}` : text);
  switch (block.type) {
    case 'paragraph': {
      const text = lineStart(inline());
      return nested(text === '<br>' ? text : text + attrs(props));
    }
    case 'heading': {
      // A # at the end would be taken for the closing mark of the heading.
      const text = `${'#'.repeat(props.level ?? 1)} ${inline().replace(/#(\s*)$/, '\\#$1')}${attrs(props)}`;
      return props.isToggleable ? container(`toggle ${text}`, below()) : nested(text);
    }
    case 'toggleListItem': return container(`toggle ${lineStart(inline())}${attrs(props)}`, below());
    case 'bulletListItem': case 'checkListItem': case 'numberedListItem': {
      const mark = block.type === 'numberedListItem' ? `${number}. ` : block.type === 'checkListItem' && props.checked ? '- [x] ' : LISTS[block.type]!;
      const by = ' '.repeat(block.type === 'numberedListItem' ? mark.length : 2);
const text = lineStart(inline()) + attrs(props);
      const under = below();
      // Only a list may follow without an empty line, and nothing may after <br>.
      return `${mark}${text}${under ? `${under.startsWith('- ') && !text.startsWith('<br>') ? '\n' : '\n\n'}${by}${indent(under, by)}` : ''}`;
    }
    case 'quote': return `> ${indent(`${lineStart(inline())}${attrs(props)}${boxed()}`, '> ')}`;
    case 'callout': {
      const head = `[!${String(props.variant ?? 'info').toUpperCase()}]${props.emoji ? ` ${props.emoji}` : ''}${attrs(props, CALLOUT_ATTRS)}`;
      return `> ${indent(`${head}\n${lineStart(inline())}${boxed()}`, '> ')}`;
    }
    case 'divider': return '---';
    case 'tableOfContents': return '[[toc]]';
    case 'codeBlock': {
      const text = plain(contentOf(block));
      const fence = '`'.repeat(Math.max(3, ...[...text.matchAll(/`+/g)].map(([run]) => run.length + 1)));
      return `${fence}${props.language ?? ''}\n${text}\n${fence}`;
    }
    case 'table': return tableText(block, keep) ?? placeholder(block, keep);
    case 'columnList':
      return container('columns', children.map((column) => container(`column${(propsOf(column).ratio ?? 1) === 1 ? '' : ` ${propsOf(column).ratio}`}`, blocksText(childrenOf(column), keep))).join('\n'));
    default: return placeholder(block, keep);
  }
}

function blocksText(blocks: Block[], keep: Block[]): string {
  let out = '';
  let number = 0;
  blocks.forEach((block, index) => {
    const before = blocks[index - 1];
    number = block.type !== 'numberedListItem' ? 0 : before?.type === 'numberedListItem' ? number + 1 : (propsOf(block).start ?? 1);
    const tight = before && before.type in LISTS && block.type in LISTS && (before.type === 'numberedListItem') === (block.type === 'numberedListItem');
    out += (index === 0 ? '' : tight ? '\n' : '\n\n') + blockText(block, keep, number);
  });
  return out;
}

export interface PageText {
  markdown: string;
  /** What the [[keep n]] marks stand for, in order. */
  keep: Block[];
  /** false when some layout cannot be written as text and would change by saving it unchanged. */
  exact: boolean;
}
export function toMarkdown(blocks: Block[]): PageText {
  const keep: Block[] = [];
  const markdown = blocksText(blocks, keep);
  let exact = false;
  try {
    exact = same(fromMarkdown(markdown, keep), blocks);
  } catch (error) {
    if (!(error instanceof DrimeError)) throw error;
  }
  return { markdown, keep, exact };
}

// ---------- text to blocks

interface Reader {
  keep: Block[];
  used: number[];
}
const OPTIONS = { gfm: true, breaks: true };
const KEEP = /\[\[keep (\d+)[^\]]*\]\]/;

function kept(reader: Reader, number: string): Block {
  reader.used.push(Number(number));
  return reader.keep[Number(number) - 1] ?? bad(`[[keep ${number}]] is not on this page`);
}

function takeAttrs(source: string, names: Record<string, string> = { color: 'textColor', bg: 'backgroundColor', align: 'textAlignment' }): { source: string; props: Record<string, string> } {
  const found = source.trimEnd().match(ATTRS);
  if (!found) return { source, props: {} };
  const props = Object.fromEntries(found[1]!.trim().split(/ +/).map((pair) => {
    const [name, value] = pair.split('=') as [string, string];
    if (name === 'align' && !['left', 'center', 'right', 'justify'].includes(value)) bad(`Unknown alignment "${value}"`);
    return [names[name]!, name === 'align' ? value : color(value)];
  }));
  return { source: source.trimEnd().slice(0, found.index), props };
}

function readInline(source: string, reader: Reader): Inline[] {
  const out: Inline[] = [];
  const push = (text: string, styles: Styles) => text && out.push({ type: 'text', text, styles: { ...styles } });
  const walk = (tokens: Token[], base: Styles, target: (text: string, styles: Styles) => void) => {
    const stack: Array<{ tag: string; styles: Styles }> = [];
    for (const token of tokens) {
      const styles: Styles = Object.assign({}, base, ...stack.map((open) => open.styles));
      if (token.type === 'strong') walk(token.tokens!, { ...styles, bold: true }, target);
      else if (token.type === 'em') walk(token.tokens!, { ...styles, italic: true }, target);
      else if (token.type === 'del') walk(token.tokens!, { ...styles, strike: true }, target);
      else if (token.type === 'codespan') target(token.text, { ...styles, code: true });
      else if (token.type === 'br') target('\n', styles);
      else if (token.type === 'checkbox') continue;
      else if (token.type === 'link') {
        if (!/^(https?:|mailto:|tel:|\/|#)/i.test(token.href)) bad(`This link address is not allowed: ${token.href}`);
        const content: Inline[] = [];
        walk(token.tokens!, styles, (text, own) => content.push({ type: 'text', text, styles: { ...own } }));
        out.push({ type: 'link', href: token.href, content });
      } else if (token.type === 'image') bad('An image needs a line of its own');
      else if (token.type === 'html') {
        const [, closing, tag, rest] = token.raw.match(/^<(\/?)(b|strong|i|em|s|del|u|code|span|br)\b([^>]*)>$/i) ?? [];
        if (!tag) target(token.raw, styles);
        else if (/^br$/i.test(tag)) target('\n', styles);
        else if (closing) {
          const open = stack.findLastIndex((one) => one.tag.toLowerCase() === tag.toLowerCase());
          if (open >= 0) stack.splice(open, 1);
        }
        else {
          const style: Styles = { b: { bold: true }, strong: { bold: true }, i: { italic: true }, em: { italic: true }, s: { strike: true }, del: { strike: true }, u: { underline: true }, code: { code: true } }[tag.toLowerCase()] ?? {};
          const [text, back] = [rest!.match(/\bcolor="(\w+)"/)?.[1], rest!.match(/\bbg="(\w+)"/)?.[1]];
          stack.push({ tag, styles: { ...style, ...(text ? { textColor: color(text) } : {}), ...(back ? { backgroundColor: color(back) } : {}) } });
        }
      } else target('text' in token ? token.text : token.raw, styles);
    }
  };
  // Kept things are cut out first, so that nothing in their labels is read as Markdown.
  source.split(/(\[\[keep \d+[^\]]*\]\])/).forEach((part) => {
    const mark = part.match(KEEP);
    if (mark) out.push(kept(reader, mark[1]!));
    else if (part) {
      const edge = part.match(/^(\s*)[^]*?(\s*)$/)!;
      if (edge[1] && part !== source) push(edge[1], {});
      walk(new Lexer(OPTIONS).inlineTokens(part.trim()), {}, push);
      if (part.trim() && edge[2] && part !== source) push(edge[2], {});
    }
  });
  return out;
}

const withInline = (type: string, source: string, reader: Reader, extra: Block = {}): Block => {
  const { source: text, props } = takeAttrs(source);
  return { type, props: { ...props, ...extra }, content: /^\s*<br ?\/?>\s*$/i.test(text) ? [] : readInline(text, reader) };
};

/** The paragraphs at the start become the text of a box, the rest goes below it. */
function box(blocks: Block[]): { content: Inline[]; props: Block; children: Block[] } {
  const end = blocks.findIndex((block) => block.type !== 'paragraph');
  const lead = end === -1 ? blocks : blocks.slice(0, end);
  return {
    content: lead.flatMap((block, index) => (index === 0 ? block.content : [{ type: 'text', text: '\n', styles: {} }, ...block.content])),
    props: lead[0]?.props ?? {}, children: [...lead.flatMap(childrenOf), ...(end === -1 ? [] : blocks.slice(end))],
  };
}

function readQuote(source: string, reader: Reader): Block {
  const alert = source.match(/^\s*\[!(\w+)\][ \t]*(.*)\n?/);
  if (!alert) {
    const { content, props: { textAlignment: _align, ...props }, children } = box(readBlocks(source, reader));
    return { type: 'quote', props, content, children };
  }
  const variant = CALLOUTS[alert[1]!.toLowerCase()] ?? bad(`Unknown box "${alert[1]}". Use INFO, SUCCESS, WARNING, DANGER or TIP`);
  const { source: head, props } = takeAttrs(alert[2]!, CALLOUT_ATTRS);
  const emoji = head.match(/^((?:\p{Extended_Pictographic}|\p{Regional_Indicator}|[#*\d]\uFE0F?\u20E3)(?:\p{Extended_Pictographic}|\p{Emoji_Modifier}|\p{Regional_Indicator}|[\uFE0F\u200D])*)\s*/u);
  const { content, children } = box(readBlocks(`${head.slice(emoji?.[0].length ?? 0)}\n${source.slice(alert[0].length)}`, reader));
  delete props.none;
  return { type: 'callout', props: { variant, emoji: emoji?.[1] ?? '', ...props }, content, children };
}

function readList(list: Tokens.List, reader: Reader): Block[] {
  return list.items.map((item, index) => {
    const lead = item.tokens.find((token) => token.type !== 'checkbox');
    const lines = item.text.split('\n');
    let count = ['text', 'paragraph', 'html'].includes(lead?.type ?? '') ? lead!.raw.trimEnd().split('\n').length : 0;
    const inner = lines.slice(0, count).findIndex((line) => line.startsWith(':::'));
    if (inner !== -1) count = inner;
    const type = item.task ? 'checkListItem' : list.ordered ? 'numberedListItem' : 'bulletListItem';
    const extra = item.task ? { checked: item.checked === true } : list.ordered && index === 0 && list.start !== 1 ? { start: list.start } : {};
    return { ...withInline(type, lines.slice(0, count).join('\n'), reader, extra), children: readBlocks(lines.slice(count).join('\n'), reader) };
  });
}

function readTable(table: Tokens.Table, reader: Reader): Block {
  const cell = ({ text, align }: Tokens.TableCell) => {
    const { source, props } = takeAttrs(text);
    return { type: 'tableCell', props: { ...(align ? { textAlignment: align } : {}), ...props }, content: readInline(source, reader) };
  };
  const hasHeader = table.header.some(({ text }) => text.trim());
  const rows = [...(hasHeader ? [table.header] : []), ...table.rows].map((row) => ({ cells: row.map(cell) }));
  const widths = pageWidths(rows.map(({ cells }) => cells.map(({ content }) => plain(content))), hasHeader);
  return { type: 'table', content: { type: 'tableContent', columnWidths: widths, ...(hasHeader ? { headerRows: 1 } : {}), rows } };
}

function readPlain(source: string, reader: Reader): Block[] {
  return new Lexer(OPTIONS).lex(source).flatMap((token): Block[] => {
    switch (token.type) {
      case 'space': case 'def': return [];
      case 'heading': return [withInline('heading', token.text, reader, { level: token.depth })];
      case 'hr': return [{ type: 'divider' }];
      case 'code': return [{ type: 'codeBlock', props: { language: token.lang || 'text' }, content: [{ type: 'text', text: token.text, styles: {} }] }];
      case 'list': return readList(token as Tokens.List, reader);
      case 'table': return [readTable(token as Tokens.Table, reader)];
      case 'blockquote': return [readQuote(token.text, reader)];
      default: {
        const text = token.raw.trim();
        if (/^\[\[toc\]\]$/i.test(text)) return [{ type: 'tableOfContents' }];
        if (/^<br ?\/?>$/i.test(text)) return [{ type: 'paragraph', content: [] }];
        const only = text.match(/^\[\[keep (\d+)[^\]]*\]\]$/);
        // Mentions and dates live inside a paragraph; everything else is a block.
        if (only && !['mention', 'date'].includes(reader.keep[Number(only[1]) - 1]?.type)) return [kept(reader, only[1]!)];
        const image = token.type === 'paragraph' && token.tokens?.length === 1 && token.tokens[0]?.type === 'image' ? (token.tokens[0] as Tokens.Image) : undefined;
        if (image) return /^https:\/\//.test(image.href) ? [{ type: 'image', props: { url: image.href, name: image.text, caption: image.title ?? '' } }] : bad('An image needs an https address');
        return [withInline('paragraph', text, reader)];
      }
    }
  });
}

function readContainer(head: string, body: string, reader: Reader, before: Block | undefined): Block[] {
  const [, kind, rest = ''] = head.match(/^(\S+)\s*(.*)$/)!;
  if (kind === 'toggle') {
    const heading = rest.match(/^(#{1,6})\s+(.*)$/);
    const block = heading ? withInline('heading', heading[2]!, reader, { level: heading[1]!.length, isToggleable: true }) : withInline('toggleListItem', rest, reader);
    return [{ ...block, children: readBlocks(body, reader) }];
  }
  if (kind === 'columns') {
    const children = readBlocks(body, reader);
    if (children.length < 2 || children.some(({ type }) => type !== 'column')) bad('"::: columns" needs at least two "::: column" parts and nothing else');
    return [{ type: 'columnList', children }];
  }
  if (kind === 'column') {
    if (rest && !(Number(rest) > 0)) bad(`"::: column ${rest}": the width must be a number like 2`);
    const children = readBlocks(body, reader);
    return [{ type: 'column', props: { ratio: Number(rest) || 1 }, children: children.length ? children : [{ type: 'paragraph', content: [] }] }];
  }
  if (kind === 'children') {
    if (!before) return bad('"::: children" must follow another block');
    before.children = readBlocks(body, reader);
    return [];
  }
  return bad(`Unknown section "::: ${kind}". Use columns, column or toggle`);
}

function readBlocks(source: string, reader: Reader): Block[] {
  const blocks: Block[] = [];
  const lines = source.split('\n');
  let plainFrom = 0;
  let fence = '';
  /** Follows ``` blocks, in which ::: means nothing. */
  const inFence = (line: string) => {
    const mark = line.match(/^\s*(`{3,}|~{3,})/)?.[1] ?? '';
    if (!fence) fence = mark;
    else if (mark.startsWith(fence) && line.trim() === mark) fence = '';
    return fence !== '' || mark !== '';
  };
  for (let at = 0; at < lines.length; at++) {
    if (inFence(lines[at]!) || !lines[at]!.startsWith(':::')) continue;
    const head = lines[at]!.slice(3).trim();
    if (!head) bad('A ":::" without an open section');
    blocks.push(...readPlain(lines.slice(plainFrom, at).join('\n'), reader));
    let depth = 1;
    let end = at + 1;
    for (; end < lines.length; end++) {
      if (inFence(lines[end]!) || !lines[end]!.startsWith(':::')) continue;
      depth += lines[end]!.slice(3).trim() ? 1 : -1;
      if (depth === 0) break;
    }
    if (depth > 0) bad(`"::: ${head}" is never closed with ":::"`);
    blocks.push(...readContainer(head, lines.slice(at + 1, end).join('\n'), reader, blocks.at(-1)));
    at = end;
    plainFrom = end + 1;
  }
  return [...blocks, ...readPlain(lines.slice(plainFrom).join('\n'), reader)];
}

/** Throws BAD_INPUT for anything Drime could not show. `keep` comes from toMarkdown of the page that is being changed. */
export function fromMarkdown(markdown: string, keep: Block[] = [], dropKept = false): Block[] {
  const reader: Reader = { keep, used: [] };
  const blocks = readBlocks(markdown.replaceAll('\r\n', '\n'), reader);
  if (blocks.some(({ type }) => type === 'column')) bad('"::: column" belongs inside "::: columns"');
  const twice = reader.used.find((number, index) => reader.used.indexOf(number) !== index);
  if (twice) bad(`[[keep ${twice}]] is there twice`);
  const lost = keep.map((item, index) => ({ item, number: index + 1 })).filter(({ number }) => !reader.used.includes(number));
  if (lost.length && !dropKept) {
    bad(`These would be lost: ${lost.map(({ item, number }) => `[[keep ${number}]] (${item.type})`).join(', ')}. Put the marks back, or set dropKept: true if the user wants them gone`);
  }
  return blocks;
}

// ---------- comparing

function canonInline(items: Inline[]): unknown[] {
  const out: Inline[] = [];
  for (const item of items) {
    if (item.type === 'link') out.push({ type: 'link', href: item.href, content: canonInline(contentOf(item)) });
    else if (item.type !== 'text') out.push(item);
    else {
      const styles = styleKey(item.styles);
      // The style of a space cannot be seen, so spaces always belong to the text before them.
      const [, space, rest] = item.text.match(/^(\s*)([^]*)$/)!;
      for (const [text, style] of [[space, out.at(-1)?.styles ?? '[]'], [rest, styles]]) {
        const last = out.at(-1);
        if (last?.type === 'text' && last.styles === style) last.text += text;
        else if (text) out.push({ type: 'text', text, styles: style });
      }
    }
  }
  if (out[0]?.type === 'text') out[0].text = out[0].text.trimStart();
  if (out.at(-1)?.type === 'text') out.at(-1)!.text = out.at(-1)!.text.trimEnd();
  return out.filter((item) => item.type !== 'text' || item.text);
}
/** Without ids and default values. shortcut: widths of table columns are not compared and not kept; add them to the format when somebody misses them. */
export function canon(blocks: Block[]): unknown[] {
  return blocks.map((block) => {
    const props = Object.entries(propsOf(block)).filter(([key, value]) => !DEFAULTS.has(value) && !(['ratio', 'start'].includes(key) && value === 1) && !(key === 'language' && value === 'text')).sort();
    // How an empty line looks cannot be seen.
    if (block.type === 'paragraph' && !canonInline(contentOf(block)).length) return { type: 'paragraph', children: canon(childrenOf(block)) };
    const { rows, headerRows = 0, headerCols = 0 } = block.type === 'table' ? block.content : {};
    const content = rows
      ? { headerRows: headerRows ?? 0, headerCols: headerCols ?? 0, rows: rows.map((row: Block) => row.cells.map((cell: any) => {
          const full = Array.isArray(cell) || typeof cell === 'string' ? { content: cell } : cell;
          return { props: Object.entries(propsOf(full)).filter(([, value]) => !DEFAULTS.has(value) && value !== 1).sort(), content: canonInline(contentOf(full)) };
        })) }
      : canonInline(contentOf(block));
    return { type: block.type, props, content, children: canon(childrenOf(block)) };
  });
}
export const same = (a: Block[], b: Block[]): boolean => JSON.stringify(canon(a)) === JSON.stringify(canon(b));

/** All words a reader sees, for telling whether a new layout lost some. */
export function wordsIn(blocks: Block[]): string[] {
  const text = (block: Block): string =>
    [block.type === 'table' ? block.content.rows.flatMap((row: Block) => row.cells.map((cell: any) => plain(contentOf(Array.isArray(cell) ? { content: cell } : cell)))).join(' ') : plain(contentOf(block)), ...childrenOf(block).map(text)].join(' ');
  return blocks.map(text).join(' ').toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
}
