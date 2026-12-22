import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import type { TestContext } from 'node:test';

/** A throw-away user profile; the real one and the real credential store stay untouched. */
export function tempHome(t: TestContext) {
  const home = realpathSync.native(mkdtempSync(path.join(tmpdir(), 'drime mcp ')));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  const env = {
    HOME: home,
    USERPROFILE: home,
    APPDATA: path.join(home, 'AppData', 'Roaming'),
    LOCALAPPDATA: path.join(home, 'AppData', 'Local'),
    DRIME_MCP_HOME: path.join(home, 'mcp'),
    DRIME_MCP_SECRET_BACKEND: 'file',
    DRIME_API_TOKEN: '',
  };
  for (const name of ['.ssh', 'docs']) mkdirSync(path.join(home, name));
  return { home, env };
}

/** The same, applied to this process for the length of the test. */
export function useTempHome(t: TestContext): string {
  const { home, env } = tempHome(t);
  const before = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]]));
  Object.assign(process.env, env);
  t.after(() => {
    for (const [key, value] of Object.entries(before)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  });
  return home;
}
