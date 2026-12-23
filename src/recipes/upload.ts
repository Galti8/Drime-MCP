import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import { open, type FileHandle } from 'node:fs/promises';
import path from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { readPrefs } from '../config/prefs.ts';
import { compactEntry } from '../format/shape.ts';
import { putPart, type DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { checkLocalPath } from '../local/guard.ts';
import { progressReporter } from '../mcp/progress.ts';
import { fold } from '../registry/search.ts';
import type { Check, OpContext } from '../registry/types.ts';
import type { Envelope } from '../result/envelope.ts';
import type { Call, Reply } from '../result/execute.ts';
import { record } from '../result/journal.ts';
import { inTurn } from '../result/turns.ts';
import { settle } from '../result/verify.ts';
import { expandPlace, getEntry, listFolder, nameTaken, resolveFolder, type Entry, type Found, type Ref } from './path.ts';
import { uploadFolder } from './upload-folder.ts';
import { remind } from './workflows.ts';
import { workspaceName } from './workspaces.ts';

export interface UploadInput {
  localPath?: string;
  text?: string;
  base64?: string;
  destination?: Ref;
  name?: string;
  onConflict?: 'fail' | 'skip' | 'rename';
  verify?: 'basic' | 'full';
  workspace?: number;
}

/** Bytes to send, from memory or from an open file. */
interface Source {
  size: number;
  read: (start: number, length: number) => Promise<Uint8Array<ArrayBuffer>>;
  /** Did the file stay as it was when the upload started? */
  unchanged: () => Promise<boolean>;
  close: () => Promise<void>;
}

const MB = 1024 * 1024;
/** Above this Drime wants the file in parts; parts have at least this size, and at most 10,000 of them are allowed. */
const PART = 5 * MB;
const MAX_PARTS = 10_000;
const PARALLEL = 4;

const TYPES: Record<string, string> = {
  pdf: 'application/pdf', txt: 'text/plain', md: 'text/markdown', csv: 'text/csv', html: 'text/html', json: 'application/json', xml: 'application/xml',
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', heic: 'image/heic',
  mp3: 'audio/mpeg', wav: 'audio/wav', m4a: 'audio/mp4', flac: 'audio/flac', mp4: 'video/mp4', mov: 'video/quicktime', mkv: 'video/x-matroska', webm: 'video/webm',
  zip: 'application/zip', doc: 'application/msword', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  xls: 'application/vnd.ms-excel', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ppt: 'application/vnd.ms-powerpoint', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};
const extensionOf = (name: string) => path.extname(name).slice(1).toLowerCase();
const mimeOf = (name: string) => TYPES[extensionOf(name)] ?? 'application/octet-stream';

export function checkName(name: string): string {
  const clean = name.normalize('NFC');
  if (!clean || clean !== clean.trim() || clean === '.' || clean === '..' || /[\\/\x00-\x1f\x7f]/.test(clean) || Buffer.byteLength(clean) > 255) {
    throw new DrimeError('BAD_INPUT', `${JSON.stringify(name)} cannot be a file name: no slashes, control characters or outer spaces, at most 255 bytes`);
  }
  return clean;
}

function fromMemory(data: Uint8Array<ArrayBuffer>): Source {
  return { size: data.length, read: async (start, length) => data.subarray(start, start + length), unchanged: async () => true, close: async () => {} };
}

export async function fromFile(localPath: string): Promise<Source> {
  const real = checkLocalPath(expandPlace(localPath, 'local'), 'read', readPrefs().localAccess);
  let handle: FileHandle;
  try {
    handle = await open(real, 'r');
  } catch (error) {
    throw new DrimeError('LOCAL_ERROR', `The file cannot be opened (${(error as NodeJS.ErrnoException).code}): ${localPath}`);
  }
  const before = await handle.stat();
  if (!before.isFile()) {
    await handle.close();
    throw new DrimeError('BAD_INPUT', `Not a file: ${localPath}`);
  }
  return {
    size: before.size,
    async read(start, length) {
      const buffer = new Uint8Array(length);
      let filled = 0;
      while (filled < length) {
        const { bytesRead } = await handle.read(buffer, filled, length - filled, start + filled).catch((error) => {
          throw new DrimeError('LOCAL_ERROR', `The file cannot be read (${error.code}): ${localPath}`);
        });
        if (bytesRead === 0) throw new DrimeError('LOCAL_ERROR', 'The file became shorter during the upload');
        filled += bytesRead;
      }
      return buffer;
    },
    async unchanged() {
      const now = await handle.stat();
      return now.size === before.size && now.mtimeMs === before.mtimeMs;
    },
    close: () => handle.close(),
  };
}

async function openSource({ localPath, text, base64, name }: UploadInput): Promise<{ source: Source; name: string }> {
  if ([localPath, text, base64].filter((value) => value !== undefined).length !== 1) {
    throw new DrimeError('BAD_INPUT', 'Give exactly one of localPath, text and base64');
  }
  if (localPath !== undefined) {
    const checked = checkName(name ?? path.basename(localPath));
    return { source: await fromFile(localPath), name: checked };
  }
  if (name === undefined) throw new DrimeError('BAD_INPUT', 'text and base64 need a name for the new file');
  if (base64 !== undefined && !/^[A-Za-z0-9+/\s]*={0,2}\s*$/.test(base64)) throw new DrimeError('BAD_INPUT', 'base64 is not valid');
  return { source: fromMemory(new Uint8Array(Buffer.from(text ?? base64!, text === undefined ? 'base64' : 'utf8'))), name: checkName(name) };
}

/**
 * One turn per name in a folder, shared by uploads, moves and renames, so that "is the name free" stays true until the write.
 * Several names are taken in sorted order: two callers can never wait for each other.
 * shortcut: the new name that onConflict "rename" picks is not held, take it too if such collisions show up.
 */
export function nameTurn<T>(folder: Pick<Found, 'id' | 'workspaceId'>, names: string[], work: () => Promise<T>): Promise<T> {
  const keys = [...new Set(names.map(fold))].sort();
  return keys.reduceRight((inner, name) => () => inTurn(`upload ${folder.workspaceId} ${folder.id} ${name}`, inner), work)();
}

/** "report.pdf" → "report (1).pdf", the first one that is free */
export function freeName(name: string, taken: Set<string>): string {
  const { name: stem, ext } = path.parse(name);
  for (let number = 1; ; number++) {
    const candidate = `${stem} (${number})${ext}`;
    if (!taken.has(fold(candidate))) return candidate;
  }
}

interface Target {
  client: DrimeClient;
  folder: Found;
  name: string;
  signal: AbortSignal;
}

const changed = () => new DrimeError('LOCAL_ERROR', 'The file changed during the upload, so it was not stored');

async function sendWhole({ client, folder, name, signal }: Target, source: Source): Promise<Entry> {
  const form = new FormData();
  form.set('file', new Blob([await source.read(0, source.size)], { type: mimeOf(name) }), name);
  if (!(await source.unchanged())) throw changed();
  if (folder.id !== null) form.set('parentId', String(folder.id));
  form.set('relativePath', name);
  form.set('workspaceId', String(folder.workspaceId));
  return ((await client.request({ method: 'POST', path: '/uploads', body: form, into: [folder.workspaceId], signal, timeoutMs: 300_000 })) as { fileEntry: Entry }).fileEntry;
}

async function sendParts({ client, folder, name, signal }: Target, source: Source, progress: (done: number, total: number) => void): Promise<Entry> {
  const post = (route: string, body: Record<string, unknown>, extra = {}) => client.request({ method: 'POST', path: route, body, into: [folder.workspaceId], signal, ...extra }) as Promise<any>;
  const place = { parentId: folder.id, relativePath: name, workspaceId: folder.workspaceId };
  const extension = extensionOf(name) || 'bin';
  // Nothing shows up in Drime before /s3/entries, so repeating this step only leaves an unused upload behind.
  const { key, uploadId } = await post('/s3/multipart/create', { filename: name, mime: mimeOf(name), size: source.size, extension, ...place }, { idempotent: true });
  // One failed part stops the others.
  const stop = new AbortController();
  const either = AbortSignal.any([signal, stop.signal]);
  try {
    const partSize = Math.max(PART, Math.ceil(source.size / MAX_PARTS));
    const count = Math.ceil(source.size / partSize);
    const parts: Array<{ PartNumber: number; ETag: string }> = [];
    let next = 1;
    let sent = 0;
    const worker = async () => {
      while (next <= count) {
        const number = next++;
        const start = (number - 1) * partSize;
        const data = await source.read(start, Math.min(partSize, source.size - start));
        for (let attempt = 0; ; attempt++) {
          try {
            // A new address for every attempt: the old one may have expired.
            const { urls } = await post('/s3/multipart/batch-sign-part-urls', { key, uploadId, partNumbers: [number] }, { idempotent: true, signal: either });
            parts.push({ PartNumber: number, ETag: await putPart(urls[0].url, data, either) });
            break;
          } catch (error) {
            if (!(error instanceof DrimeError) || error.code !== 'SERVER_ERROR' || attempt === 3) throw error;
            await delay(500 * 2 ** attempt, undefined, { signal: either });
          }
        }
        progress((sent += data.length), source.size);
      }
    };
    const workers = Array.from({ length: Math.min(PARALLEL, count) }, () =>
      worker().catch((error) => {
        stop.abort();
        throw error;
      }),
    );
    // The first rejection is the real reason; the rest are only stopped by it.
    await Promise.all(workers).finally(() => Promise.allSettled(workers));
    if (!(await source.unchanged())) throw changed();
    // Sending took a while, and Drime would replace a file that got this name meanwhile.
    if ((await nameTaken(client, folder, name, signal)).taken) throw new DrimeError('CONFLICT', `A file called "${name}" appeared in this folder during the upload, so yours was not stored`);
    parts.sort((a, b) => a.PartNumber - b.PartNumber);
    await post('/s3/multipart/complete', { key, uploadId, parts }, { timeoutMs: 300_000 });
  } catch (error) {
    // Its own signal: after a cancelled call the old one would stop this too.
    await post('/s3/multipart/abort', { key, uploadId }, { signal: AbortSignal.timeout(10_000), idempotent: true }).catch(() => {});
    throw error;
  }
  const { fileEntry } = await post('/s3/entries', {
    filename: String(key).split('/').at(-1), size: source.size, clientName: name, clientMime: mimeOf(name), clientExtension: extension, ...place,
  });
  return fileEntry;
}

/** Sends one file under a name that was free a moment ago, and finds out what happened when Drime's answer is unclear. */
export async function sendFile(target: Target, source: Source, progress: (done: number, total: number) => void): Promise<{ entry: Entry; warning?: string }> {
  try {
    return { entry: source.size > PART ? await sendParts(target, source, progress) : await sendWhole(target, source) };
  } catch (error) {
    if (!(error instanceof DrimeError) || error.code !== 'UNCERTAIN') throw error;
    // The name was free, so a file with it and the right size is ours.
    const entry = (await listFolder(target.client, target.folder, target.signal)).items.find((item) => item.name === target.name && item.file_size === source.size);
    if (!entry) throw error;
    return { entry, warning: `Drime answered: ${error.message}. The file is there anyway.` };
  }
}

export async function sha256Of(source: Source): Promise<string> {
  const hash = createHash('sha256');
  for (let start = 0; start < source.size; start += PART) hash.update(await source.read(start, Math.min(PART, source.size - start)));
  return hash.digest('hex');
}

/** The local folder to send, or undefined when it is a file. */
function localFolder(localPath: string | undefined): string | undefined {
  if (localPath === undefined) return undefined;
  const real = checkLocalPath(expandPlace(localPath, 'local'), 'read', readPrefs().localAccess);
  return statSync(real, { throwIfNoEntry: false })?.isDirectory() ? real : undefined;
}

export async function upload(call: Call, input: UploadInput): Promise<Reply> {
  const { client, mcp } = call;
  const signal = mcp.mcpReq.signal;
  const prefs = readPrefs();
  const top = input.text === undefined && input.base64 === undefined ? localFolder(input.localPath) : undefined;
  const opened = top ? { source: undefined, name: checkName(input.name ?? path.basename(top)) } : await openSource(input);
  const { source } = opened;
  let { name } = opened;
  try {
    const destination = input.destination ?? prefs.uploadFolder ?? '/';
    const from = input.destination !== undefined ? '' : prefs.uploadFolder ? ' (prefs.uploadFolder)' : ' (default: main folder)';
    const folder = await resolveFolder(client, destination, input.workspace, signal);
    const where = { destination: `${folder.entry?.name ?? 'main folder'}${from}`, workspace: await workspaceName(client, folder.workspaceId, signal) };

    return await nameTurn<Reply>(folder, [name], async () => {
      const { taken, names } = await nameTaken(client, folder, name, signal);
      const onConflict = input.onConflict ?? prefs.onConflict ?? 'fail';
      const warnings: string[] = [];
      if (taken && onConflict === 'fail') {
        throw new DrimeError('CONFLICT', `"${taken.name}" already exists in this folder${source ? '; Drime would replace it' : ''}`, undefined, { existing: compactEntry(taken), onConflict: ['rename', 'skip'] });
      }
      if (taken && onConflict === 'skip') {
        return { status: 'skipped', action: 'upload', result: { ...where, existing: compactEntry(taken) }, warnings: ['An entry with this name already exists, so nothing was sent.'] };
      }
      if (taken) {
        warnings.push(`"${name}" was taken, so the ${source ? 'file' : 'folder'} got a new name.`);
        name = freeName(name, names);
      }
      const full = (input.verify ?? prefs.verify) === 'full';
      if (!source) {
        const sent = await uploadFolder(call, top!, folder, name, full, where, warnings);
        return await remind(call, sent, { action: 'upload', workspaceId: folder.workspaceId, folder: folder.id, items: [{ id: (sent.result as { id: number }).id, name, type: 'folder' }] });
      }

      const started = Date.now();
      const target: Target = { client, folder, name, signal };
      const journal = (status: string, entry?: Entry, passed?: boolean | null) =>
        record('upload', { entryId: entry?.id, name, parentId: folder.id, workspaceId: folder.workspaceId, localPath: input.localPath }, started, status, passed);
      let entry: Entry | undefined;
      try {
        const sent = await sendFile(target, source, progressReporter(mcp));
        entry = sent.entry;
        if (sent.warning) warnings.push(sent.warning);
        const { id } = entry;
        const ctx: OpContext = { client, params: {}, signal };
        const checks =
          (await settle(async () => {
            const now = await getEntry(client, id, signal);
            return [
              { check: `size ${now.file_size} = ${source.size}`, ok: now.file_size === source.size },
              { check: 'folder', ok: (now.parent_id ?? null) === folder.id },
              { check: `name "${now.name}"`, ok: now.name === name },
            ];
          }, ctx, undefined)) ?? [];
        if (full) checks.push(await compareHash(client, id, await sha256Of(source), signal));
        const passed = checks.every(({ ok }) => ok);
        const status = passed ? 'done' : 'partial';
        journal(status, entry, passed);
        const answer: Envelope = {
          status, action: 'upload', verified: { passed, checks }, result: { ...where, file: compactEntry(entry) }, warnings: warnings.length > 0 ? warnings : undefined,
          next: passed ? undefined : `"${name}" was sent, but the check does not agree. Look at it before sending it again.`,
        };
        return await remind(call, answer, { action: 'upload', workspaceId: folder.workspaceId, folder: folder.id, items: [entry] });
      } catch (error) {
        journal(signal.aborted ? (entry ? 'uncertain' : 'cancelled') : error instanceof DrimeError ? error.code : 'error', entry);
        throw error;
      }
    });
  } finally {
    await source?.close();
  }
}

export async function compareHash(client: DrimeClient, id: number, sha256: string, signal: AbortSignal): Promise<Check> {
  const { verified } = (await client.request({
    method: 'POST', path: `/file-entries/${id}/verify-integrity`, body: { sha256 }, into: 'none', idempotent: true, timeoutMs: 300_000, signal,
  })) as { verified?: boolean };
  return { check: 'SHA-256 computed by Drime', ok: verified === true };
}
