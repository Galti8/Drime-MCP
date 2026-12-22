import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { writeFileAtomic } from './atomic.ts';
import { dirs } from './dirs.ts';

export type Store = 'keyring' | 'file';
export interface Secret {
  token: string;
  source: Store | 'env';
}

/** Loaded only when needed: on a system it was not built for, the file has to work without it. */
const entry = (account = 'default') => {
  const { Entry } = createRequire(import.meta.url)('@napi-rs/keyring') as typeof import('@napi-rs/keyring');
  return new Entry('drime-mcp', account);
};
const secretFile = () => path.join(dirs().config, 'secret');
/** Tests and CI must never touch the user's real credential store. */
const fileOnly = () => process.env.DRIME_MCP_SECRET_BACKEND === 'file';

export const defaultStore = (): Store => (fileOnly() ? 'file' : 'keyring');

function readKeyring(): string | undefined {
  if (fileOnly()) return undefined;
  try {
    return entry().getPassword() || undefined;
  } catch {
    return undefined; // No usable keyring on this system.
  }
}

function readFile(): string | undefined {
  return existsSync(secretFile()) ? readFileSync(secretFile(), 'utf8').trim() || undefined : undefined;
}

/** Credential store, then the opt-in file, then DRIME_API_TOKEN, which is meant for CI only (ADR-0007). */
export function loadSecret(): Secret | undefined {
  const keyring = readKeyring();
  if (keyring) return { token: keyring, source: 'keyring' };
  const file = readFile();
  if (file) return { token: file, source: 'file' };
  const env = process.env.DRIME_API_TOKEN;
  return env ? { token: env, source: 'env' } : undefined;
}

export const loadToken = (): string | undefined => loadSecret()?.token;

/** Saves in one store and clears the other, so no old copy stays behind or wins the lookup. */
export function saveToken(token: string, store: Store = defaultStore()): void {
  if (store === 'file') {
    writeFileAtomic(secretFile(), token);
    if (readKeyring()) entry().deletePassword();
  } else {
    entry().setPassword(token);
    if (readKeyring() !== token) throw new Error('The credential store did not keep the token');
    rmSync(secretFile(), { force: true });
  }
}

/** Removes the token everywhere this program keeps it; false when there was none. */
export function deleteToken(): boolean {
  const inFile = existsSync(secretFile());
  rmSync(secretFile(), { force: true });
  if (fileOnly()) return inFile;
  try {
    return entry().deletePassword() || inFile;
  } catch (error) {
    // Without a keyring the file was the only copy; otherwise a token may still be there and the user must know.
    if (inFile) return true;
    throw error;
  }
}

/** Writes, reads and deletes a throw-away entry; returns the reason when the credential store does not work. */
export function keyringProblem(): string | undefined {
  try {
    const probe = entry(`probe-${process.pid}`);
    probe.setPassword('probe');
    const kept = probe.getPassword() === 'probe';
    probe.deletePassword();
    return kept ? undefined : 'the credential store did not keep a test entry';
  } catch (error) {
    return (error as Error).message;
  }
}

export const SOURCE_WARNINGS: Record<Secret['source'], string | undefined> = {
  keyring: undefined,
  file: 'The token is in a plain file that any program of this user can read.',
  env: 'The token comes from DRIME_API_TOKEN, which other programs can read; it is meant for CI only.',
};
