import { existsSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { DrimeError } from '../http/errors.ts';
import { checkLocalPath } from '../local/guard.ts';
import { writeFileAtomic } from './atomic.ts';
import { dirs } from './dirs.ts';

const drimePath = z
  .string()
  .regex(/^\/[^\\]*$/, 'A Drime folder starts with "/" and uses "/" between names')
  .refine((value) => !value.split('/').includes('..'), 'No ".." in Drime paths');
const localPath = z.string().refine((value) => path.isAbsolute(value), 'Give full local paths');

const KEYS = {
  downloadDir: localPath,
  uploadFolder: drimePath,
  workspaceId: z.number().int().nonnegative(),
  /** Ids; writing anywhere else is refused by the HTTP client itself. */
  writeWorkspaces: z.array(z.number().int().nonnegative()).min(1),
  onConflict: z.enum(['fail', 'skip', 'rename']),
  verify: z.enum(['basic', 'full']),
  journal: z.boolean(),
  localAccess: z.strictObject({
    mode: z.enum(['open', 'allowlist']).default('open'),
    allow: z.array(localPath).default([]),
    denyExtra: z.array(localPath).default([]),
  }),
};
const PLACE_NAME = /^[\p{L}\p{N}_-]+$/u;
const place = z.string().regex(/^(drime:\/|local:)/, 'A place is "drime:/Folder" or "local:<full path>"');

const prefsSchema = z.strictObject({
  version: z.literal(1),
  ...z.object(KEYS).partial().shape,
  places: z.record(z.string().regex(PLACE_NAME), place).optional(),
});
export type Prefs = z.infer<typeof prefsSchema>;

export const PREF_KEYS = [...Object.keys(KEYS), 'places.<name>'];
/** They widen the agent's reach or hide its traces, so a human has to approve them (ADR-0004 pt 3). */
export const needsHuman = (key: string): boolean => key === 'localAccess' || key === 'journal' || key === 'writeWorkspaces';

export const prefsFile = (): string => path.join(dirs().config, 'prefs.json');

const explain = (error: z.ZodError) => error.issues.map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(': ')).join('; ');

/** Read on every call, so changes from the terminal and other sessions apply at once. */
export function readPrefs(): Prefs {
  if (!existsSync(prefsFile())) return { version: 1 };
  let json: unknown;
  try {
    json = JSON.parse(readFileSync(prefsFile(), 'utf8').replace(/^\uFEFF/, '')); // PowerShell and older editors put a mark in front.
  } catch {
    throw new DrimeError('PREFS_BROKEN', `${prefsFile()} is not readable JSON`);
  }
  const parsed = prefsSchema.safeParse(json);
  if (!parsed.success) throw new DrimeError('PREFS_BROKEN', `${prefsFile()}: ${explain(parsed.error)}`);
  return parsed.data;
}

function placeName(key: string): string | undefined {
  const name = key.startsWith('places.') ? key.slice('places.'.length) : undefined;
  if (name === undefined && !Object.hasOwn(KEYS, key)) {
    throw new DrimeError('BAD_INPUT', `Unknown preference "${key}". Known: ${PREF_KEYS.join(', ')}`);
  }
  if (name !== undefined && (!PLACE_NAME.test(name) || name === '__proto__')) {
    throw new DrimeError('BAD_INPUT', 'Place names use letters, digits, "_" and "-"');
  }
  return name;
}

function checkFolder(folder: string, prefs: Prefs): void {
  const real = checkLocalPath(folder, 'write', prefs.localAccess);
  if (!statSync(real, { throwIfNoEntry: false })?.isDirectory()) throw new DrimeError('BAD_INPUT', `Not an existing folder: ${folder}`);
}

/** Validates without saving, so a question to the user is only asked about a value that can be saved. */
export function checkPref(key: string, value: unknown): Prefs {
  const name = placeName(key);
  const schema: z.ZodType = name === undefined ? KEYS[key as keyof typeof KEYS] : place;
  const parsed = schema.safeParse(value);
  if (!parsed.success) throw new DrimeError('BAD_INPUT', `${key}: ${explain(parsed.error)}`);
  const prefs = readPrefs();
  if (key === 'downloadDir') checkFolder(parsed.data as string, prefs);
  if (name === undefined) return { ...prefs, [key]: parsed.data };
  const target = parsed.data as string;
  if (target.startsWith('local:')) checkFolder(target.slice('local:'.length), prefs);
  else {
    const folder = drimePath.safeParse(target.slice('drime:'.length));
    if (!folder.success) throw new DrimeError('BAD_INPUT', `${key}: ${explain(folder.error)}`);
  }
  return { ...prefs, places: { ...prefs.places, [name]: target } };
}

/** Stops a change outside the workspaces that the user allowed. An unknown place is refused too, so a forgotten check cannot open a gap. */
export function allowWrite(into: number[] | undefined): void {
  const allowed = readPrefs().writeWorkspaces;
  if (!allowed || (into?.length && into.every((id) => allowed.includes(id)))) return;
  throw new DrimeError('WORKSPACE_LOCKED', `${into?.length ? 'This change is in a workspace that the user did not allow' : 'It cannot be told which workspace this changes, and the user allowed only some'}. Nothing was sent`);
}

// shortcut: two sessions saving at the same moment keep only the last change, add a lock if that ever matters.
const save = (prefs: Prefs): Prefs => {
  writeFileAtomic(prefsFile(), `${JSON.stringify(prefs, null, 2)}\n`);
  return prefs;
};

export const setPref = (key: string, value: unknown): Prefs => save(checkPref(key, value));

export function unsetPref(key: string): Prefs {
  const name = placeName(key);
  const prefs = readPrefs();
  if (name === undefined) delete prefs[key as keyof typeof KEYS];
  else if (prefs.places) delete prefs.places[name];
  return save(prefs);
}
