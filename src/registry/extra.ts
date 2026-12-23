// Operations that Drime does not document. Each one was tried on a real account first (ADR-0006, docs/research/12).
import { z } from 'zod';
import { DrimeError } from '../http/errors.ts';
import { listAll } from '../http/paginate.ts';
import { same, type Block } from '../pages/markdown.ts';
import { entryId, entryIds, id, model, orMissing, page, text, workspaceId, type Entry } from './fields.ts';
import type { OpContext, Operation, Verify } from './types.ts';

const scope = '(not documented)';
const noteId = z.uuid().describe('Note id from notes.list or notes.search');
const versionId = z.union([id, z.string().regex(/^\d+$/)]).describe('Version id from versions.list');
const tagNames = z.array(text).min(1).max(20);

/** Tags are only visible in a listing, not in the details of an entry. */
const tagged =
  (wanted: boolean): Verify =>
  async (ctx) =>
    Promise.all(
      (ctx.params.entryIds as number[]).map(async (entry) => {
        const { name, parent_id, workspace_id } = await model(ctx, entry);
        const fetchPage = (number: number) =>
          ctx.client.request({ path: '/drive/file-entries', query: { folderId: parent_id ?? undefined, workspaceId: workspace_id ?? 0, perPage: 200, page: number }, signal: ctx.signal });
        const found = ((await listAll(fetchPage, 20_000)).items as Entry[]).find((item) => item.id === entry);
        const names = (found?.tags ?? []).map((tag: Entry) => tag.name.toLowerCase());
        return { check: `"${name}" ${wanted ? 'has' : 'does not have'} these tags`, ok: found !== undefined && (ctx.params.tags as string[]).every((tag) => names.includes(tag.toLowerCase()) === wanted) };
      }),
    );

const allTags = async ({ client, signal }: OpContext) => ((await client.request({ path: '/file-entry-tags', signal })) as { results: Entry[] }).results;

const comments = async ({ client, signal }: OpContext, file: unknown): Promise<Entry[]> => {
  const found = Object.values((await client.request({ path: `/comments/getAll/${file}`, signal })) as object).filter((item) => item?.id) as Entry[];
  return found.flatMap((comment) => [comment, ...Object.values((comment.replies ?? {}) as Record<string, Entry>)]);
};
const commentSaid: Verify = async (ctx, result) => {
  const comment = [result?.comment].flat()[0];
  if (!comment?.id) return undefined;
  return [{ check: 'the comment is there with this text', ok: (await comments(ctx, comment.file_id)).some((item) => item.id === comment.id && item.content === ctx.params.text) }];
};

const note = async ({ client, signal }: OpContext, which: unknown): Promise<Entry | undefined> =>
  ((await orMissing(client.request({ path: `/v1/notes/${which}`, signal }))) as Entry | undefined)?.note;
const inTrash = async ({ client, signal }: OpContext, which: unknown, workspace: unknown) =>
  ((await client.request({ path: '/v1/notes/trash', query: { workspaceId: workspace as number }, signal })) as { notes: Entry[] }).notes.some((item) => item.id === which);
const track = async ({ client, params, signal }: OpContext): Promise<Entry | undefined> =>
  ((await client.request({ path: `/file-entries/${params.entryId}/subtitles`, signal })) as { tracks: Entry[] }).tracks.find((item) => item.track_id === params.trackId);
const trackId = id.describe('trackId from drime_films');
const tableId = z.uuid().describe('Table id from tables.list or drime_table_read');
const rows = async ({ client, params, signal }: OpContext): Promise<Entry[]> => ((await client.request({ path: `/v1/note-databases/${params.tableId}/rows`, signal })) as { rows: Entry[] }).rows;
const table = ({ client, params, signal }: OpContext) => orMissing(client.request({ path: `/v1/note-databases/${params.tableId}`, signal }) as Promise<Entry>);

