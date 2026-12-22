import { z } from 'zod';
import { DrimeError } from '../http/errors.ts';
import { listAll, readPage } from '../http/paginate.ts';
import type { Check, OpContext, Operation, Verify } from './types.ts';

const id = z.number().int().positive();
const entryId = id.describe('Entry id (a number, not the hash)');
const entryIds = z.array(id).min(1).max(500).describe('Entry ids (numbers, not hashes)');
const workspaceId = z.number().int().nonnegative().optional().describe('0 = personal workspace. Omit it: the entry\'s own or the default workspace is used');
const folder = z.number().int().positive().nullable();
const page = z.number().int().positive().optional();
const perPage = z.number().int().min(1).max(200).optional();
const permissions = z.array(z.enum(['view', 'edit', 'download'])).min(1);
const text = z.string().min(1);

type Entry = Record<string, any>;

const model = async ({ client, signal }: OpContext, entry: unknown): Promise<Entry> =>
  ((await client.request({ path: `/file-entries/${entry}/model`, signal })) as Entry).fileEntry;

/** undefined when Drime says it does not exist */
async function orMissing<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof DrimeError && error.code === 'NOT_FOUND') return undefined;
    throw error;
  }
}

/** Checks every entry of a batch on its own, so that a partial success is visible. */
const eachEntry =
  (label: string, test: (entry: Entry | undefined, ctx: OpContext) => boolean): Verify =>
  async (ctx) => {
    const checks: Check[] = [];
    for (const entry of (ctx.params.entryIds as number[] | undefined) ?? [ctx.params.entryId as number]) {
      const now = await orMissing(model(ctx, entry));
      checks.push({ check: `${now ? `"${now.name}"` : `entry ${entry}`} ${label}`, ok: test(now, ctx) });
    }
    return checks;
  };

// Drime updates the size of a folder late, so it is left out (research/12).
export const describeEntry = (entry: Entry) => `"${entry.name}" (${entry.type}${entry.type === 'folder' ? '' : `, ${entry.file_size ?? 0} bytes`}${entry.updated_at ? `, changed ${String(entry.updated_at).slice(0, 10)}` : ''})`;

const MAX_FOLDERS = 50;

/** Files and bytes in these entries with everything below them; `all` is false when there are too many folders to look into. */
async function contents({ client, signal }: OpContext, entries: Entry[]): Promise<{ files: number; bytes: number; all: boolean }> {
  const sum = { files: 0, bytes: 0, all: true };
  let folders = 0;
  const queue = [...entries];
  for (const entry of queue) {
    if (entry.type !== 'folder') {
      sum.files++;
      sum.bytes += entry.file_size ?? 0;
    } else if (++folders > MAX_FOLDERS) return { ...sum, all: false };
    else {
      const fetchPage = (page: number) => client.request({ path: '/drive/file-entries', query: { folderId: entry.id, workspaceId: entry.workspace_id ?? 0, perPage: 200, page }, signal });
      queue.push(...((await listAll(fetchPage, 20_000)).items as Entry[]));
    }
  }
  return sum;
}

const workspaces = async ({ client, signal }: OpContext) =>
  ((await client.request({ path: '/me/workspaces', signal })) as { workspaces: Entry[] }).workspaces;

const workspaceNamed: Verify = async (ctx, result) => {
  const target = ctx.params.id ?? result?.workspace?.id;
  if (target === undefined) return undefined;
  const found = (await workspaces(ctx)).find((workspace) => workspace.id === target);
  return [{ check: `workspace ${target} is called "${ctx.params.name}"`, ok: found?.name === ctx.params.name }];
};

const link = async (ctx: OpContext): Promise<Entry | undefined> =>
  ((await orMissing(ctx.client.request({ path: `/file-entries/${ctx.params.entryId}/shareable-link`, signal: ctx.signal }))) as Entry | undefined)?.link ?? undefined;

/** Drime ignores link settings it does not understand without an error, so each asked one is checked (research/12). */
const linkHas: Verify = async (ctx) => {
  const { password, expiresAt, allowEdit, allowDownload } = ctx.params;
  const now = await link(ctx);
  const checks = [{ check: 'link exists', ok: now !== undefined }];
  if (password !== undefined) checks.push({ check: password === null ? 'no password' : 'has a password', ok: now?.hasPassword === (password !== null) });
  if (expiresAt !== undefined) {
    const same = expiresAt === null ? now?.expires_at == null : Date.parse(now?.expires_at) === Date.parse(expiresAt as string);
    checks.push({ check: expiresAt === null ? 'no end date' : `ends ${expiresAt}`, ok: same });
  }
  if (allowEdit !== undefined) checks.push({ check: `editing allowed: ${allowEdit}`, ok: Boolean(now?.allow_edit) === allowEdit });
  if (allowDownload !== undefined) checks.push({ check: `download allowed: ${allowDownload}`, ok: Boolean(now?.allow_download) === allowDownload });
  return checks;
};

