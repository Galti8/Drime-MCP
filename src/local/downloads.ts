import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const windowsFolder = () => {
  // Asked from Windows, because people move this folder to another drive. UTF-8, or names like "Łukasz" would break.
  const script = "[Console]::OutputEncoding = [Text.Encoding]::UTF8; (New-Object -ComObject Shell.Application).NameSpace('shell:Downloads').Self.Path";
  const powershell = path.win32.join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  return execFileSync(powershell, ['-NoProfile', '-NonInteractive', '-Command', script], { encoding: 'utf8', timeout: 15_000, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'] });
};

const linuxFolder = (home: string) => {
  const config = process.env.XDG_CONFIG_HOME || path.posix.join(home, '.config');
  const line = readFileSync(path.posix.join(config, 'user-dirs.dirs'), 'utf8').match(/^\s*XDG_DOWNLOAD_DIR="(.*)"/m);
  return line?.[1]!.replace(/^\$HOME/, home) ?? '';
};

/** The "Downloads" folder of the system, wherever the user has put it. */
export function systemDownloads(platform: NodeJS.Platform = process.platform, home = homedir(), ask?: () => string): string {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const usual = p.join(home, 'Downloads');
  try {
    const found = (ask ?? (platform === 'win32' ? windowsFolder : platform === 'linux' ? () => linuxFolder(home) : () => usual))().replace(/^\uFEFF/, '').trim();
    return p.isAbsolute(found) ? found : usual;
  } catch {
    return usual;
  }
}
