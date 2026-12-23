import { randomUUID } from 'node:crypto';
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
  color?: string | null;
  tags?: { id: number; name: string }[];
  captured_at?: string;
  created_at?: string;
  video_metadata?: { duration: number; width?: number; height?: number };
  users?: { id: number; display_name: string; email: string; owns_entry: boolean }[];
}

/** A small Drime that remembers changes and copies the oddities seen on the real one (docs/research/12). */
export async function fakeDrime(t: TestContext) {
  const entries = new Map<number, FakeEntry>();
  const deleted: number[] = [];
  const links = new Map<number, Record<string, unknown>>();
  const workspaces = [{ id: 7, name: 'Firma', members_count: 2 }, { id: 8, name: 'Archiwum', members_count: 1 }];
  /** Set to make the next write answer 520: 'before' or 'after' doing it. */
  const trouble: { filmUnread?: number; next?: 'before' | 'after'; part?: number; hangPart?: number; shortDownload?: boolean; staleReads?: number; slowCopy?: boolean; pageLost?: boolean; keepsAccess?: boolean; pageUnread?: boolean; unreadAfter?: string; trackLost?: boolean; rowsUntil?: number; fieldsUntil?: number; personAfterError?: () => void; hangRows?: number; commentsUnread?: boolean; badWorkspaces?: boolean; readBackFails?: boolean } = {};
  const transcripts = new Map<number, object>();
  const stars = new Set<number>();
  const parts = new Map<number, string>();
  const tags = new Map<string, number>();
  const comments = new Map<number, any>();
  const pageComments = new Map<string, any[]>();
  const notes = new Map<string, any>();
  let clock = 0;
  const history = new Map<number, any[]>();
  const tracks = new Map<number, any[]>();
  const tables = new Map<string, any>();
  let next = 100;
  const add = (name: string, parent_id: number | null, workspace_id = 0, type = 'text', id = next++, content = '0123456789') => {
    const entry = { id, name, type, workspace_id, parent_id, deleted_at: null, file_hash: null, file_name: `uuid-${id}`, hash: `h${id}`, file_size: Buffer.byteLength(content), content,
      path: [parent_id && entries.get(parent_id)?.path, id].filter(Boolean).join('/') };
    entries.set(id, entry);
    return entry;
  };
  /** Like the real one: a file of the same name is replaced without a word. */
  const upload = (name: string, parent: number | null, workspace: number, content: string) => {
    for (const old of [...entries.values()]) if (old.name === name && old.parent_id === parent && old.workspace_id === workspace && !old.deleted_at) {
      entries.delete(old.id);
      const made = add(name, parent, workspace, kind(name), next++, content);
      history.set(made.id, [{ id: String(next++), name: null, restoredFrom: null, content: old.content }, ...(history.get(old.id) ?? [])]);
      return made;
    }
    return add(name, parent, workspace, kind(name), next++, content);
  };
  const kind = (name: string) => (name.endsWith('.mp4') ? 'video' : 'text');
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
      if (route === '/me/workspaces' && trouble.badWorkspaces) return { json: { data: workspaces } };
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
      if (route === '/user/space-usage') return { json: { used: 1_073_741_824, available: 21_474_836_480 } };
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
      // Not documented by Drime; answers copied from the real one (docs/research/12).
      const tagging = route.match(/^\/file-entries\/tags\/(add|remove)$/)?.[1];
      if (tagging) {
        for (const name of json.tags) if (!tags.has(name)) tags.set(name, next++);
        for (const target of json.entryIds.map((one: number) => entries.get(one)!)) {
          target.tags = (target.tags ?? []).filter((tag: { name: string }) => !json.tags.includes(tag.name));
          if (tagging === 'add') target.tags.push(...json.tags.map((name: string) => ({ id: tags.get(name), name })));
        }
        return { json: { tags: json.tags.map((name: string) => ({ id: tags.get(name), name })) } };
      }
      if (route === '/file-entry-tags') return { json: { results: [...tags].map(([name, tag]) => ({ id: tag, name })) } };
      if (route.startsWith('/file-entry-tags/') && verb === 'DELETE') {
        for (const [name, tag] of tags) if (route.endsWith(`/${tag}`)) tags.delete(name);
        return ok;
      }
      if (route === '/folder/color') return (entries.get(json.file)!.color = json.color), ok;
      const told = route.match(/^\/comments\/(\w+)/)?.[1];
      if (told === 'getAll') {
        const here = [...comments.values()].filter((comment) => route.endsWith(`/${comment.file_id}`));
        return { json: here.filter((comment) => !comment.replying_to).map((comment) => ({ ...comment, replies: here.filter((reply) => reply.replying_to === comment.id) })) };
      }
      if (told === 'add' || told === 'reply') {
        const comment = { id: next++, file_id: json.id, content: json.text, replying_to: json.commentId ?? null };
        comments.set(comment.id, comment);
        return { json: { comment: [comment] } };
      }
      if (told === 'update') return { json: { comment: Object.assign(comments.get(json.id), { content: json.text }) } };
      if (told === 'delete') return comments.delete(json.id), ok;
      const version = route.match(/^\/file-versions\/(\d+)\/(history|name|revert)$/);
      if (version?.[2] === 'revert') {
        const [owner, old] = [...history].find(([, list]) => list.some((item) => item.id === version[1]))!;
        const chosen = old.find((item) => item.id === version[1]);
        const entry = entries.get(owner)! as FakeEntry & { from?: string };
        old.unshift({ id: String(next++), name: null, restoredFrom: null, content: entry.content });
        Object.assign(entry, { content: chosen.content, file_size: Buffer.byteLength(chosen.content), from: chosen.id });
        return { json: { fileEntry: entry } };
      }
      if (version) {
        const list = history.get(Number(version[1])) ?? [];
        if (version[2] === 'name') list.find((item) => item.id === String(json.versionId)).name = json.name;
        return { json: { current: { id: `live:${version[1]}`, restoredFrom: (entries.get(Number(version[1])) as any).from ?? null }, versions: list } };
      }
      if (route.startsWith('/v1/note-databases')) {
        const [, which, part, item] = route.match(/^\/v1\/note-databases\/?([^/]*)\/?([^/]*)\/?(.*)$/)!;
        const view = (table: any) => ({ database: table.database, fields: table.fields, views: table.views });
        if (!which && verb === 'GET') return { json: { databases: [...tables.values()].map(({ database }) => database).filter((one) => one.workspace_id === Number(searchParams.get('workspaceId') ?? 0)) } };
        if (!which) {
          const made = { database: { id: randomUUID(), title: json.title, note_id: json.note_id, workspace_id: json.workspaceId }, fields: [{ id: randomUUID(), name: 'Name', type: 'text', config: null, position: 0, is_primary: true }], views: [{ id: randomUUID(), type: 'grid', config: [] }], rows: [] };
          tables.set(made.database.id, made);
          return { json: view(made) };
        }
        const table = tables.get(which!);
        if (!table) return missing;
        if (!part && verb === 'DELETE') return tables.delete(which!), ok;
        if (!part) return { json: view(table) };
        if (item) {
          const list = table[part!];
          const at = list.findIndex((one: any) => one.id === item);
          if (at === -1) return missing;
          if (verb === 'DELETE') return list.splice(at, 1), ok;
          // Anything is taken, as on the real one.
          if (part === 'rows') Object.assign(list[at].values, json.values);
          else Object.assign(list[at], json);
          return { json: { [part!.slice(0, -1)]: list[at] } };
        }
        if (verb === 'GET') return { json: { rows: table.rows } };
        if (part === 'rows' && trouble.hangRows === table.rows.length) return { hang: true };
        if (part === 'rows' && trouble.rowsUntil === table.rows.length) return { status: 403 };
        if (part === 'fields' && trouble.fieldsUntil === table.fields.length) return { status: 403 };
        const made = part === 'rows' ? { id: randomUUID(), values: json.values } : { id: randomUUID(), config: [], ...json, position: table.fields.length, is_primary: false };
        table[part!].push(made);
        return { json: { [part!.slice(0, -1)]: made } };
      }
      const onPage = route.match(/^\/v1\/notes\/([^/]+)\/comments(?:\/([^/]+)\/(resolve|reopen))?$/);
      if (onPage) {
        const [, noteId, id, todo] = onPage;
        const list = pageComments.get(noteId) ?? [];
        if (verb === 'GET') {
          if (trouble.commentsUnread) return { status: 404, json: { message: 'comments unread' } };
          return { json: { comments: list.filter((comment) => !comment.is_resolved) } };
        }
        if (!id) {
          const made = { id: randomUUID(), note_id: noteId, block_id: null, parent_comment_id: json.parent_comment_id ?? null, user_id: 3, body: json.body, is_resolved: false, created_at: `t${++clock}`, updated_at: `t${clock}`, user: { display_name: 'Anna', email: 'anna@example.com' } };
          pageComments.set(noteId, [...list, made]);
          return { json: { comment: made } };
        }
        const comment = list.find((one) => one.id === id);
        if (!comment) return missing;
        if (todo === 'resolve') comment.is_resolved = true;
        if (todo === 'reopen') comment.is_resolved = false;
        comment.updated_at = `t${++clock}`;
        return { json: { comment } };
      }
      if (route.startsWith('/v1/notes')) {
        const [, which, action] = route.match(/^\/v1\/notes\/?([^/]*)\/?(.*)$/)!;
        const plain = (blocks: any[]): string => blocks.map(({ content, children = [] }) => [(Array.isArray(content) ? content : []).map(({ text }) => text ?? '').join(''), plain(children)].join('\n')).join('\n').trim();
        if (which === 'trash') return { json: { notes: [...notes.values()].filter((note) => note.deleted_at) } };
        if (which === 'search') return { json: { notes: [...notes.values()].filter((note) => note.title.includes(searchParams.get('q'))) } };
        if (!which && method === 'GET') return { json: { notes: [...notes.values()].filter((note) => !note.deleted_at && note.workspace_id === Number(searchParams.get('workspaceId'))) } };
        const note = which ? notes.get(which) : { id: randomUUID(), workspace_id: json.workspaceId, plain_text: '', content_json: '[]', deleted_at: null };
        if (!note) return missing;
        if (trouble.pageUnread && verb === 'GET' && note.updated_at !== trouble.unreadAfter) return { status: 503 };
        const old = action.match(/^versions\/?([^/]*)\/?(.*)$/);
        const versions = (note.versions ??= []);
        if (old && !old[1]) return { json: { versions: versions.map(({ id }: any) => ({ id })) } };
        const version = old && versions.find(({ id }: any) => id === old[1]);
        if (old && !version) return missing;
        if (version && !old[2]) return { json: { version: { id: version.id }, content: JSON.parse(version.content) } };
        if (version) json.content = JSON.parse(version.content);
        notes.set(note.id, note);
        if (action === 'force') return notes.delete(note.id), ok;
        if (verb === 'DELETE') return (note.deleted_at = 'now'), ok;
        if (action === 'restore') note.deleted_at = null;
        if (json.title) note.title = json.title;
        for (const key of ['icon', 'cover']) if (json[key] !== undefined) note[key] = json[key];
        if (verb !== 'GET') note.updated_at = `t${++clock}`;
        // Like Drime: the first change saves a version, the ones right after it do not.
        if (json.content && which && (version || versions.length === 0)) versions.unshift({ id: randomUUID(), content: note.content_json });
        if (json.content) Object.assign(note, { plain_text: plain(json.content), content_json: trouble.pageLost ? '[]' : JSON.stringify(json.content) });
        return { json: { note, content: [] } };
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
      const transcript = route.match(/^\/file-entries\/(\d+)\/transcript$/);
      if (transcript && trouble.filmUnread === Number(transcript[1])) return { status: 403 };
      if (transcript) return { json: { transcript: transcripts.get(Number(transcript[1])) ?? null, status: 'success' } };
      const subtitles = route.match(/\/subtitles\/?(\d*)$/);
      if (subtitles) {
        const list = tracks.get(id) ?? [];
        const one = list.find((track) => track.track_id === Number(subtitles[1]));
        if (subtitles[1] && !one) return missing;
        if (verb === 'PATCH') return Object.assign(one, json), { json: { track: one } };
        if (verb === 'DELETE') return tracks.set(id, list.filter((track) => track !== one)), ok;
        // The read-back after a POST fails once there is something to read; the first read (study) is empty and works.
        if (verb === 'GET' && trouble.filmUnread === id && !trouble.readBackFails) return { status: 403 };
        if (verb === 'GET') return trouble.readBackFails && list.length ? { status: 403, json: { message: 'subtitles not readable now' } } : { json: { tracks: list } };
        const text = json.content ?? entries.get(json.entry_id)!.content;
        if (!text.includes('-->')) return { status: 422, json: { message: 'That file could not be read as subtitles.' } };
        // The same language twice makes a second track, as on the real one.
        const track = { id: `track:${next}`, track_id: next++, language: json.language, label: json.label, is_default: json.is_default, source: 'upload', status: 'ready', content: `WEBVTT\n\n${text.replace(/\r/g, '').replace(/^\d+\n/gm, '').replace(/(\d),(\d{3})/g, '$1.$2')}` };
        if (!trouble.trackLost) tracks.set(id, [...list, track]);
        return { json: { track } };
      }
      if (route.endsWith('/shareable-link')) {
        if (method === 'POST' && verb === 'POST') links.set(id, { id: 1, hash: 'linkhash', ...linkSettings(json, {}) });
        if (verb === 'PUT') Object.assign(links.get(id)!, linkSettings(json, links.get(id)!));
        if (verb === 'DELETE') return links.delete(id) ? ok : missing;
        return links.has(id) ? { json: { link: links.get(id) } } : missing;
      }
      if (route.endsWith('/unshare')) return (entry.users = trouble.keepsAccess ? entry.users : entry.users?.filter((user) => user.id !== json.userId)), ok;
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
      trouble.personAfterError?.();
      return { status: 520 };
    }
    return act();
  });
  return { ...mock, add, entries, tags, comments, pageComments, notes, tracks, transcripts, tables, deleted, links, workspaces, trouble };
}
