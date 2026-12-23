import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DrimeError } from '../http/errors.ts';
import { fold } from '../registry/search.ts';
import { writeFileAtomic } from './atomic.ts';
import { dirs } from './dirs.ts';

/** One saved text of the user: a Markdown file with a few "key: value" lines on top, so it can also be edited or shared by hand. */
export interface Entry {
  name: string;
  head: Record<string, string>;
  text: string;
}
export type Kind = 'skills' | 'workflows';

const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i; // Windows cannot have files with these names.
const folder = (kind: Kind) => path.join(dirs().config, kind);
const fileOf = (kind: Kind, name: string) => path.join(folder(kind), `${name}.md`);
export const same = (a: string, b: string) => fold(a.normalize('NFC')).trim() === fold(b.normalize('NFC')).trim();

export function parse(name: string, file: string): Entry {
  const plain = file.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const lines = plain.split('\n');
  // The head ends at the first "---"; a file written by hand may lack it, or have empty lines and capitals in it.
  const end = lines[0]?.trim() === '---' ? lines.findIndex((line, index) => index > 0 && line.trim() === '---') : -1;
  if (end === -1) return { name, head: {}, text: plain.trim() };
  const pairs = lines.slice(1, end).flatMap((line) => (line.includes(':') ? [[line.slice(0, line.indexOf(':')).trim().toLowerCase(), line.slice(line.indexOf(':') + 1).trim()]] : []));
  return { name, head: Object.fromEntries(pairs), text: lines.slice(end + 1).join('\n').trim() };
}

/** Read on every call, so changes from other sessions and from an editor apply at once. */
export function listEntries(kind: Kind): Entry[] {
  if (!existsSync(folder(kind))) return [];
  const names = readdirSync(folder(kind), { withFileTypes: true }).filter((file) => !file.isDirectory() && file.name.endsWith('.md')).map((file) => file.name.slice(0, -3)).sort();
  return names.map((name) => parse(name, readFileSync(fileOf(kind, name), 'utf8')));
}

export const findEntry = (kind: Kind, name: string): Entry | undefined => listEntries(kind).find((entry) => same(entry.name, name));

export function checkEntryName(name: string): void {
  if (!NAME.test(name) || RESERVED.test(name)) throw new DrimeError('BAD_INPUT', 'The name has up to 60 letters, digits, spaces, "_" and "-"');
}

export const saveEntry = (kind: Kind, { name, head, text }: Entry): void =>
  writeFileAtomic(fileOf(kind, name), `---\n${Object.entries(head).map(([key, value]) => `${key}: ${value}\n`).join('')}---\n${text}\n`);
export const deleteEntry = (kind: Kind, name: string): void => rmSync(fileOf(kind, name));

/** The documentation and the ready-made examples that come with the server; the same folder from src and from dist. */
const GUIDE = fileURLToPath(new URL('../../guide/', import.meta.url));
export const guideText = (topic: string): string => readFileSync(path.join(GUIDE, `${topic}.md`), 'utf8').trim();

const blanksIn = (text: string) => [...new Set([...text.matchAll(/\{\{([a-z]+)\}\}/g)].map(([, key]) => key!))];

export function listTemplates(kind: Kind): Array<{ name: string; description: string; fill: string[] }> {
  const names = readdirSync(path.join(GUIDE, 'templates', kind)).map((file) => file.slice(0, -3)).sort();
  return names.map((name) => {
    const text = guideText(`templates/${kind}/${name}`);
    return { name, description: parse(name, text).head.description ?? '', fill: blanksIn(text) };
  });
}

/** An example with its blanks filled in. A forgotten blank would later be read by an agent as a real name. */
export function fromTemplate(kind: Kind, template: string, fill: Record<string, string>): Entry {
  const known = listTemplates(kind).find(({ name }) => name === template);
  if (!known) throw new DrimeError('BAD_INPUT', `There is no template "${template}". There are: ${listTemplates(kind).map(({ name }) => name).join(', ')}`);
  const missing = known.fill.filter((key) => !fill[key]?.trim());
  const unknown = Object.keys(fill).filter((key) => !known.fill.includes(key));
  if (missing.length || unknown.length) throw new DrimeError('BAD_INPUT', `The template "${template}" has these blanks: ${known.fill.join(', ')}. ${missing.length ? `Missing: ${missing.join(', ')}` : `Unknown: ${unknown.join(', ')}`}`);
  return parse(template, guideText(`templates/${kind}/${template}`).replace(/\{\{([a-z]+)\}\}/g, (_match, key: string) => fill[key]!.replace(/\s+/g, ' ').trim()));
}
