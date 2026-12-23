import { readPrefs } from '../config/prefs.ts';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { listAll } from '../http/paginate.ts';
import { fold } from '../registry/search.ts';
import { askAboutOthers, chooseWorkspace, requireWorkspace, workspaceName } from './workspaces.ts';

export type Entry = Record<string, any>;
/** How tools name an entry: an id, "/Folder/file.txt" or "@place/file.txt". */
export type Ref = string | number;

/** A found entry; the main folder of a workspace has no entry and id null. */
export interface Found {
  id: number | null;
  workspaceId: number;
  isFolder: boolean;
  entry?: Entry;
}

const nfc = (name: string) => name.normalize('NFC');

export const getEntry = async (client: DrimeClient, id: number, signal?: AbortSignal): Promise<Entry> =>
  ((await client.request({ path: `/file-entries/${id}/model`, signal })) as { fileEntry: Entry }).fileEntry;

export async function listFolder(client: DrimeClient, folder: Pick<Found, 'id' | 'workspaceId'>, signal?: AbortSignal, foldersOnly = false) {
  const { items, truncated } = await listAll(
    (page) =>
      client.request({
        path: '/drive/file-entries',
        query: { workspaceId: folder.workspaceId, folderId: folder.id ?? undefined, type: foldersOnly ? 'folder' : undefined, perPage: 200, page },
        signal,
      }),
    20_000,
  );
  return { items: items as Entry[], truncated };
}

/** Names from the main folder down to this one. */
export async function pathNames(client: DrimeClient, folder: number | null, signal?: AbortSignal): Promise<string[]> {
  if (folder === null) return [];
  const { hash } = await getEntry(client, folder, signal);
  const { path } = (await client.request({ path: `/folders/${encodeURIComponent(hash)}/path`, signal })) as { path: Entry[] };
  return path.map(({ name }) => name);
}

/** An entry and the path of its folder below the asked one, "" for that folder itself. */
export interface Placed {
  entry: Entry;
  folder: string;
}
const MAX_FOLDERS = 100;

/** All files in a folder and its subfolders. `cut` when there was too much to look through. */
export async function filesBelow(client: DrimeClient, top: Pick<Found, 'id' | 'workspaceId'>, signal?: AbortSignal): Promise<{ files: Placed[]; cut: boolean }> {
  const files: Placed[] = [];
  const queue = [{ id: top.id, folder: '' }];
  let cut = false;
  for (const [index, { id, folder }] of queue.entries()) {
    if (index === MAX_FOLDERS) {
      cut = true;
      break;
    }
    const { items, truncated } = await listFolder(client, { id, workspaceId: top.workspaceId }, signal);
    cut ||= truncated;
    for (const entry of items) {
      if (entry.type === 'folder') queue.push({ id: entry.id, folder: folder ? `${folder}/${entry.name}` : entry.name });
      else files.push({ entry, folder });
    }
  }
  return { files, cut };
}

/** Replaces "@name" with the saved place; `kind` says which sort of place is expected. */
export function expandPlace(ref: string, kind: 'drime' | 'local'): string {
  if (!ref.startsWith('@')) return ref;
  const [name = '', ...rest] = ref.slice(1).split('/');
  const places = readPrefs().places ?? {};
  const place = Object.hasOwn(places, name) ? places[name]! : undefined;
  if (!place?.startsWith(`${kind}:`)) {
    const known = Object.entries(places).filter(([, target]) => target.startsWith(`${kind}:`)).map(([known]) => `@${known}`);
    throw new DrimeError('BAD_INPUT', `There is no ${kind} place "@${name}". Known: ${known.join(', ') || 'none'}`);
  }
  return [place.slice(kind.length + 1), ...rest].join('/');
}

export function splitPath(path: string): string[] {
  if (!path.startsWith('/')) throw new DrimeError('BAD_INPUT', `"${path}" is not a Drime path. Use an id, "/Folder/file.txt" or "@place"`);
  const names = path.split('/').filter((name) => name !== '' && name !== '.');
  if (names.includes('..')) throw new DrimeError('BAD_INPUT', 'No ".." in Drime paths');
  return names;
}

/** The workspace for a path: the one the user named, the preferred one, or the personal one. */
export async function pathWorkspace(client: DrimeClient, workspaceId?: number, signal?: AbortSignal): Promise<number> {
  return (await chooseWorkspace(client, { workspaceId }, signal)).id;
}

