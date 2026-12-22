// Operations that Drime does not document. Each one was tried on a real account first (ADR-0006, docs/research/12).
import { z } from 'zod';
import { DrimeError } from '../http/errors.ts';
import { listAll } from '../http/paginate.ts';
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
/** Drime keeps a note as a list of blocks; one paragraph per line is enough for text. */
const noteText = z.string().max(100_000).describe('Plain text; every line becomes a paragraph')
  .transform((all) => all.split(/\r?\n/).map((line) => ({ type: 'paragraph', content: line ? [{ type: 'text', text: line, styles: {} }] : [] })));
const words = (value: string) => value.split(/\s+/).filter(Boolean).join(' ');
const noteSays: Verify = async (ctx, result) => {
  const now = await note(ctx, ctx.params.noteId ?? result?.note?.id);
  const checks = [];
  if (ctx.params.title !== undefined) checks.push({ check: 'the note has this title', ok: now?.title === ctx.params.title });
  if (ctx.params.content !== undefined) {
    const wanted = (ctx.params.content as { content: { text: string }[] }[]).map(({ content }) => content[0]?.text ?? '').join('\n');
    checks.push({ check: 'the note has this text', ok: words(now?.plain_text ?? '') === words(wanted) });
  }
  return checks;
};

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
    id: 'notes.list', title: 'List notes', keywords: 'notes notatki lista',
    description: 'Notes of one workspace, without their text.',
    method: 'GET', path: '/v1/notes', inQuery: { workspaceId }, scope, risk: 'read', example: {},
  },
  {
    id: 'notes.search', title: 'Search notes', keywords: 'search find note szukaj znajdź w notatkach notatkę',
    description: 'Finds notes by words in the title or text.',
    method: 'GET', path: '/v1/notes/search', inQuery: { q: text }, scope, risk: 'read', example: { q: 'shopping' },
  },
  {
    id: 'notes.get', title: 'Read a note', keywords: 'note read notatka przeczytaj pokaż',
    description: 'Title and text of one note.',
    method: 'GET', path: '/v1/notes/{noteId}', inPath: { noteId }, scope, risk: 'read', example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
  },
  {
    id: 'notes.create', title: 'Create a note', keywords: 'new note write notatka utwórz zapisz nowa',
    description: 'Creates a note with a title and text.',
    method: 'POST', path: '/v1/notes', inBody: { workspaceId, title: text, content: noteText.optional() }, scope, risk: 'write', example: { title: 'Ideas', content: 'First idea' },
    verify: async (ctx, result) => (result?.note?.id ? noteSays(ctx, result) : undefined),
  },
  {
    id: 'notes.rename', title: 'Rename a note', keywords: 'rename title note zmień tytuł nazwę notatki',
    description: 'Changes the title of a note.',
    method: 'PUT', path: '/v1/notes/{noteId}', inPath: { noteId }, inBody: { title: text }, scope, risk: 'write', idempotent: true,
    example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d', title: 'Better ideas' }, verify: noteSays,
  },
  {
    id: 'notes.replaceText', title: 'Replace the text of a note', keywords: 'edit change append note text edytuj dopisz zmień treść notatki',
    description: 'Puts new text in place of everything in the note. Pictures, lists and formatting are lost. To add something, read the note first and send the old text with the new.',
    method: 'PUT', path: '/v1/notes/{noteId}', inPath: { noteId }, inBody: { content: noteText }, scope, risk: 'destructive', idempotent: true,
    example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d', content: 'New text' },
    preview: async (ctx) => {
      const now = await note(ctx, ctx.params.noteId);
      if (!now) throw new DrimeError('NOT_FOUND', 'There is no such note');
      return [`everything in the note "${now.title}": ${String(now.plain_text ?? '').slice(0, 300) || '(no plain text)'}`];
    },
    verify: noteSays,
  },
  {
    id: 'notes.trashed', title: 'List notes in the trash', keywords: 'trash deleted notes kosz usunięte notatki',
    description: 'Deleted notes of one workspace. They have their own trash.',
    method: 'GET', path: '/v1/notes/trash', inQuery: { workspaceId }, scope, risk: 'read', example: {},
  },
  {
    id: 'notes.trash', title: 'Move a note to the trash', keywords: 'delete remove note usuń skasuj notatkę',
    description: 'Moves a note to the trash of the notes; notes.restore brings it back.',
    method: 'DELETE', path: '/v1/notes/{noteId}', inPath: { noteId }, inQuery: { workspaceId }, scope, risk: 'write', idempotent: true, example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    verify: async (ctx) => [{ check: 'the note is in the trash', ok: await inTrash(ctx, ctx.params.noteId, ctx.params.workspaceId) }],
  },
  {
    id: 'notes.restore', title: 'Restore a note from the trash', keywords: 'restore undelete note przywróć notatkę z kosza',
    description: 'Brings a deleted note back.',
    method: 'POST', path: '/v1/notes/{noteId}/restore', inPath: { noteId }, scope, risk: 'write', idempotent: true, example: { noteId: '7b0c1d1e-3f57-4c5a-9d55-0a4b6f1f2c3d' },
    verify: async (ctx) => {
      const now = await note(ctx, ctx.params.noteId);
      return [{ check: 'the note is back', ok: now !== undefined && !now.deleted_at }];
    },
  },
];
