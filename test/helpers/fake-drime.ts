import type { TestContext } from 'node:test';
import { mockDrime } from './mock-drime.ts';

export interface FakeEntry {
  id: number;
  name: string;
  type: string;
  workspace_id: number;
  parent_id: number | null;
  deleted_at: string | null;
  file_hash: string | null;
  file_name: string;
  hash: string;
  file_size: number;
}

/** A small Drime that remembers changes and copies the oddities seen on the real one (docs/research/12). */
export async function fakeDrime(t: TestContext) {
  const entries = new Map<number, FakeEntry>();
  const deleted: number[] = [];
  const links = new Map<number, Record<string, unknown>>();
  const workspaces = [{ id: 7, name: 'Firma', members_count: 2 }, { id: 8, name: 'Archiwum', members_count: 1 }];
  /** Set to make the next write answer 520: 'before' or 'after' doing it. */
  const trouble: { next?: 'before' | 'after' } = {};
  let next = 100;
  const add = (name: string, parent_id: number | null, workspace_id = 0, type = 'text', id = next++) => {
    const entry = { id, name, type, workspace_id, parent_id, deleted_at: null, file_hash: null, file_name: `uuid-${id}`, hash: `h${id}`, file_size: 10 };
    entries.set(id, entry);
    return entry;
  };
  add('private.txt', null, 0, 'text', 1);
  add('Umowy', null, 7, 'folder', 20);
  add('Umowa najmu 2026.pdf', 20, 7, 'pdf', 21);

  const mock = await mockDrime(t, ({ method, url, body, headers }) => {
    const { pathname, searchParams } = new URL(url, 'http://x');
    const route = pathname.replace('/api/v1', '');
    const verb = (headers['x-http-method-override'] as string) ?? searchParams.get('_method') ?? method;
    const json = headers['content-type'] === 'application/json' ? JSON.parse(body) : {};
    const id = Number(route.match(/^\/file-entries\/(\d+)/)?.[1]);
    const missing = { status: 404, json: { message: 'No query results' } };
    const ok = { json: { status: 'success' } };
    const act = () => {
      if (route === '/users/me') return { json: { user: { id: 3, file_versioning_enabled: false } } };
      if (route === '/me/workspaces') return { json: { workspaces } };
      if (route === '/workspace_files') return { json: { files: 1, size: 10 } };
      if (route.startsWith('/workspace/') && verb === 'DELETE') {
        workspaces.splice(workspaces.findIndex((workspace) => route.endsWith(`/${workspace.id}`)), 1);
        return ok;
      }
      if (route === '/folders') return { json: { folder: add(json.name, json.parentId, Number(searchParams.get('workspaceId') ?? 0), 'folder') } };
      if (route === '/uploads') return { json: { fileEntry: add(body.match(/filename="([^"]+)"/)![1]!, Number(body.match(/name="parentId"\s+(\d+)/)![1])) } };
      if (route === '/drive/file-entries') {
        const inFolder = searchParams.get('folderId') ?? searchParams.get('parentIds');
        const search = searchParams.get('query');
        const here = [...entries.values()].filter(
          (entry) => entry.workspace_id === Number(searchParams.get('workspaceId') ?? 0) && Boolean(entry.deleted_at) === searchParams.has('deletedOnly'),
        );
        // The real search always finds something similar.
        const data = search ? here : here.filter((entry) => searchParams.has('deletedOnly') || String(entry.parent_id ?? '') === (inFolder ?? ''));
        return { json: { data, current_page: 1, last_page: 1, total: data.length } };
      }
      if (route === '/file-entries/delete') {
        if (json.entryIds.some((target: number) => !entries.has(target))) return { status: 422, json: { message: 'The selected entry ids is invalid.' } };
        for (const target of json.entryIds) {
          deleted.push(target);
          if (json.deleteForever) for (const entry of [...entries.values()]) (entry.id === target || entry.parent_id === target) && entries.delete(entry.id);
          else entries.get(target)!.deleted_at = 'now';
        }
        return ok;
      }
      if (route === '/file-entries/move') {
        for (const target of json.entryIds) entries.get(target)!.parent_id = json.destinationId;
        return ok;
      }
      if (route === '/s3/multipart/create') return { json: { key: 'k', uploadId: 'u' } };
      if (route === '/s3/multipart/abort') return ok;
      const entry = entries.get(id);
      if (!entry) return missing;
      if (route.endsWith('/shareable-link')) {
        if (method === 'POST' && verb === 'POST') links.set(id, { id: 1, allow_edit: false, allow_download: true, ...json });
        if (verb === 'DELETE') return links.delete(id), ok;
        return links.has(id) ? { json: { link: links.get(id) } } : missing;
      }
      if (route.endsWith('/verify-integrity')) {
        entry.file_hash = json.sha256.toLowerCase();
        return { json: { verified: true, serverHash: entry.file_hash } };
      }
      if (method === 'PUT') return { status: 520 };
      if (method === 'POST') entry.name = json.name;
      return { json: { fileEntry: entry } };
    };
    if (method === 'POST' && trouble.next) {
      const when = trouble.next;
      delete trouble.next;
      if (when === 'after') act();
      return { status: 520 };
    }
    return act();
  });
  return { ...mock, entries, deleted, links, workspaces, trouble };
}
