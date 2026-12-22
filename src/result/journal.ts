import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { dirs } from '../config/dirs.ts';
import { readPrefs } from '../config/prefs.ts';
import { redact } from '../format/shape.ts';

export interface JournalEntry {
  at: string;
  action: string;
  status: string;
  verified?: boolean | null;
  /** Ids and names only: no passwords, addresses or file contents. */
  target: Record<string, unknown>;
  ms: number;
}

const KEEP_DAYS = 30;
const TARGET_KEYS = ['entryId', 'entryIds', 'id', 'file_id', 'parentId', 'destinationId', 'workspaceId', 'workspace', 'name', 'names', 'localPath'];

const folder = () => path.join(dirs().state, 'history');
const files = () => (existsSync(folder()) ? readdirSync(folder()).filter((name) => /^\d{4}-\d\d-\d\d\.jsonl$/.test(name)).sort() : []);

/** Notes one finished change. One file per day, so several processes can append and old days are simply deleted. */
export function record(action: string, params: Record<string, unknown>, started: number, status: string, verified?: boolean | null): void {
  try {
    if (readPrefs().journal === false) return;
  } catch {
    // Broken preferences must not switch the journal off.
  }
  try {
    const now = new Date();
    const target = Object.fromEntries(TARGET_KEYS.filter((key) => params[key] !== undefined).map((key) => [key, params[key]]));
    if (Array.isArray(target.entryIds)) target.entryIds = target.entryIds.slice(0, 50);
    const entry: JournalEntry = { at: now.toISOString(), action, status, verified, target, ms: Date.now() - started };
    mkdirSync(folder(), { recursive: true, mode: 0o700 });
    const oldest = new Date(now.getTime() - KEEP_DAYS * 86_400_000).toISOString().slice(0, 10);
    for (const name of files()) if (name.slice(0, 10) < oldest) rmSync(path.join(folder(), name), { force: true });
    appendFileSync(path.join(folder(), `${entry.at.slice(0, 10)}.jsonl`), `${JSON.stringify(redact(entry))}\n`, { mode: 0o600 });
  } catch (error) {
    // The change itself is done; a full disk must not turn it into a failure.
    console.error(`drime-mcp: the journal could not be written: ${(error as Error).message}`);
  }
}

/** Newest first. */
export function readJournal(limit: number): JournalEntry[] {
  const found: JournalEntry[] = [];
  for (const name of files().reverse()) {
    for (const line of readFileSync(path.join(folder(), name), 'utf8').split('\n').reverse()) {
      if (found.length === limit) return found;
      try {
        if (line) found.push(JSON.parse(line) as JournalEntry);
      } catch {
        // A line cut by a crash is skipped.
      }
    }
  }
  return found;
}

export function clearJournal(): void {
  rmSync(folder(), { recursive: true, force: true });
}
