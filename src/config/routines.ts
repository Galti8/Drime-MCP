import { existsSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { DrimeError } from '../http/errors.ts';
import { fold } from '../registry/search.ts';
import { writeFileAtomic } from './atomic.ts';
import { dirs } from './dirs.ts';

/** The user's own way of doing something, kept as one Markdown file that can also be edited or shared by hand. */
export interface Routine {
  name: string;
  /** When to use it. */
  description: string;
  steps: string;
}

const NAME = /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,59}$/u;
const RESERVED = /^(con|prn|aux|nul|com\d|lpt\d)$/i; // Windows cannot have files with these names.
const folder = () => path.join(dirs().config, 'routines');
const fileOf = (name: string) => path.join(folder(), `${name}.md`);
const same = (a: string, b: string) => fold(a.normalize('NFC')).trim() === fold(b.normalize('NFC')).trim();

function parse(name: string, text: string): Routine {
  const plain = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const [, description, steps] = plain.match(/^---\ndescription: (.*)\n---\n([^]*)$/) ?? [];
  // A file written by hand may lack the head.
  return { name, description: description ?? '', steps: (steps ?? plain).trim() };
}

/** Read on every call, so changes from other sessions and from an editor apply at once. */
export function listRoutines(): Routine[] {
  if (!existsSync(folder())) return [];
  const names = readdirSync(folder()).filter((file) => file.endsWith('.md')).map((file) => file.slice(0, -3)).sort();
  return names.map((name) => parse(name, readFileSync(fileOf(name), 'utf8')));
}

export const findRoutine = (name: string): Routine | undefined => listRoutines().find((routine) => same(routine.name, name));

export function checkRoutineName(name: string): void {
  if (!NAME.test(name) || RESERVED.test(name)) throw new DrimeError('BAD_INPUT', 'The name of a routine has up to 60 letters, digits, spaces, "_" and "-"');
}

export const saveRoutine = ({ name, description, steps }: Routine): void => writeFileAtomic(fileOf(name), `---\ndescription: ${description}\n---\n${steps}\n`);
export const deleteRoutine = (name: string): void => rmSync(fileOf(name));
