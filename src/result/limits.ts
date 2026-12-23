import { readPrefs } from '../config/prefs.ts';
import type { DrimeClient } from '../http/client.ts';
import type { Params } from '../registry/types.ts';

type Item = Record<string, any>;
const ENTRY_KEYS = ['entryId', 'file', 'file_id', 'parentId', 'destinationId'];

/**
 * The workspaces that an operation of the registry changes something in; undefined when that cannot be told, and then a limit refuses it.
 * shortcut: Drime gives a file shared by somebody else without a workspace, so it counts as personal.
 */
export async function reaches(client: DrimeClient, op: string, params: Params, signal?: AbortSignal): Promise<number[] | undefined> {
  if (!readPrefs().writeWorkspaces) return undefined; // Nothing asks for it, so no requests are spent on it.
  if (op.startsWith('workspaces.')) return typeof params.id === 'number' ? [params.id] : undefined;
  const get = async (path: string) => (await client.request({ path, signal })) as Item;
  const entries = [...((params.entryIds as number[] | undefined) ?? []), ...ENTRY_KEYS.map((key) => params[key]), ...(op === 'comments.add' || op === 'comments.reply' ? [params.id] : [])].filter((id) => typeof id === 'number');
  const found = await Promise.all([
    ...[...new Set(entries)].map(async (id) => (await get(`/file-entries/${id}/model`)).fileEntry.workspace_id ?? 0),
    ...(params.noteId === undefined ? [] : [get(`/v1/notes/${encodeURIComponent(String(params.noteId))}`).then(({ note }) => note.workspace_id ?? 0)]),
    ...(params.tableId === undefined ? [] : [get(`/v1/note-databases/${encodeURIComponent(String(params.tableId))}`).then(({ database }) => database.workspace_id ?? 0)]),
  ]);
  if (typeof params.workspaceId === 'number') found.push(params.workspaceId);
  return found.length > 0 ? found : undefined;
}
