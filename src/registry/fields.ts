// Parameter types and lookups shared by the operations.
import { z } from 'zod';
import { DrimeError } from '../http/errors.ts';
import type { OpContext } from './types.ts';

export const id = z.number().int().positive();
export const entryId = id.describe('Entry id (a number, not the hash)');
export const entryIds = z.array(id).min(1).max(500).describe('Entry ids (numbers, not hashes)');
export const workspaceId = z.number().int().nonnegative().optional().describe('0 = personal workspace. Omit it: the entry\'s own or the default workspace is used');
export const page = z.number().int().positive().optional();
export const perPage = z.number().int().min(1).max(200).optional();
export const text = z.string().min(1);

export type Entry = Record<string, any>;

export const model = async ({ client, signal }: OpContext, entry: unknown): Promise<Entry> =>
  ((await client.request({ path: `/file-entries/${entry}/model`, signal })) as Entry).fileEntry;

/** undefined when Drime says it does not exist */
export async function orMissing<T>(promise: Promise<T>): Promise<T | undefined> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof DrimeError && error.code === 'NOT_FOUND') return undefined;
    throw error;
  }
}

// Drime updates the size of a folder late, so it is left out (research/12).
export const describeEntry = (entry: Entry) => `"${entry.name}" (${entry.type}${entry.type === 'folder' ? '' : `, ${entry.file_size ?? 0} bytes`}${entry.updated_at ? `, changed ${String(entry.updated_at).slice(0, 10)}` : ''})`;
