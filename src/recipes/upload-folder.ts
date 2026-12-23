import { readdir } from 'node:fs/promises';
import path from 'node:path';
import { readPrefs } from '../config/prefs.ts';
import { DrimeError } from '../http/errors.ts';
import { checkLocalPath } from '../local/guard.ts';
import { progressReporter } from '../mcp/progress.ts';
import type { Check } from '../registry/types.ts';
import type { Envelope } from '../result/envelope.ts';
import type { Call } from '../result/execute.ts';
import { record } from '../result/journal.ts';
import { settle } from '../result/verify.ts';
import { listFolder, type Entry, type Found } from './path.ts';
import { checkName, compareHash, fromFile, sendFile, sha256Of } from './upload.ts';

const MAX_FILES = 5000;
const PARALLEL = 4;
/** After this many failures something general is wrong, for example no space left. */
const GIVE_UP = 10;

interface LocalFile {
  local: string;
  /** Parent folder relative to the sent one, with "/"; "" is the sent folder itself. */
  dir: string;
  name: string;
  size?: number;
}

/** Everything in a folder, parents before children. Links are not followed: they could lead out of the folder. */
async function scan(top: string): Promise<{ dirs: string[]; files: LocalFile[]; skipped: string[] }> {
  const access = readPrefs().localAccess;
  const dirs = [''];
  const files: LocalFile[] = [];
  const skipped: string[] = [];
  for (const dir of dirs) {
    const items = await readdir(path.join(top, dir), { withFileTypes: true }).catch((error) => {
      if (dir === '') throw new DrimeError('LOCAL_ERROR', `The folder cannot be read (${error.code})`);
      skipped.push(`${dir}/: cannot be read (${error.code})`);
      return [];
    });
    for (const item of items) {
      const relative = dir ? `${dir}/${item.name}` : item.name;
      const local = path.join(top, relative);
      if (!item.isFile() && !item.isDirectory()) {
        skipped.push(`${relative}: a link or special file`);
        continue;
      }
      try {
        checkName(item.name);
        checkLocalPath(local, 'read', access);
      } catch (error) {
        if (!(error instanceof DrimeError)) throw error;
        skipped.push(`${relative}: ${error.message}`);
        continue;
      }
      if (item.isDirectory()) dirs.push(relative);
      else files.push({ local, dir, name: item.name.normalize('NFC') });
      if (files.length + dirs.length > MAX_FILES) throw new DrimeError('BAD_INPUT', `The folder has over ${MAX_FILES} files and folders. Send its subfolders one by one`);
    }
  }
  return { dirs, files, skipped };
}

/** Sends a whole local folder as a new Drime folder. It never mixes with an existing one, so nothing can be replaced. */
export async function uploadFolder({ client, mcp }: Call, top: string, destination: Found, name: string, full: boolean, where: object, warnings: string[]): Promise<Envelope> {
  const { signal } = mcp.mcpReq;
  const { dirs, files, skipped } = await scan(top);
  const started = Date.now();
  const failed: string[] = [];
  const folders = new Map<string, Entry>();
  const sent = new Map<string, Map<string, number>>();
  const progress = progressReporter(mcp);
  const finish = (status: string, passed?: boolean) =>
    record('upload', { name: `${name}/`, entryId: folders.get('')?.id, workspaceId: destination.workspaceId, localPath: top }, started, status, passed);
  try {
    for (const dir of dirs) {
      const parentId = dir === '' ? destination.id : folders.get(dir.split('/').slice(0, -1).join('/'))!.id;
      const { folder } = (await client.request({
        method: 'POST', path: '/folders', query: { workspaceId: destination.workspaceId }, into: [destination.workspaceId], signal,
        body: { name: dir === '' ? name : dir.split('/').at(-1)!.normalize('NFC'), parentId },
      })) as { folder: Entry };
      folders.set(dir, folder);
      sent.set(dir, new Map());
    }
    let next = 0;
    let ready = 0;
    const worker = async () => {
      while (next < files.length && failed.length < GIVE_UP) {
        const file = files[next++]!;
        const relative = file.dir ? `${file.dir}/${file.name}` : file.name;
        try {
          const source = await fromFile(file.local);
          try {
            const target = { client, folder: { id: folders.get(file.dir)!.id, workspaceId: destination.workspaceId, isFolder: true }, name: file.name, signal };
            const { entry } = await sendFile(target, source, () => {});
            sent.get(file.dir)!.set(file.name, source.size);
            if (full && !(await compareHash(client, entry.id, await sha256Of(source), signal)).ok) failed.push(`${relative}: SHA-256 differs`);
          } finally {
            await source.close();
          }
        } catch (error) {
          signal.throwIfAborted();
          if (!(error instanceof DrimeError)) throw error;
          failed.push(`${relative}: ${error.message}`);
        }
        progress(++ready, files.length);
      }
    };
    await Promise.all(Array.from({ length: PARALLEL }, worker));
    if (failed.length >= GIVE_UP) failed.push(`${files.length - ready} more files were not tried`);

    const checks = (await settle(
      async () => {
        let good = 0;
        for (const [dir, wanted] of sent) {
          const { items } = await listFolder(client, { id: folders.get(dir)!.id, workspaceId: destination.workspaceId }, signal);
          good += items.filter((item) => item.type !== 'folder' && wanted.get(item.name) === item.file_size).length;
        }
        return [
          { check: `${good} of ${files.length} files are in Drime with the right size`, ok: good === files.length },
          { check: `${folders.size} of ${dirs.length} folders`, ok: folders.size === dirs.length },
        ] satisfies Check[];
      },
      { client, params: {}, signal },
      undefined,
      failed.length > 0 ? 0 : 5000,
    ))!;
    if (full) checks.push({ check: 'SHA-256 of every file computed by Drime', ok: failed.length === 0 });
    const passed = checks.every(({ ok }) => ok);
    const complete = passed && failed.length === 0 && skipped.length === 0;
    finish(complete ? 'done' : 'partial', passed);
    if (skipped.length > 0) warnings.push(`Not sent: ${skipped.slice(0, 20).join('; ')}${skipped.length > 20 ? ` and ${skipped.length - 20} more` : ''}`);
    return {
      status: complete ? 'done' : 'partial', action: 'upload', verified: { passed, checks },
      result: { ...where, folder: name, id: folders.get('')!.id, files: files.length, folders: dirs.length, ...(failed.length > 0 ? { failed: failed.slice(0, 50) } : {}) },
      warnings: warnings.length > 0 ? warnings : undefined,
      next: complete ? undefined : `Tell the user which files are missing. Send them one by one into the new folder "${name}"; do not send the whole folder again.`,
    };
  } catch (error) {
    finish(signal.aborted ? 'cancelled' : error instanceof DrimeError ? error.code : 'error');
    if (error instanceof DrimeError && folders.size > 0) error.next = `The upload stopped and the new folder "${name}" is incomplete. Tell the user; ask before deleting it.`;
    throw error;
  }
}
