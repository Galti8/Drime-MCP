import type { DrimeClient } from '../http/client.ts';
import { readPrefs } from '../config/prefs.ts';
import { DrimeError } from '../http/errors.ts';
import { fold } from '../registry/search.ts';
import type { Params } from '../registry/types.ts';

export interface Workspace {
  id: number;
  name: string;
}

const FRESH_MS = 60_000;
const memory = new WeakMap<DrimeClient, { at: number; list: Workspace[] }>();

/** Every workspace of the user, asked now. Drime leaves the personal one (0) out of its list. */
export async function listWorkspaces(client: DrimeClient, signal?: AbortSignal): Promise<Workspace[]> {
  const { workspaces = [] } = (await client.request({ path: '/me/workspaces', signal })) as { workspaces?: Workspace[] };
  const list = [{ id: 0, name: 'personal' }, ...workspaces.map(({ id, name }) => ({ id, name }))];
  memory.set(client, { at: Date.now(), list });
  return list;
}

/** The list of the last minute; asked again when the wanted workspace is not in it, so that a new one is never denied. */
async function remembered(client: DrimeClient, signal?: AbortSignal, wanted: (workspace: Workspace) => boolean = () => true): Promise<Workspace[]> {
  const known = memory.get(client);
  return known && Date.now() - known.at <= FRESH_MS && known.list.some(wanted) ? known.list : listWorkspaces(client, signal);
}

/** After this server creates, renames or deletes a workspace. */
export function forgetWorkspaces(client: DrimeClient): void {
  memory.delete(client);
}

/** What people call it. */
export async function workspaceName(client: DrimeClient, id: number, signal?: AbortSignal): Promise<string> {
  const list = await remembered(client, signal, (workspace) => workspace.id === id);
  return list.find((workspace) => workspace.id === id)?.name ?? 'unknown workspace';
}

/** The number Drime needs, from the name a person uses. */
export async function findWorkspace(client: DrimeClient, wanted: string | number | undefined, signal?: AbortSignal): Promise<number | undefined> {
  if (typeof wanted !== 'string') return wanted;
  const named = ({ name }: Workspace) => fold(name) === fold(wanted.trim());
  const all = await remembered(client, signal, named);
  const matches = all.filter(named);
  if (matches.length > 1) throw new DrimeError('AMBIGUOUS', `${matches.length} workspaces are called "${wanted}"`, undefined, matches);
  if (matches[0]) return matches[0].id;
  if (/^\d+$/.test(wanted)) return Number(wanted);
  throw new DrimeError('BAD_INPUT', `There is no workspace "${wanted}". Available: ${all.map(({ name }) => name).join(', ')}`);
}

export interface Chosen {
  id: number;
  from: 'params' | 'entry' | 'prefs' | 'default';
}

async function ofEntry(client: DrimeClient, entry: number, signal?: AbortSignal): Promise<Chosen> {
  const { fileEntry } = (await client.request({ path: `/file-entries/${entry}/model`, signal })) as { fileEntry: { workspace_id?: number | null } };
  return { id: fileEntry.workspace_id ?? 0, from: 'entry' };
}

/**
 * Picks the workspace of a call. When an entry is named, its own workspace wins over the default:
 * Drime shows a folder of another workspace as empty instead of reporting an error (research/12).
 */
export async function chooseWorkspace(client: DrimeClient, params: Params, signal?: AbortSignal): Promise<Chosen> {
  // Moves and copies need the workspace of the destination: with any other Drime reports success and the entry vanishes from both (research/12).
  // The same holds for a folder to list or to put something into.
  const folder = params.destinationId ?? params.folderId ?? params.parentId;
  if (typeof folder === 'number') return ofEntry(client, folder, signal);
  if (typeof params.workspaceId === 'number') return { id: params.workspaceId, from: 'params' };
  const entry = params.entryId ?? (params.entryIds as number[] | undefined)?.[0] ?? params.file_id;
  if (typeof entry === 'number') return ofEntry(client, entry, signal);
  const preferred = readPrefs().workspaceId;
  return preferred === undefined ? { id: 0, from: 'default' } : { id: preferred, from: 'prefs' };
}

/** Drime answers a workspace that does not exist with empty lists, so it has to be checked here. */
export async function requireWorkspace(client: DrimeClient, { id, from }: Chosen, signal?: AbortSignal): Promise<void> {
  if (id === 0 || from === 'entry') return;
  const known = await remembered(client, signal, (workspace) => workspace.id === id);
  if (known.some((workspace) => workspace.id === id)) return;
  const error = new DrimeError(
    'BAD_INPUT',
    `The ${from === 'prefs' ? 'preferred workspace (workspaceId)' : 'asked workspace'} does not exist or this token cannot see it. Available: ${known.map(({ name }) => name).join(', ')}`,
  );
  if (from === 'prefs') error.next = 'Tell the user that the saved default workspace is gone. drime_prefs action "unset", key "workspaceId" goes back to the personal one, or name a workspace in the call.';
  throw error;
}

/** Does any of these entries have all the searched words in its name? Drime's search is approximate and always finds something. */
export function hasNameMatch(items: unknown[], query: string): boolean {
  const words = fold(query).split(/\s+/).filter(Boolean);
  return items.some((item) => {
    const name = fold(String((item as { name?: unknown }).name ?? ''));
    return words.every((word) => name.includes(word));
  });
}

/** What the model should do when a file is not in the searched workspace: ask, never search the rest on its own. */
export async function askAboutOthers(client: DrimeClient, searched: number, query: string, signal?: AbortSignal): Promise<string | undefined> {
  const all = await remembered(client, signal);
  const others = all.filter((workspace) => workspace.id !== searched);
  if (others.length === 0) return undefined;
  const here = all.find((workspace) => workspace.id === searched)?.name ?? searched;
  return (
    `No entry named like ${JSON.stringify(query)} is in workspace "${here}". Tell the user that and ask whether to look in the other workspaces: ` +
    `${others.map((workspace) => JSON.stringify(workspace.name)).join(', ')}. ` +
    'After a yes, make the same call with each of these names as the workspace.'
    + '  Skip workspaces that the user already ruled out or that were already searched.'
  );
}