const starred =
  (wanted: boolean): Verify =>
  async (ctx) => {
    // The list works per workspace, and a batch can mix them.
    const ids = ctx.params.entryIds as number[];
    const spaces = new Set((await Promise.all(ids.map((entry) => model(ctx, entry)))).map((entry) => entry.workspace_id));
    const found = new Set<unknown>();
    for (const space of spaces) {
      const { items } = await listAll(
        (number) => ctx.client.request({ path: '/drive/file-entries', query: { starredOnly: 1, workspaceId: space, perPage: 200, page: number }, signal: ctx.signal }),
        20_000,
      );
      for (const item of items) found.add((item as Entry).id);
    }
    return ids.map((entry) => ({ check: `${entry} ${wanted ? 'is' : 'is not'} starred`, ok: found.has(entry) === wanted }));
  };

const PEOPLE = { none: 'Drime returns the current list of people in the result; compare it with what was asked.' };
/** Drime reads only the digits and ignores the time zone (research/12), so it gets UTC. */
const linkDate = z.iso.datetime({ offset: true }).transform((date) => new Date(date).toISOString()).describe('Date, time and time zone, for example 2027-01-31T23:59:00+01:00');

export const OPERATIONS: Operation[] = [
  // Account
  {
    id: 'account.me', title: 'Show the account', keywords: 'account user profile email konto użytkownik profil kto ja',
    description: 'The account the token belongs to.',
    method: 'GET', path: '/users/me', scope: '(any)', risk: 'read', example: {},
  },
  {
    id: 'account.space', title: 'Show used and free space', keywords: 'storage quota usage free disk miejsce wolne zajęte limit dysk pojemność',
    description: 'Used and available bytes.',
    method: 'GET', path: '/user/space-usage', inQuery: { workspaceId }, scope: 'analytics.read', risk: 'read', example: {},
  },
  {
    id: 'account.notifications', title: 'List notifications', keywords: 'notifications alerts powiadomienia alerty',
    description: 'Notifications of the account, newest first.',
    method: 'GET', path: '/notifications', inQuery: { page, per_page: perPage }, scope: 'notifications.read', risk: 'read', page: true, example: { per_page: 20 },
    traps: ['Personal tokens may not offer this permission; SCOPE_MISSING is then final.'],
  },

  // Workspaces
  {
    id: 'workspaces.list', title: 'List workspaces', keywords: 'workspaces teams spaces przestrzenie obszary robocze zespoły workspace lista',
    description: 'All workspaces of the user. The personal one (id 0) is not in the answer but always exists.',
    method: 'GET', path: '/me/workspaces', scope: 'workspaces.read', risk: 'read', example: {},
  },
  {
    id: 'workspaces.get', title: 'Show one workspace', keywords: 'workspace details members szczegóły członkowie przestrzeń obszar',
    description: 'Details of one workspace. Does not work for the personal one (0).',
    method: 'GET', path: '/workspace/{id}', inPath: { id }, scope: 'workspaces.read', risk: 'read', example: { id: 12 },
  },
  {
    id: 'workspaces.stats', title: 'Count files in a workspace', keywords: 'workspace size number of files statystyki liczba plików rozmiar przestrzeń',
    description: 'Number of files and their total size in one workspace.',
    method: 'GET', path: '/workspace_files', inQuery: { workspaceId }, scope: 'workspaces.read', risk: 'read', example: { workspaceId: 0 },
  },
  {
    id: 'workspaces.roles', title: 'List workspace roles', keywords: 'roles permissions role uprawnienia przestrzeń',
    description: 'Roles that members of a workspace can have.',
    method: 'GET', path: '/workspace_roles', inQuery: { workspaceId: id.describe('Required by Drime, although its documentation does not say so') },
    scope: 'workspaces.read', risk: 'read', page: true, example: { workspaceId: 12 },
  },
  {
    id: 'workspaces.create', title: 'Create a workspace', keywords: 'new workspace team utwórz nowa przestrzeń obszar zespół',
    description: 'Creates an empty workspace.',
    method: 'POST', path: '/workspace', inBody: { name: text }, scope: 'workspaces.write', risk: 'write', example: { name: 'Projects' }, verify: workspaceNamed,
  },
  {
    id: 'workspaces.rename', title: 'Rename a workspace', keywords: 'workspace update name zmień nazwę przestrzeń obszar',
    description: 'Changes the name of a workspace.',
    method: 'PUT', path: '/workspace/{id}', inPath: { id }, inBody: { name: text }, scope: 'workspaces.write', risk: 'write', idempotent: true,
    example: { id: 12, name: 'Projects 2027' }, verify: workspaceNamed,
  },
  {
    id: 'workspaces.setAvatar', title: 'Set the workspace picture', keywords: 'workspace avatar image logo obrazek zdjęcie przestrzeń',
    description: 'Sets the picture of a workspace from a data URI.',
    method: 'POST', path: '/workspace/{id}/avatar', inPath: { id }, inBody: { avatar: z.string().startsWith('data:image/') }, scope: 'workspaces.write',
    risk: 'write', idempotent: true, example: { id: 12, avatar: 'data:image/png;base64,iVBORw0KGgo=' },
    verify: { none: 'Drime stores its own copy of the picture, so there is nothing to compare.' },
  },
  {
    id: 'workspaces.delete', title: 'Delete a workspace', keywords: 'remove workspace usuń skasuj przestrzeń obszar',
    description: 'Deletes a workspace with everything in it. Only its owner can do that. It cannot be undone.',
    method: 'DELETE', override: 'query', path: '/workspace/{id}', inPath: { id }, scope: 'workspaces.write', risk: 'destructive', idempotent: true, example: { id: 12 },
    preview: async (ctx) => {
      const found = (await workspaces(ctx)).find((workspace) => workspace.id === ctx.params.id);
      if (!found) throw new DrimeError('NOT_FOUND', `There is no workspace ${ctx.params.id}`);
      const stats = (await ctx.client.request({ path: '/workspace_files', query: { workspaceId: found.id }, signal: ctx.signal })) as Entry;
      return [`workspace "${found.name}" (id ${found.id}), ${found.members_count} member(s), ${stats.files} file(s), ${stats.size} bytes`];
    },
    verify: async (ctx) => [{ check: `workspace ${ctx.params.id} is gone`, ok: !(await workspaces(ctx)).some((workspace) => workspace.id === ctx.params.id) }],
  },

  // Files and folders
  {
    id: 'files.list', title: 'List or search files', keywords: 'list search find browse folder contents files trash starred shared recent lista szukaj znajdź pliki plik zawartość folderu kosz ulubione udostępnione ostatnie',
    description:
      'Entries of one folder (folderId; omit it for the main folder), or a search by name in one workspace (query). ' +
      'Filters: deletedOnly = trash, starredOnly, recentOnly, sharedOnly.',
    method: 'GET', path: '/drive/file-entries',
    inQuery: {
      folderId: id.optional().describe('Folder id; omit for the main folder'),
      query: text.optional().describe('Search text'),
      workspaceId,
      type: z.enum(['folder', 'image', 'text', 'audio', 'video', 'pdf']).optional(),
      deletedOnly: z.boolean().optional(), starredOnly: z.boolean().optional(), recentOnly: z.boolean().optional(), sharedOnly: z.boolean().optional(),
      page, perPage,
      orderBy: z.enum(['updated_at', 'created_at', 'name', 'file_size']).optional(), orderDir: z.enum(['asc', 'desc']).optional(),
    },
    scope: 'files.read', risk: 'read', page: true, example: { query: 'invoice', perPage: 50 },
    traps: [
      'Search is approximate: it returns entries whose names do not contain the text. Compare names before saying that a file was found.',
      'It covers one workspace. When the file is not there, ask the user whether to look in the other ones.',
      'Drime lists at most 20,000 entries per folder.',
    ],
  },
  {
    id: 'files.get', title: 'Show everything about one entry', keywords: 'file details info metadata entry szczegóły informacje plik folder metadane',
    description: 'All fields of a file or folder. Works for entries of every workspace.',
    method: 'GET', path: '/file-entries/{entryId}/model', inPath: { entryId }, scope: 'files.read', risk: 'read', full: true, example: { entryId: 123 },
  },
  {
    id: 'files.update', title: 'Rename an entry or change its description', keywords: 'rename name description zmień nazwę przemianuj opis plik folder',
    description: 'Changes the name or the description of a file or folder. Keep the extension in the name.',
    method: 'PUT', path: '/file-entries/{entryId}', inPath: { entryId }, inQuery: { workspaceId }, inBody: { name: text.optional(), description: z.string().optional() },
    scope: 'files.write', risk: 'write', idempotent: true, example: { entryId: 123, name: 'report-2027.pdf' },
    verify: async (ctx) => {
      const now = await orMissing(model(ctx, ctx.params.entryId));
      return ['name', 'description'].filter((field) => ctx.params[field] !== undefined).map((field) => ({ check: `${field} is as asked`, ok: now?.[field] === ctx.params[field] }));
    },
  },
  {
    id: 'files.move', title: 'Move entries', keywords: 'move relocate przenieś przesuń plik folder do folderu',
    description: 'Moves files and folders into another folder, also of another workspace (destinationId null = main folder of workspaceId).',
    method: 'POST', path: '/file-entries/move', inQuery: { workspaceId }, inBody: { entryIds, destinationId: folder },
    scope: 'files.write', risk: 'write', idempotent: true, settleMs: 30_000, example: { entryIds: [123], destinationId: 45 },
    traps: ['A file with the same name in the destination may be affected; list the destination first.'],
    verify: eachEntry('is in the destination', (entry, ctx) => entry !== undefined && (entry.parent_id ?? null) === ctx.params.destinationId && (entry.workspace_id ?? 0) === ctx.params.workspaceId),
  },
  {
    id: 'files.copy', title: 'Copy entries', keywords: 'copy duplicate clone kopiuj skopiuj duplikuj powiel plik folder',
    description: 'Copies files and folders. Drime names the copies itself, so read the names in the result.',
    method: 'POST', path: '/file-entries/duplicate', inQuery: { workspaceId }, inBody: { entryIds, destinationId: folder.optional() },
    scope: 'files.write', risk: 'write', settleMs: 60_000, example: { entryIds: [123], destinationId: 45 },
    traps: ['Drime copies the content of folders in the background. Do not delete the originals before every file is confirmed.'],
    verify: async (ctx, result) => {
      if (!Array.isArray(result?.entries)) return undefined;
      const checks: Check[] = [{ check: `${(ctx.params.entryIds as number[]).length} copies`, ok: result.entries.length === (ctx.params.entryIds as number[]).length }];
      const copies: Entry[] = [];
      for (const copy of result.entries as Entry[]) {
        const now = await orMissing(model(ctx, copy.id));
        if (now) copies.push(now);
        checks.push({ check: `copy "${copy.name}" is in the workspace`, ok: now !== undefined && (now.workspace_id ?? 0) === ctx.params.workspaceId });
      }
      const originals = await Promise.all((ctx.params.entryIds as number[]).map((entry) => model(ctx, entry)));
      // Drime answers before the content of a folder is copied.
      const [wanted, copied] = [await contents(ctx, originals), await contents(ctx, copies)];
      const more = wanted.all ? '' : ` (only the first ${MAX_FOLDERS} folders compared)`;
      checks.push({ check: `${copied.files} of ${wanted.files} files copied${more}`, ok: copied.files === wanted.files && copied.bytes === wanted.bytes });
      return checks;
    },
  },
  {
    id: 'files.trash', title: 'Move entries to the trash', keywords: 'delete remove trash bin usuń skasuj wyrzuć do kosza plik folder',
    description: 'The normal way to delete. The entries can be restored with files.restore.',
    method: 'POST', path: '/file-entries/delete', inBody: { entryIds }, fixed: { deleteForever: false },
    scope: 'files.write', risk: 'write', idempotent: true, example: { entryIds: [123] },
    verify: eachEntry('is in the trash', (entry) => Boolean(entry?.deleted_at)),
  },
  {
    id: 'files.restore', title: 'Restore entries from the trash', keywords: 'undelete recover restore przywróć odzyskaj z kosza plik',
    description: 'Puts trashed entries back where they were. Find them with files.list and deletedOnly.',
    method: 'POST', path: '/file-entries/restore', inBody: { entryIds }, scope: 'files.write', risk: 'write', idempotent: true, example: { entryIds: [123] },
    verify: eachEntry('is out of the trash', (entry) => entry !== undefined && !entry.deleted_at),
  },
  {
    id: 'files.deleteForever', title: 'Delete trashed entries for good', keywords: 'permanent delete purge usuń trwale na zawsze bezpowrotnie skasuj plik',
    description: 'Deletes entries that are already in the trash. It cannot be undone.',
    method: 'POST', path: '/file-entries/delete', inBody: { entryIds }, fixed: { deleteForever: true },
    scope: 'files.write', risk: 'destructive', idempotent: true, example: { entryIds: [123] },
    preview: async (ctx) => {
      const lines: string[] = [];
      for (const entry of ctx.params.entryIds as number[]) {
        const now = await model(ctx, entry);
        if (!now.deleted_at) throw new DrimeError('BAD_INPUT', `${describeEntry(now)} is not in the trash. Use files.trash first`);
        lines.push(describeEntry(now));
      }
      return lines;
    },
    verify: eachEntry('is gone', (entry) => entry === undefined),
  },
  {
    id: 'trash.empty', title: 'Empty the trash', keywords: 'empty trash purge opróżnij kosz wyczyść',
    description: 'Deletes everything in the trash for good. It cannot be undone.',
    method: 'POST', path: '/file-entries/delete', fixed: { entryIds: [], emptyTrash: true }, scope: 'files.write', risk: 'destructive', idempotent: true, example: {},
    preview: async (ctx) => {
      const lines: string[] = [];
      for (const space of [{ id: 0, name: 'personal' }, ...(await workspaces(ctx))]) {
        const trash = readPage(await ctx.client.request({ path: '/drive/file-entries', query: { deletedOnly: 1, workspaceId: space.id, perPage: 20 }, signal: ctx.signal }));
        if (trash.items.length === 0) continue;
        lines.push(`workspace "${space.name}": ${trash.total ?? trash.items.length} entries, for example ${trash.items.slice(0, 5).map((entry) => (entry as Entry).name).join(', ')}`);
      }
      if (lines.length === 0) throw new DrimeError('BAD_INPUT', 'The trash is already empty');
      return lines;
    },
    traps: ['Not confirmed: whether it empties the trash of every workspace or only the personal one. The preview lists all of them.'],
    verify: async (ctx) => {
      const trash = readPage(await ctx.client.request({ path: '/drive/file-entries', query: { deletedOnly: 1, workspaceId: 0, perPage: 1 }, signal: ctx.signal }));
      return [{ check: 'the personal trash is empty', ok: trash.items.length === 0 }];
    },
  },
  {
    id: 'files.star', title: 'Star entries', keywords: 'favorite favourite star gwiazdka ulubione oznacz',
    description: 'Marks files and folders as starred.',
    method: 'POST', path: '/file-entries/star', inBody: { entryIds }, scope: 'files.write', risk: 'write', idempotent: true, settleMs: 15_000, example: { entryIds: [123] }, verify: starred(true),
  },
  {
    id: 'files.unstar', title: 'Remove the star from entries', keywords: 'unfavorite unstar usuń gwiazdkę z ulubionych odznacz',
    description: 'Removes the star from files and folders.',
    method: 'POST', path: '/file-entries/unstar', inBody: { entryIds }, scope: 'files.write', risk: 'write', idempotent: true, settleMs: 15_000, example: { entryIds: [123] }, verify: starred(false),
  },
  {
    id: 'files.extract', title: 'Unpack a ZIP file', keywords: 'unzip extract archive rozpakuj wypakuj zip archiwum',
    description: 'Unpacks a ZIP that is already in Drime into a folder.',
    method: 'POST', path: '/file-entries/{entryId}/extract', inPath: { entryId }, inQuery: { workspaceId },
    inBody: { parentId: id.describe('Folder for the contents'), password: text.optional() },
    scope: 'files.write', risk: 'write', example: { entryId: 123, parentId: 45 },
    verify: { none: 'Drime does not say which entries it created. List the folder to see them.' },
  },
  {
    id: 'files.convert', title: 'Convert a file to another format', keywords: 'convert format jpg png pdf konwertuj zamień format przekonwertuj',
    description: 'Converts a file, given by its Drime URL, on the server.',
    method: 'POST', path: '/entry/convert', inQuery: { workspaceId }, inBody: { url: z.url(), filename: text, outputformat: text },
    scope: 'files.write', risk: 'write', example: { url: 'https://app.drime.cloud/storage/photo.jpg', filename: 'photo.jpg', outputformat: 'png' },
    traps: ['The answer is not documented, and the conversion may still be running when it arrives.'],
    verify: { none: 'Drime does not document what it returns. List the folder to see the new file.' },
  },
  {
    id: 'files.setMetadata', title: 'Set the modification time or EXIF of a file', keywords: 'modified date time exif metadata data modyfikacji czas metadane',
    description: 'Changes metadata without sending the file again. Give lastModified, exifData or both.',
    method: 'POST', path: '/file-entries/{entryId}/metadata', inPath: { entryId },
    inBody: { lastModified: z.number().int().optional().describe('Milliseconds since 1970'), exifData: text.optional().describe('JSON as text, or base64'), livePhotoCID: text.optional() },
    scope: 'files.write', risk: 'write', idempotent: true, example: { entryId: 123, lastModified: 1798761600000 },
    verify: { none: 'Drime answers with "updated"; how it shows the stored values was not confirmed.' },
  },
  {
    id: 'files.verifyIntegrity', title: 'Compare a stored file with a SHA-256', keywords: 'checksum hash sha256 integrity suma kontrolna sprawdź plik zgodność',
    description: 'Drime reads the stored file, computes its SHA-256 and compares it. It also saves the computed value as file_hash.',
    method: 'POST', path: '/file-entries/{entryId}/verify-integrity', inPath: { entryId }, inBody: { sha256: z.string().regex(/^[0-9a-f]{64}$/i, '64 hex digits') },
    scope: 'files.write', risk: 'read', example: { entryId: 123, sha256: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08' },
  },
  {
    id: 'files.findByHash', title: 'Check if this content is already in Drime', keywords: 'duplicate hash exists dedup duplikat czy istnieje suma',
    description: 'Looks for a file with a given SHA-256.',
    method: 'POST', path: '/file-entries/hash/check', inBody: { fileHash: z.string().regex(/^[0-9a-f]{64}$/, '64 lower-case hex digits'), workspaceId },
    scope: 'files.read', risk: 'read', example: { fileHash: '9f86d081884c7d659a2feaa0c55ad015a3bf4f1b2b0b822cd15d6c15b0f00a08' },
    traps: ['A new upload has no stored hash until files.verifyIntegrity runs, so "not found" does not prove that the content is missing.'],
  },
  {
    id: 'files.backups', title: 'List earlier versions of a file', keywords: 'versions history backup wersje historia kopie poprzednie plik',
    description: 'Backup history of one file. It may be empty.',
    method: 'GET', path: '/file-backup', inQuery: { file_id: entryId, userId: id.describe('From account.me. Drime answers 500 without it'), perPage, workspaceId }, scope: 'files.read', risk: 'read', page: true,
    example: { file_id: 123, userId: 7 },
  },
  {
    id: 'files.freeName', title: 'Suggest a free name', keywords: 'available name conflict wolna nazwa zajęta kolizja',
    description: 'Gives a name that is not taken in the folder, for example "file (1).txt".',
    method: 'POST', path: '/entry/getAvailableName', inBody: { name: text, parentId: folder.optional(), workspaceId }, scope: 'files.write', risk: 'read',
    example: { name: 'file.txt', parentId: 45 },
  },
  {
    id: 'files.checkNames', title: 'Check which names are taken', keywords: 'validate upload duplicates names sprawdź nazwy zajęte duplikaty',
    description: 'Says which of the planned uploads would hit an existing name.',
    method: 'POST', path: '/uploads/validate', inQuery: { workspaceId },
    inBody: { files: z.array(z.object({ name: text, size: z.number().int().nonnegative(), relativePath: z.string() })).min(1) },
    scope: 'files.write', risk: 'read', example: { files: [{ name: 'a.txt', size: 10, relativePath: 'Inbox/a.txt' }] },
  },
  {
    id: 'folders.create', title: 'Create a folder', keywords: 'new folder directory mkdir utwórz stwórz nowy folder katalog',
    description: 'Creates one folder (parentId null = main folder).',
    method: 'POST', path: '/folders', inQuery: { workspaceId }, inBody: { name: text, parentId: folder }, scope: 'folders.write', risk: 'write',
    example: { name: 'Invoices', parentId: null },
    verify: async (ctx, result) => {
      if (!result?.folder?.id) return undefined;
      const now = await orMissing(model(ctx, result.folder.id));
      return [
        { check: 'folder exists with this name', ok: now?.name === ctx.params.name },
        { check: 'folder is in the right place', ok: now !== undefined && (now.parent_id ?? null) === ctx.params.parentId },
      ];
    },
  },
  {
    id: 'folders.count', title: 'Count items in a folder', keywords: 'number items folder ile elementów liczba folder',
    description: 'Number of items directly in a folder.',
    method: 'GET', path: '/folders/{folderId}/count', inPath: { folderId: id }, scope: 'folders.read', risk: 'read', example: { folderId: 45 },
  },
  {
    id: 'folders.path', title: 'Show where a folder is', keywords: 'path breadcrumbs parents ścieżka gdzie jest folder nadrzędne',
    description: 'The folder with all folders above it. Needs the hash, not the id.',
    method: 'GET', path: '/folders/{folderHash}/path', inPath: { folderHash: text }, scope: 'folders.read', risk: 'read', example: { folderHash: 'MTIzNHw' },
  },
  {
    id: 'folders.tree', title: 'List all folders', keywords: 'all folders tree drzewo wszystkie foldery katalogi',
    description: 'Every folder of one workspace. userId comes from account.me.',
    method: 'GET', path: '/users/{userId}/folders', inPath: { userId: id }, inQuery: { workspaceId }, scope: 'folders.read', risk: 'read', example: { userId: 7 },
  },
  {
    id: 'tags.list', title: 'List tags', keywords: 'tags labels tagi etykiety',
    description: 'Tags that can be put on files.',
    method: 'GET', path: '/file-entry-tags', inQuery: { query: text.optional() }, scope: 'tags.read', risk: 'read', example: {},
  },

  // Sharing
  {
    id: 'sharing.invite', title: 'Share an entry with people', keywords: 'share invite people email udostępnij osobie użytkownikowi zaproś email plik folder',
    description: 'Gives people access by e-mail address. For a link that anybody can open use links.create.',
    method: 'POST', path: '/file-entries/{entryId}/share', inPath: { entryId }, inBody: { emails: z.array(z.email()).min(1), permissions },
    scope: 'sharing.write', risk: 'write', example: { entryId: 123, emails: ['anna@example.com'], permissions: ['view'] }, verify: PEOPLE,
  },
  {
    id: 'sharing.setPermissions', title: 'Change what a person may do', keywords: 'permissions access change uprawnienia dostęp zmień osoba udostępnianie',
    description: 'Changes the rights of one person the entry is already shared with.',
    method: 'PUT', path: '/file-entries/{entryId}/change-permissions', inPath: { entryId }, inBody: { userId: id, permissions },
    scope: 'sharing.write', risk: 'write', idempotent: true, example: { entryId: 123, userId: 7, permissions: ['view', 'download'] }, verify: PEOPLE,
  },
  {
    id: 'sharing.remove', title: 'Stop sharing with a person', keywords: 'unshare revoke access cofnij odbierz dostęp przestań udostępniać osoba',
    description: 'Takes the access away from one person ("me" = leave something shared with you).',
    method: 'POST', path: '/file-entries/{entryId}/unshare', inPath: { entryId }, inBody: { userId: z.union([id, z.literal('me')]) },
    scope: 'sharing.write', risk: 'write', idempotent: true, example: { entryId: 123, userId: 7 }, verify: PEOPLE,
  },
  {
    id: 'links.get', title: 'Show the link of an entry', keywords: 'link url shareable pokaż link udostępniania adres',
    description: 'The public link with its settings. NOT_FOUND means that the entry has no link.',
    method: 'GET', path: '/file-entries/{entryId}/shareable-link', inPath: { entryId }, scope: 'sharing.read', risk: 'read', example: { entryId: 123 },
  },
  {
    id: 'links.create', title: 'Create a share link', keywords: 'share link public url udostępnij link publiczny utwórz adres plik folder',
    description: 'Creates a public link to a file or folder. Everybody who has it can open the entry.',
    method: 'POST', path: '/file-entries/{entryId}/shareable-link', inPath: { entryId },
    inBody: { password: text.optional(), expiresAt: linkDate.optional(), allowEdit: z.boolean().optional(), allowDownload: z.boolean().optional() },
    scope: 'sharing.write', risk: 'write', example: { entryId: 123, allowDownload: true }, verify: linkHas,
  },
  {
    id: 'links.update', title: 'Change a share link', keywords: 'link password expiry hasło wygaśnięcie zmień ustawienia link udostępniania',
    description: 'Changes the settings of an existing public link. password null removes the password.',
    method: 'PUT', path: '/file-entries/{entryId}/shareable-link', inPath: { entryId },
    inBody: { password: text.nullable().optional(), expiresAt: linkDate.nullable().optional(), allowEdit: z.boolean().optional(), allowDownload: z.boolean().optional() },
    scope: 'sharing.write', risk: 'write', idempotent: true, example: { entryId: 123, allowDownload: false }, verify: linkHas,
  },
  {
    id: 'links.delete', title: 'Delete a share link', keywords: 'remove link unpublish usuń link skasuj przestań udostępniać publicznie',
    description: 'Deletes the public link; the old address stops working for good. The file itself stays.',
    method: 'DELETE', path: '/file-entries/{entryId}/shareable-link', inPath: { entryId }, scope: 'sharing.write', risk: 'destructive', idempotent: true, example: { entryId: 123 },
    preview: async (ctx) => {
      if (!(await link(ctx))) throw new DrimeError('NOT_FOUND', 'This entry has no share link');
      return [`the public link to ${describeEntry(await model(ctx, ctx.params.entryId))}`];
    },
    verify: async (ctx) => [{ check: 'the link is gone', ok: (await link(ctx)) === undefined }],
  },

  // Tracking and notes
  {
    id: 'tracking.list', title: 'List tracked files', keywords: 'tracking send track śledzenie śledzone pliki',
    description: 'Files for which Drime records who opened them.',
    method: 'GET', path: '/track/all', inQuery: { workspaceId, page, perPage }, scope: 'track.read', risk: 'read', page: true, example: {},
  },
  {
    id: 'tracking.stats', title: 'Show who opened a tracked file', keywords: 'views opened statistics kto otworzył wyświetlenia statystyki śledzenie',
    description: 'Views and downloads of one tracked file, with place and time.',
    method: 'GET', path: '/track/infos/{entryId}', inPath: { entryId }, inQuery: { workspaceId }, scope: 'track.read', risk: 'read', example: { entryId: 123 },
  },
  {
    id: 'tracking.set', title: 'Turn tracking of a file on or off', keywords: 'track enable disable włącz wyłącz śledzenie plik',
    description: 'Starts or stops recording who opens a file.',
    method: 'POST', path: '/track/setTracked', inBody: { file_id: entryId, tracked: z.boolean() }, scope: 'track.write', risk: 'write', idempotent: true,
    example: { file_id: 123, tracked: true }, verify: { none: 'Drime answers with "updated"; how the file shows it was not confirmed.' },
  },
  {
    id: 'notes.list', title: 'List notes', keywords: 'notes notatki lista',
    description: 'All notes of the user.',
    method: 'GET', path: '/notes', scope: '(not documented)', risk: 'read', example: {},
  },
  {
    id: 'notes.get', title: 'Read a note', keywords: 'note read notatka przeczytaj pokaż',
    description: 'Title and text of one note.',
    method: 'GET', path: '/getNote/{id}', inPath: { id }, scope: '(not documented)', risk: 'read', example: { id: 5 },
  },
  {
    id: 'notes.create', title: 'Create a note', keywords: 'new note write notatka utwórz zapisz nowa',
    description: 'Creates a note.',
    method: 'POST', path: '/notes/create', inBody: { title: text, body: z.string() }, scope: '(not documented)', risk: 'write', example: { title: 'Ideas', body: 'First idea' },
    verify: async (ctx, result) => {
      if (!result?.note?.id) return undefined;
      const now = (await ctx.client.request({ path: `/getNote/${result.note.id}`, signal: ctx.signal })) as Entry;
      return [{ check: 'note exists with this title', ok: (now.data ?? now).title === ctx.params.title }];
    },
  },
];

const VAULT = 'Vault is encrypted on the user\'s device and is left out of version 1 (PLAN, answer P4).';
const UPLOAD = 'A step of sending or fetching file content, which a model cannot do by itself; part of drime_upload and drime_download.';

/** Documented routes that drime_run does not offer, with the reason. */
export const EXCLUDED: Record<string, string> = {
  'DELETE /file-entries': 'Outdated; the same as POST /file-entries/delete.',
  'GET /track/infos/{id}': 'The same address as GET /track/infos/{entryId}.',
  'GET /vault': VAULT, 'POST /vault/create': VAULT, 'GET /vault/file-entries': VAULT, 'GET /vault/entries': VAULT,
  'POST /vault/file-entries/move': VAULT, 'POST /vault/delete-entries': VAULT, 'GET /vault/entries/download/{entryId}': VAULT,
  'PUT /vault/{entryId}': VAULT, 'POST /vault/{entryId}': VAULT,
  'POST /uploads': UPLOAD, 'POST /s3/simple/presign': UPLOAD, 'POST /s3/entries': UPLOAD, 'POST /s3/multipart/create': UPLOAD,
  'POST /s3/multipart/batch-sign-part-urls': UPLOAD, 'POST /s3/multipart/complete': UPLOAD, 'POST /s3/multipart/abort': UPLOAD,
  'POST /s3/multipart/get-uploaded-parts': UPLOAD, 'GET /file-entries/download/{hash}': UPLOAD,
};
