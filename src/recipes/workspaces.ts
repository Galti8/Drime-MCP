import type { DrimeClient } from '../http/client.ts';
import { readPrefs } from '../config/prefs.ts';
import { DrimeError } from '../http/errors.ts';
import { fold } from '../registry/search.ts';
import type { Params } from '../registry/types.ts';

export interface Workspace {
  id: number;
  name: string;
}

/** Every workspace of the user. Drime leaves the personal one (0) out of its list. */
export async function listWorkspaces(client: DrimeClient, signal?: AbortSignal): Promise<Workspace[]> {
  const { workspaces = [] } = (await client.request({ path: '/me/workspaces', signal })) as { workspaces?: Workspace[] };
  return [{ id: 0, name: 'personal' }, ...workspaces.map(({ id, name }) => ({ id, name }))];
}

export interface Chosen {
  id: number;
  from: 'params' | 'entry' | 'prefs' | 'default';
}

/**
 * Picks the workspace of a call. When an entry is named, its own workspace wins over the default:
 * Drime shows a folder of another workspace as empty instead of reporting an error (research/12).
 */
export async function chooseWorkspace(client: DrimeClient, params: Params, signal?: AbortSignal): Promise<Chosen> {
  if (typeof params.workspaceId === 'number') return { id: params.workspaceId, from: 'params' };
  const entry = params.entryId ?? (params.entryIds as number[] | undefined)?.[0] ?? params.file_id ?? params.folderId ?? params.parentId;
  if (typeof entry === 'number') {
    const { fileEntry } = (await client.request({ path: `/file-entries/${entry}/model`, signal })) as { fileEntry: { workspace_id?: number | null } };
    return { id: fileEntry.workspace_id ?? 0, from: 'entry' };
  }
  const preferred = readPrefs().workspaceId;
  return preferred === undefined ? { id: 0, from: 'default' } : { id: preferred, from: 'prefs' };
}

/** Drime answers a workspace that does not exist with empty lists, so it has to be checked here. */
export async function requireWorkspace(client: DrimeClient, { id, from }: Chosen, signal?: AbortSignal): Promise<void> {
  if (id === 0 || from === 'entry') return;
  const known = await listWorkspaces(client, signal);
  if (known.some((workspace) => workspace.id === id)) return;
  throw new DrimeError(
    'BAD_INPUT',
    `Workspace ${id}${from === 'prefs' ? ' (from the preference workspaceId)' : ''} does not exist or this token cannot see it. Available: ${known.map((workspace) => `${workspace.id} = ${workspace.name}`).join(', ')}`,
  );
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
  const all = await listWorkspaces(client, signal);
  const others = all.filter((workspace) => workspace.id !== searched);
  if (others.length === 0) return undefined;
  const here = all.find((workspace) => workspace.id === searched)?.name ?? searched;
  return (
    `No entry named like ${JSON.stringify(query)} is in workspace "${here}" (${searched}). Tell the user that and ask whether to look in the other workspaces: ` +
    `${others.map((workspace) => `${JSON.stringify(workspace.name)} (${workspace.id})`).join(', ')}. ` +
    'After a yes, run the same search with workspaceId set to each of them. Skip workspaces that the user already ruled out or that were already searched.'
  );
}