async function notFound(client: DrimeClient, workspaceId: number, names: string[], depth: number, siblings: Entry[], signal?: AbortSignal): Promise<DrimeError> {
  await requireWorkspace(client, { id: workspaceId, from: 'params' }, signal);
  const wanted = fold(names[depth]!);
  const similar = siblings.filter(({ name }) => fold(name).includes(wanted) || wanted.includes(fold(name))).slice(0, 5).map(({ name }) => name);
  const error = new DrimeError(
    'NOT_FOUND',
    `There is no "${names[depth]}" in ${depth === 0 ? 'the main folder' : `"/${names.slice(0, depth).join('/')}"`} of workspace "${await workspaceName(client, workspaceId, signal)}".${similar.length > 0 ? ` Similar names there: ${similar.join(', ')}` : ''}`,
  );
  error.next = await askAboutOthers(client, workspaceId, names.at(-1)!, signal);
  return error;
}

/** Listings seen by one call before its first change. Never keep it longer: checks for a change need fresh ones. */
export type Listings = Map<string, ReturnType<typeof listFolder>>;

// shortcut: every path is walked from the top (one listing per level); single calls share nothing, add a short cache if deep paths feel slow.
/** Follows the names from the main folder; stops early at the first missing one when `partial` is set. */
export async function walk(client: DrimeClient, names: string[], workspaceId: number, signal?: AbortSignal, partial = false, listings?: Listings): Promise<{ found: Found; missing: string[] }> {
  let found: Found = { id: null, workspaceId, isFolder: true };
  for (const [depth, name] of names.entries()) {
    const last = depth === names.length - 1;
    // When creating folders a file in the way has to be noticed too.
    const foldersOnly = !last && !partial;
    const key = `${workspaceId} ${found.id} ${foldersOnly}`;
    const listing = listings?.get(key) ?? listFolder(client, found, signal, foldersOnly);
    listings?.set(key, listing);
    const { items, truncated } = await listing;
    const matches = items.filter((item) => nfc(item.name) === nfc(name));
    if (matches.length > 1) {
      const candidates = matches.map(({ id, type, file_size, updated_at }) => ({ id, type, size: file_size, updatedAt: updated_at }));
      throw new DrimeError('AMBIGUOUS', `${matches.length} entries are called "${name}"`, undefined, candidates);
    }
    const entry = matches[0];
    if (!entry && partial) return { found, missing: names.slice(depth) };
    if (!entry && truncated) throw new DrimeError('BAD_INPUT', `The folder with "${name}" has over 20,000 entries, more than Drime lists. Use the id`);
    if (!entry) throw await notFound(client, workspaceId, names, depth, items, signal);
    if (!last && entry.type !== 'folder') throw new DrimeError('BAD_INPUT', `"${name}" is a file, not a folder`);
    found = { id: entry.id, workspaceId, isFolder: entry.type === 'folder', entry };
  }
  return { found, missing: [] };
}

/** Finds what the model named. An id is enough in every workspace; a path is looked up in one. */
export async function resolve(client: DrimeClient, ref: Ref, workspaceId?: number, signal?: AbortSignal, listings?: Listings): Promise<Found> {
  if (typeof ref === 'number' || /^\d+$/.test(ref)) {
    const entry = await getEntry(client, Number(ref), signal);
    return { id: entry.id, workspaceId: entry.workspace_id ?? 0, isFolder: entry.type === 'folder', entry };
  }
  const names = splitPath(expandPlace(ref, 'drime'));
  return (await walk(client, names, await pathWorkspace(client, workspaceId, signal), signal, false, listings)).found;
}

export async function resolveFolder(client: DrimeClient, ref: Ref, workspaceId?: number, signal?: AbortSignal): Promise<Found> {
  const found = await resolve(client, ref, workspaceId, signal);
  if (!found.isFolder) throw new DrimeError('BAD_INPUT', `${JSON.stringify(ref)} is a file, not a folder`);
  // Drime accepts an unknown workspace without an error.
  if (found.id === null) await requireWorkspace(client, { id: found.workspaceId, from: 'params' }, signal);
  if (found.entry?.deleted_at) throw new DrimeError('BAD_INPUT', `${JSON.stringify(ref)} is in the trash`);
  return found;
}

/**
 * The entry that already uses this name, whatever the case and accents: an upload would replace it without a word (research/12).
 * Too careful is fine here, it only leads to a question.
 */
export async function nameTaken(client: DrimeClient, folder: Found, name: string, signal?: AbortSignal, except?: number) {
  const { items, truncated } = await listFolder(client, folder, signal);
  if (truncated) throw new DrimeError('BAD_INPUT', 'This folder has over 20,000 entries, so a free name cannot be guaranteed. Use another folder');
  return { taken: items.find((item) => fold(item.name) === fold(name) && item.id !== except), names: new Set(items.map((item) => fold(item.name))) };
}
