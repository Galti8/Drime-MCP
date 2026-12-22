import { lstatSync, realpathSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { dirs } from '../config/dirs.ts';
import { DrimeError } from '../http/errors.ts';

export interface LocalAccess {
  mode: 'open' | 'allowlist';
  allow: string[];
  denyExtra: string[];
}

/** Credentials, browser profiles, agent transcripts: never read or written (ADR-0004 pt 2). */
const HOME_DENIED = [
  '.ssh', '.gnupg', '.aws', '.azure', '.kube', '.docker/config.json', '.npmrc', '.netrc', '_netrc', '.git-credentials',
  '.password-store', '.local/share/keyrings', '.bash_history', '.zsh_history', '.config/gcloud', '.config/gh', '.config/rclone',
  '.claude', '.claude.json', '.codex', '.config/opencode', '.local/share/opencode', '.local/state/opencode',
];
const DENIED: Partial<Record<NodeJS.Platform, { home?: string[]; roaming?: string[]; local?: string[] }>> = {
  win32: {
    roaming: [
      'Microsoft/Credentials', 'Microsoft/Vault', 'Microsoft/Protect', 'Microsoft/Windows/PowerShell/PSReadLine',
      'Mozilla', 'Opera Software', 'Claude', 'gcloud', 'GitHub CLI', 'rclone',
    ],
    local: [
      'Packages', 'Microsoft/Credentials', 'Microsoft/Vault', 'Google/Chrome', 'Microsoft/Edge', 'BraveSoftware', 'Chromium', 'Vivaldi', 'Mozilla',
    ],
  },
  darwin: {
    home: [
      'Library/Keychains', 'Library/Safari', 'Library/Cookies',
      ...['Google/Chrome', 'Microsoft Edge', 'BraveSoftware', 'Chromium', 'Vivaldi', 'Firefox', 'com.operasoftware.Opera', 'Claude'].map(
        (name) => `Library/Application Support/${name}`,
      ),
    ],
  },
  linux: {
    home: [
      '.mozilla', '.config/google-chrome', '.config/chromium', '.config/microsoft-edge', '.config/BraveSoftware', '.config/vivaldi',
      '.config/opera', 'snap/firefox', 'snap/chromium', '.var/app',
    ],
  },
};
/** Places whose content runs by itself: not written. */
const HOME_NO_WRITE = [
  '.bashrc', '.bash_profile', '.bash_login', '.profile', '.zshrc', '.zshenv', '.zprofile', '.zlogin',
  'Library/LaunchAgents', '.config/systemd/user', '.config/autostart', '.config/fish',
];
const STARTUP = 'Microsoft/Windows/Start Menu/Programs/Startup';

const SECRET_NAME = /^\.env|\.(pem|key|kdbx)$|^id_(rsa|dsa|ecdsa|ed25519)/i;
/** PowerShell profiles; matched by name because Documents can be moved anywhere. */
const PROFILE_NAME = /profile\.ps1$/i;

const WINDOWS = process.platform === 'win32';
const CASE_BLIND = WINDOWS || process.platform === 'darwin';

function deniedPlaces(mode: 'read' | 'write'): string[] {
  const home = homedir();
  const roaming = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
  const local = process.env.LOCALAPPDATA || path.join(home, 'AppData', 'Local');
  const own = DENIED[process.platform] ?? {};
  const under = (base: string, list: string[] = []) => list.map((name) => path.join(base, name));
  const places = [
    ...Object.values(dirs()),
    ...under(home, HOME_DENIED),
    ...under(home, own.home),
    ...under(roaming, own.roaming),
    ...under(local, own.local),
  ];
  if (mode === 'write') {
    places.push(...under(home, HOME_NO_WRITE));
    if (WINDOWS) places.push(path.join(roaming, STARTUP), path.join(process.env.ProgramData || 'C:\\ProgramData', STARTUP));
  }
  return places;
}

const deny = (why: string) => new DrimeError('LOCAL_PATH_DENIED', why);

/** Real location of a path that may not exist yet: links resolved in the part that does. */
function resolveReal(file: string): string {
  try {
    // The native version also expands Windows 8.3 names (SSH~1) and gives the true letter case.
    return realpathSync.native(file);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw deny('This path cannot be checked');
    if (lstatSync(file, { throwIfNoEntry: false })) throw deny('This path is a link to something that does not exist');
    const parent = path.dirname(file);
    if (parent === file) throw deny('This drive or folder does not exist');
    return path.join(resolveReal(parent), path.basename(file));
  }
}

function isInside(file: string, folder: string): boolean {
  const fold = (value: string) => (CASE_BLIND ? value.normalize('NFC').toLowerCase() : value);
  const relative = path.relative(fold(folder), fold(file));
  return relative === '' || (relative !== '..' && !relative.startsWith(`..${path.sep}`) && !path.isAbsolute(relative));
}

/** The folder as written and where it really is; a denied place may itself be a link. */
function variants(folder: string): string[] {
  try {
    return [folder, resolveReal(folder)];
  } catch {
    return [folder];
  }
}

/**
 * Checks a local path before reading or writing and returns its real location, which the caller must use instead of the input.
 * Folders have to be checked file by file, since a harmless folder can contain a denied one.
 */
export function checkLocalPath(input: string, mode: 'read' | 'write', access?: LocalAccess): string {
  if (input.includes('\0')) throw deny('Invalid path');
  if (WINDOWS) {
    // Rejects relative, \\?\, \\.\ and network paths: \\localhost\c$ would walk around the list below.
    if (!/^[a-z]:[\\/]/i.test(input)) throw deny('Give a full path that starts with a drive letter');
    // "x:stream" and trailing dots or spaces reach a file under a name that looks different.
    if (input.slice(2).includes(':') || /[. ]([\\/]|$)/.test(input.replace(/(^|[\\/])\.\.?(?=[\\/]|$)/g, '$1'))) {
      throw deny('Names with ":" or with a dot or space at the end are not allowed');
    }
  } else if (!path.isAbsolute(input)) {
    throw deny('Give a full path');
  }
  const plain = path.resolve(input);
  const real = resolveReal(plain);
  const both = [plain, real];

  const secretName = (file: string) => SECRET_NAME.test(path.basename(file)) || (mode === 'write' && PROFILE_NAME.test(path.basename(file)));
  if (both.some(secretName)) throw deny('Files with this name usually hold secrets or run by themselves');
  const denied = [...deniedPlaces(mode), ...(access?.denyExtra ?? [])].flatMap(variants);
  if (both.some((file) => denied.some((folder) => isInside(file, folder)))) {
    throw deny('This place is on the list of protected locations');
  }
  if (access?.mode === 'allowlist' && !access.allow.some((folder) => isInside(real, variants(folder).at(-1)!))) {
    throw deny('Only folders from the user\'s allow list may be used');
  }
  return real;
}
