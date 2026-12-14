import { homedir } from 'node:os';
import path from 'node:path';

export interface Dirs {
  /** Preferences (prefs.json) and the opt-in secret file. */
  config: string;
  /** Journal and caches. */
  state: string;
}

const APP = 'drime-mcp';

/** Per-user folders, never hard-coded (ADR-0010 pt 2). DRIME_MCP_HOME overrides both. */
export function dirs(
  platform: NodeJS.Platform = process.platform,
  env: NodeJS.ProcessEnv = process.env,
  home: string = homedir(),
): Dirs {
  if (env.DRIME_MCP_HOME) {
    const base = path.resolve(env.DRIME_MCP_HOME);
    return { config: path.join(base, 'config'), state: path.join(base, 'state') };
  }
  if (platform === 'win32') {
    const p = path.win32;
    const roaming = env.APPDATA || p.join(home, 'AppData', 'Roaming');
    const local = env.LOCALAPPDATA || p.join(home, 'AppData', 'Local');
    return { config: p.join(roaming, APP), state: p.join(local, APP) };
  }
  const p = path.posix;
  if (platform === 'darwin') {
    const base = p.join(home, 'Library', 'Application Support', APP);
    return { config: base, state: base };
  }
  // XDG: relative values are invalid and must be ignored.
  const xdg = (name: string, fallback: string) => {
    const value = env[name];
    return value && p.isAbsolute(value) ? value : p.join(home, fallback);
  };
  return {
    config: p.join(xdg('XDG_CONFIG_HOME', '.config'), APP),
    state: p.join(xdg('XDG_STATE_HOME', '.local/state'), APP),
  };
}
