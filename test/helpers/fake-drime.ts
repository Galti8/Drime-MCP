import type { TestContext } from 'node:test';
import { mockDrime } from './mock-drime.ts';

/** Only camelCase works on the real one, although its documentation says otherwise for POST. */
const linkSettings = (json: any, old: Record<string, any>) => ({
  password: json.password === undefined ? (old.password ?? null) : json.password,
  expires_at: json.expiresAt === undefined ? (old.expires_at ?? null) : json.expiresAt && `${json.expiresAt.slice(0, 19)}.000000Z`,
  allow_edit: json.allowEdit ?? old.allow_edit ?? false,
  allow_download: json.allowDownload ?? old.allow_download ?? true,
});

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
  path: string;
  content: string;
}

/** A small Drime that remembers changes and copies the oddities seen on the real one (docs/research/12). */
export async function fakeDrime(t: TestContext) {
  const entries = new Map<number, FakeEntry>();
  const deleted: number[] = [];
  const links = new Map<number, Record<string, unknown>>();
  const workspaces = [{ id: 7, name: 'Firma', members_count: 2 }, { id: 8, name: 'Archiwum', members_count: 1 }];
  /** Set to make the next write answer 520: 'before' or 'after' doing it. */
  const trouble: { next?: 'before' | 'after'; part?: number; hangPart?: number; shortDownload?: boolean; staleReads?: number; slowCopy?: boolean } = {};
  const stars = new Set<number>();
  const parts = new Map<number, string>();
  let next = 100;
  const add = (name: string, parent_id: number | null, workspace_id = 0, type = 'text', id = next++, content = '0123456789') => {
    const entry = { id, name, type, workspace_id, parent_id, deleted_at: null, file_hash: null, file_name: `uuid-${id}`, hash: `h${id}`, file_size: Buffer.byteLength(content), content,
      path: [parent_id && entries.get(parent_id)?.path, id].filter(Boolean).join('/') };
    entries.set(id, entry);
    return entry;
  };
  /** Like the real one: a file of the same name is replaced without a word. */
  const upload = (name: string, parent: number | null, workspace: number, content: string) => {
    for (const old of [...entries.values()]) if (old.name === name && old.parent_id === parent && old.workspace_id === workspace && !old.deleted_at) entries.delete(old.id);
    return add(name, parent, workspace, 'text', next++, content);
  };
  const removeTree = (id: number) => {
    entries.delete(id);
    for (const entry of [...entries.values()]) if (entry.parent_id === id) removeTree(entry.id);
  };
  add('private.txt', null, 0, 'text', 1);
  add('Umowy', null, 7, 'folder', 20);
  add('Umowa najmu 2026.pdf', 20, 7, 'pdf', 21);

  const mock = await mockDrime(t, ({ method, url, body, headers }) => {
    if (url.startsWith('/storage/')) {
      const number = Number(url.split('/').at(-1));
      if (trouble.hangPart === number) return { hang: true };
      if (trouble.part === number) return { status: 403 };
      parts.set(number, body);
      return { headers: { ETag: `"etag-${number}"` } };
    }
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
      if (route === '/uploads') return { json: { fileEntry: upload(body.match(/filename="([^"]+)"/)![1]!, Number(body.match(/name="parentId"\s+(\d+)/)?.[1] ?? 0) || null, Number(body.match(/name="workspaceId"\s+(\d+)/)?.[1] ?? 0),
        body.match(/name="file"[^]*?\r\n\r\n([^]*?)\r\n--/)![1]!) } };
      if (route === '/drive/file-entries') {
        const inFolder = searchParams.get('folderId') ?? searchParams.get('parentIds');
        const search = searchParams.get('query');
        const here = [...entries.values()].filter(
          (entry) => entry.workspace_id === Number(searchParams.get('workspaceId') ?? 0) && Boolean(entry.deleted_at) === searchParams.has('deletedOnly'),
        );
        if (searchParams.has('starredOnly')) return { json: { data: here.filter((entry) => stars.has(entry.id)), current_page: 1, last_page: 1 } };
        // The real search always finds something similar.
        const data = search ? here : here.filter((entry) => searchParams.has('deletedOnly') || String(entry.parent_id ?? '') === (inFolder ?? ''));
        return { json: { data, current_page: 1, last_page: 1, total: data.length } };
      }
      if (route === '/file-entries/delete') {
        if (json.entryIds.some((target: number) => !entries.has(target))) return { status: 422, json: { message: 'The selected entry ids is invalid.' } };
        for (const target of json.entryIds) {
          deleted.push(target);
          if (json.deleteForever) removeTree(target);
          else entries.get(target)!.deleted_at = 'now';
        }
        return ok;
      }
      if (route === '/file-entries/move') {
        // The real one believes the workspace in the address, not the one of the destination.
        const settleIn = (entry: FakeEntry) => {
          entry.workspace_id = Number(searchParams.get('workspaceId') ?? 0);
          entry.path = [entry.parent_id && entries.get(entry.parent_id)!.path, entry.id].filter(Boolean).join('/');
          for (const child of entries.values()) if (child.parent_id === entry.id) settleIn(child);
        };
        for (const target of json.entryIds) {
          entries.get(target)!.parent_id = json.destinationId;
          settleIn(entries.get(target)!);
        }
        return ok;
      }
      if (route === '/user/space-usage') return { json: { used: 1, available: 2 } };
      if (/^\/file-entries\/(un)?star$/.test(route)) {
        for (const target of json.entryIds) route.endsWith('/star') ? stars.add(target) : stars.delete(target);
        return ok;
      }
      if (route === '/file-entries/restore') {
        for (const target of json.entryIds) entries.get(target)!.deleted_at = null;
        return ok;
      }
      if (route === '/file-entries/duplicate') {
        const copy = (from: FakeEntry, parent: number | null): FakeEntry => {
          const taken = [...entries.values()].some((entry) => entry.parent_id === parent && entry.name === from.name);
          const made = add(taken ? `${from.name} (1)` : from.name, parent, Number(searchParams.get('workspaceId') ?? 0), from.type, next++, from.content);
          const content = () => [...entries.values()].forEach((child) => child.parent_id === from.id && copy(child, made.id));
          trouble.slowCopy ? setTimeout(content, 400) : content();
          return made;
        };
        return { json: { entries: json.entryIds.map((target: number) => copy(entries.get(target)!, json.destinationId)) } };
      }
      const folder = route.match(/^\/folders\/(\w+)\/(count|path)$/);
      if (folder?.[2] === 'count') return { json: { count: [...entries.values()].filter((entry) => entry.parent_id === Number(folder[1])).length } };
      if (folder) return { json: { path: entries.get(Number(folder[1]!.slice(1)))!.path.split('/').map((part) => entries.get(Number(part))) } };
      const archive = route.match(/^\/file-entries\/download\/h\d+$/);
      if (archive) return { text: `PK\x03\x04data${trouble.shortDownload ? '' : `PK\x05\x06${'\0'.repeat(4)}\x02\0\x02\0${'\0'.repeat(10)}`}` };
      if (route === '/s3/multipart/batch-sign-part-urls') {
        return { json: { urls: json.partNumbers.map((partNumber: number) => ({ partNumber, url: `http://${headers.host}/storage/${partNumber}` })) } };
      }
      if (route === '/s3/multipart/complete') return ok;
      if (route === '/s3/entries') {
        const content = [...parts].sort(([a], [b]) => a - b).map(([, part]) => part).join('');
        return { json: { fileEntry: upload(json.clientName, json.parentId, json.workspaceId, content) } };
      }
      if (route === '/s3/multipart/create') return { json: { key: 'uploads/one/the-uuid', uploadId: 'u' } };
      if (route === '/s3/multipart/abort') return ok;
      const entry = entries.get(id);
      if (!entry) return missing;
      if (route.endsWith('/shareable-link')) {
        if (method === 'POST' && verb === 'POST') links.set(id, { id: 1, hash: 'linkhash', ...linkSettings(json, {}) });
        if (verb === 'PUT') Object.assign(links.get(id)!, linkSettings(json, links.get(id)!));
        if (verb === 'DELETE') return links.delete(id), ok;
        return links.has(id) ? { json: { link: links.get(id) } } : missing;
      }
      if (route.endsWith('/verify-integrity')) {
        entry.file_hash = json.sha256.toLowerCase();
        return { json: { verified: true, serverHash: entry.file_hash } };
      }
      if (method === 'GET' && route === `/file-entries/${id}`) return { text: trouble.shortDownload ? entry.content.slice(1) : entry.content };
      if (method === 'PUT') return { status: 520 };
      if (route.endsWith('/model') && trouble.staleReads) {
        trouble.staleReads--;
        return { json: { fileEntry: { ...entry, name: 'old', parent_id: -1, deleted_at: null } } };
      }
      if (method === 'POST') entry.name = json.name;
      return { json: { fileEntry: entry } };
    };
    if (method === 'POST' && trouble.next && !url.includes('/s3/')) {
      const when = trouble.next;
      delete trouble.next;
      if (when === 'after') act();
      return { status: 520 };
    }
    return act();
  });
  return { ...mock, add, entries, deleted, links, workspaces, trouble };
}