export const EXTRA: Operation[] = [
  // Overviews
  {
    id: 'files.recent', title: 'List recently used files', keywords: 'recent last opened ostatnie ostatnio używane otwierane pliki',
    description: 'Files opened or changed lately.',
    method: 'GET', path: '/drive/recents', scope, risk: 'read', example: {},
  },
  {
    id: 'files.largest', title: 'List the largest files', keywords: 'largest biggest space clean największe duże pliki zajmują miejsce porządki',
    description: 'The 50 largest files, to see what takes the space.',
    method: 'GET', path: '/storage/largest-files', scope, risk: 'read', example: {},
  },
  {
    id: 'files.activity', title: 'Show what happened to a file', keywords: 'activity log who changed aktywność historia zmian kto zmienił plik',
    description: 'Who created, changed, moved or shared one file or folder, and when.',
    method: 'GET', path: '/file-activities/{entryId}', inPath: { entryId }, scope, risk: 'read', example: { entryId: 123 },
  },
  {
    id: 'account.usage', title: 'Show what takes the space', keywords: 'usage breakdown trash versions co zajmuje miejsce kosz wersje podział',
    description: 'Bytes used by files, trash, earlier versions, Vault and teams.',
    method: 'GET', path: '/user/space-usage/origins', scope, risk: 'read', example: {},
  },
  {
    id: 'folders.usage', title: 'Show the size of a folder', keywords: 'folder size bytes rozmiar wielkość folderu ile zajmuje folder',
    description: 'Bytes in one folder with everything below it, by kind of file.',
    method: 'GET', path: '/drive/folders/{folderId}/storage-breakdown', inPath: { folderId: entryId }, scope, risk: 'read', example: { folderId: 123 },
  },
  {
    id: 'workspaces.activity', title: 'Show what happened in a workspace', keywords: 'activity log team members aktywność zespół dziennik przestrzeń workspace',
    description: 'Who did what in one workspace, newest first. Not for the personal space.',
    method: 'GET', path: '/workspace/{id}/activity', inPath: { id }, inQuery: { page }, scope, risk: 'read', page: true, example: { id: 12 },
  },

  // Tags and colours
  {
    id: 'tags.add', title: 'Put tags on files', keywords: 'tag label add dodaj tag etykieta oznacz otaguj plik',
    description: 'Adds tags by name to files or folders; new tags are created.',
    method: 'POST', path: '/file-entries/tags/add', inBody: { entryIds, tags: tagNames }, scope, risk: 'write', idempotent: true, example: { entryIds: [123], tags: ['invoice'] },
    verify: tagged(true),
  },
  {
    id: 'tags.remove', title: 'Take tags off files', keywords: 'untag label remove zdejmij usuń tag etykietę z pliku',
    description: 'Takes tags off files or folders. The tags themselves stay.',
    method: 'POST', path: '/file-entries/tags/remove', inBody: { entryIds, tags: tagNames }, scope, risk: 'write', idempotent: true, example: { entryIds: [123], tags: ['invoice'] },
    verify: tagged(false),
  },
  {
    id: 'tags.delete', title: 'Delete a tag everywhere', keywords: 'delete tag skasuj tag całkowicie wszędzie',
    description: 'Deletes the tag and takes it off every file. The files stay.',
    method: 'DELETE', path: '/file-entry-tags/{id}', inPath: { id: id.describe('Tag id from tags.list') }, scope, risk: 'destructive', idempotent: true, example: { id: 5 },
    preview: async (ctx) => {
      const tag = (await allTags(ctx)).find((item) => item.id === ctx.params.id);
      if (!tag) throw new DrimeError('NOT_FOUND', 'There is no such tag');
      return [`the tag "${tag.name}"`];
    },
    verify: async (ctx) => [{ check: 'the tag is gone', ok: !(await allTags(ctx)).some((tag) => tag.id === ctx.params.id) }],
  },
  {
    id: 'folders.setColor', title: 'Colour a folder', keywords: 'color colour kolor folderu zmień pokoloruj',
    description: 'Changes the colour of a folder; null removes it.',
    method: 'POST', path: '/folder/color', inBody: { file: entryId, color: z.string().regex(/^#[0-9a-f]{6}$/i).nullable().describe('For example #ff8800') },
    scope, risk: 'write', idempotent: true, example: { file: 123, color: '#ff8800' },
    verify: async (ctx) => [{ check: 'the folder has this colour', ok: ((await model(ctx, ctx.params.file)).color ?? null) === ctx.params.color }],
  },

  // Comments
  {
    id: 'comments.list', title: 'List comments on a file', keywords: 'comments replies komentarze odpowiedzi plik',
    description: 'Comments on one file with their replies.',
    method: 'GET', path: '/comments/getAll/{entryId}', inPath: { entryId }, scope, risk: 'read', example: { entryId: 123 },
  },
  {
    id: 'comments.add', title: 'Comment on a file', keywords: 'comment add dodaj komentarz skomentuj plik',
    description: 'Adds a comment that everybody with access to the file can see.',
    method: 'POST', path: '/comments/add', inBody: { id: entryId, text }, scope, risk: 'write', example: { id: 123, text: 'Looks good' }, verify: commentSaid,
  },
  {
    id: 'comments.reply', title: 'Reply to a comment', keywords: 'reply answer odpowiedz komentarz odpowiedź',
    description: 'Answers a comment.',
    method: 'POST', path: '/comments/reply', inBody: { id: entryId, commentId: id, text }, scope, risk: 'write', example: { id: 123, commentId: 5, text: 'Thanks' }, verify: commentSaid,
  },
  {
    id: 'comments.update', title: 'Change a comment', keywords: 'edit comment edytuj popraw zmień komentarz',
    description: 'Changes the text of your own comment.',
    method: 'POST', path: '/comments/update', inBody: { id: id.describe('Comment id'), text }, scope, risk: 'write', idempotent: true, example: { id: 5, text: 'Better words' }, verify: commentSaid,
  },
  {
    id: 'comments.delete', title: 'Delete a comment', keywords: 'delete remove comment usuń skasuj komentarz',
    description: 'Deletes a comment for good.',
    // Drime ignores entryId; it is here to show and check the comment.
    method: 'POST', path: '/comments/delete', inQuery: { entryId }, inBody: { id: id.describe('Comment id') }, scope, risk: 'destructive', idempotent: true, example: { entryId: 123, id: 5 },
    preview: async (ctx) => {
      const comment = (await comments(ctx, ctx.params.entryId)).find((item) => item.id === ctx.params.id);
      if (!comment) throw new DrimeError('NOT_FOUND', 'This file has no such comment');
      return [`the comment "${String(comment.content).slice(0, 200)}"`];
    },
    verify: async (ctx) => [{ check: 'the comment is gone', ok: !(await comments(ctx, ctx.params.entryId)).some((item) => item.id === ctx.params.id) }],
  },

  // Versions
  {
    id: 'versions.list', title: 'List earlier versions of a file', keywords: 'versions history wersje historia poprzednie wcześniejsze plik pliku',
    description: 'The current and the earlier versions of one file: when, how big, how long Drime keeps them.',
    method: 'GET', path: '/file-versions/{entryId}/history', inPath: { entryId }, scope, risk: 'read', example: { entryId: 123 },
  },
  {
    id: 'versions.name', title: 'Name a version', keywords: 'name keep version nazwij zachowaj wersję',
    description: 'Gives an earlier version a name. Named versions are not removed after 90 days.',
    method: 'PUT', path: '/file-versions/{entryId}/name', inPath: { entryId }, inBody: { versionId, name: text }, scope, risk: 'write', idempotent: true,
    example: { entryId: 123, versionId: 9, name: 'Signed' },
    verify: async (ctx) => {
      const { versions } = (await ctx.client.request({ path: `/file-versions/${ctx.params.entryId}/history`, signal: ctx.signal })) as { versions: Entry[] };
      return [{ check: 'the version has this name', ok: versions.some((version) => version.id === String(ctx.params.versionId) && version.name === ctx.params.name) }];
    },
  },
  {
    id: 'versions.revert', title: 'Go back to an earlier version', keywords: 'revert restore version przywróć cofnij wersję poprzednią pliku',
    description: 'Makes an earlier version the current one. The content of now stays as a version, so this can be undone.',
    method: 'POST', path: '/file-versions/{versionId}/revert', inPath: { versionId }, scope, risk: 'write', example: { versionId: 9 },
    verify: async (ctx, result) => {
      if (!result?.fileEntry?.id) return undefined;
      const { current } = (await ctx.client.request({ path: `/file-versions/${result.fileEntry.id}/history`, signal: ctx.signal })) as { current: Entry };
      return [{ check: 'the current content comes from this version', ok: current.restoredFrom === String(ctx.params.versionId) }];
    },
  },

  // Notes
  {
    id: 'notes.list', title: 'List notes', keywords: 'notes pages notatki strony lista',
    description: 'Notes, called pages in the app, of one workspace. drime_page_read shows one, drime_page_write creates or changes one.',
    method: 'GET', path: '/v1/notes', inQuery: { workspaceId }, scope, risk: 'read', example: {},
  },
  {
    id: 'notes.search', title: 'Search notes', keywords: 'search find note page szukaj znajdź w notatkach notatkę stronę',
    description: 'Finds notes by words in the title or text.',
    method: 'GET', path: '/v1/notes/search', inQuery: { q: text }, scope, risk: 'read', example: { q: 'shopping' },
  },
  {
    id: 'notes.trashed', title: 'List notes in the trash', keywords: 'trash deleted notes pages kosz usunięte notatki strony',
    description: 'Deleted notes of one workspace. They have their own trash.',
    method: 'GET', path: '/v1/notes/trash', inQuery: { workspaceId }, scope, risk: 'read', example: {},
  },
  {
    id: 'notes.trash', title: 'Move a note to the trash', keywords: 'delete remove note page usuń skasuj notatkę stronę',
    description: 'Moves a note to the trash of the notes; notes.restore brings it back.',
    method: 'DELETE', path: '/v1/notes/{noteId}', inPath: { noteId }, inQuery: { workspaceId }, scope, risk: 'write', idempotent: true, example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    verify: async (ctx) => [{ check: 'the note is in the trash', ok: await inTrash(ctx, ctx.params.noteId, ctx.params.workspaceId) }],
  },
  {
    id: 'notes.restore', title: 'Restore a note from the trash', keywords: 'restore undelete note page przywróć notatkę stronę z kosza',
    description: 'Brings a deleted note back.',
    method: 'POST', path: '/v1/notes/{noteId}/restore', inPath: { noteId }, scope, risk: 'write', idempotent: true, example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    verify: async (ctx) => {
      const now = await note(ctx, ctx.params.noteId);
      return [{ check: 'the note is back', ok: now !== undefined && !now.deleted_at }];
    },
  },
  {
    id: 'notes.versions', title: 'List versions of a note (page)', keywords: 'versions history page note wersje historia strony notatki',
    description: 'Earlier states of a page. Drime saves one only now and then, not at every change.',
    method: 'GET', path: '/v1/notes/{noteId}/versions', inPath: { noteId }, scope, risk: 'read', example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
  },
  {
    id: 'notes.restoreVersion', title: 'Bring back a version of a note (page)', keywords: 'restore undo version page note cofnij przywróć wersję strony notatki',
    description: 'Puts an earlier state of a page back. Drime saves the present state as a version first.',
    method: 'POST', path: '/v1/notes/{noteId}/versions/{version}/restore', inPath: { noteId, version: z.uuid().describe('Version id from notes.versions') }, scope, risk: 'write',
    example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d', version: '1c0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    verify: async (ctx) => {
      const { content } = (await ctx.client.request({ path: `/v1/notes/${ctx.params.noteId}/versions/${ctx.params.version}`, signal: ctx.signal })) as { content: Block[] };
      const now = await note(ctx, ctx.params.noteId);
      return [{ check: 'the page looks like that version', ok: same(JSON.parse(now?.content_json ?? '[]'), content) }];
    },
  },

  // Subtitles of films; drime_subtitles links new ones
  {
    id: 'subtitles.update', title: 'Change linked subtitles of a film', keywords: 'subtitles default language label captions napisy domyślne język etykieta zmień filmu',
    description: 'Changes the language, the label or the default of subtitles that are linked to a film. The text stays.',
    method: 'PATCH', path: '/file-entries/{entryId}/subtitles/{trackId}', inPath: { entryId, trackId },
    inBody: { language: z.string().regex(/^[a-z]{2}$/).describe('Like pl; send the present one to keep it'), label: z.string().max(100).nullable(), is_default: z.boolean() },
    scope, risk: 'write', idempotent: true, example: { entryId: 123, trackId: 5, language: 'pl', label: null, is_default: true },
    verify: async (ctx) => {
      const now = await track(ctx);
      return [{ check: 'the subtitles have these settings', ok: now !== undefined && ['language', 'label', 'is_default'].every((key) => now[key] === ctx.params[key]) }];
    },
  },
  {
    id: 'subtitles.delete', title: 'Remove linked subtitles from a film', keywords: 'delete remove subtitles captions usuń odłącz odepnij napisy filmu',
    description: 'Takes subtitles off a film for everyone. An .srt file they came from stays in Drime.',
    method: 'DELETE', path: '/file-entries/{entryId}/subtitles/{trackId}', inPath: { entryId, trackId }, scope, risk: 'destructive', idempotent: true, example: { entryId: 123, trackId: 5 },
    preview: async (ctx) => {
      const [now, film] = [await track(ctx), await model(ctx, ctx.params.entryId)];
      if (!now) throw new DrimeError('NOT_FOUND', 'This film has no such subtitles');
      return [`the "${now.language}" subtitles of "${film.name}"`];
    },
    verify: async (ctx) => [{ check: 'the subtitles are gone', ok: (await track(ctx)) === undefined }],
  },

  // Tables on pages; drime_table_read and drime_table_write do the rest
  {
    id: 'tables.list', title: 'List tables (databases)', keywords: 'tables databases tabele bazy danych lista',
    description: 'Tables on the pages of one workspace.',
    method: 'GET', path: '/v1/note-databases', inQuery: { workspaceId }, scope, risk: 'read', example: {},
  },
  {
    id: 'tables.deleteRow', title: 'Delete a row of a table', keywords: 'delete remove row table database usuń skasuj wiersz z tabeli bazy',
    description: 'Deletes one row for good.',
    method: 'DELETE', path: '/v1/note-databases/{tableId}/rows/{rowId}', inPath: { tableId, rowId: z.uuid().describe('Row id from drime_table_read') }, scope, risk: 'destructive', idempotent: true,
    example: { tableId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d', rowId: '1c0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    preview: async (ctx) => {
      const [now, row] = [await table(ctx), (await rows(ctx)).find((item) => item.id === ctx.params.rowId)];
      if (!now || !row) throw new DrimeError('NOT_FOUND', 'This table has no such row');
      const title = now.fields.find((field: Entry) => field.is_primary) ?? now.fields[0];
      return [`the row "${row.values?.[title.id] ?? ''}" of the table "${now.database.title}"`];
    },
    verify: async (ctx) => [{ check: 'the row is gone', ok: !(await rows(ctx)).some((item) => item.id === ctx.params.rowId) }],
  },
  {
    id: 'tables.deleteColumn', title: 'Delete a column of a table', keywords: 'delete remove column field table database usuń skasuj kolumnę pole z tabeli bazy',
    description: 'Deletes one column with everything in it for good.',
    method: 'DELETE', path: '/v1/note-databases/{tableId}/fields/{columnId}', inPath: { tableId, columnId: z.uuid().describe('Column id from drime_table_read') }, scope, risk: 'destructive', idempotent: true,
    example: { tableId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d', columnId: '1c0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    preview: async (ctx) => {
      const now = await table(ctx);
      const field = now?.fields.find((item: Entry) => item.id === ctx.params.columnId);
      if (!now || !field) throw new DrimeError('NOT_FOUND', 'This table has no such column');
      if (field.is_primary) throw new DrimeError('BAD_INPUT', 'This column names the rows and has to stay');
      const filled = (await rows(ctx)).filter(({ values }) => ![undefined, null, '', false, 0, '0', 'false'].includes(values?.[field.id]) && !(Array.isArray(values?.[field.id]) && values[field.id].length === 0)).length;
      return [`the column "${field.name}" of the table "${now.database.title}", filled or ticked in ${filled} rows`];
    },
    verify: async (ctx) => [{ check: 'the column is gone', ok: !(await table(ctx))?.fields.some((item: Entry) => item.id === ctx.params.columnId && !item.deleted_at) }],
  },
  {
    id: 'tables.delete', title: 'Delete a table', keywords: 'delete remove table database usuń skasuj całą tabelę bazę danych',
    description: 'Deletes a table with all its rows. Its empty place stays on the page until it is taken out there.',
    method: 'DELETE', path: '/v1/note-databases/{tableId}', inPath: { tableId }, scope, risk: 'destructive', idempotent: true, example: { tableId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    preview: async (ctx) => {
      const now = await table(ctx);
      if (!now) throw new DrimeError('NOT_FOUND', 'There is no such table');
      return [`the table "${now.database.title}" with ${(await rows(ctx)).length} rows`];
    },
    verify: async (ctx) => [{ check: 'the table is gone', ok: (await table(ctx)) === undefined }],
  },
];
