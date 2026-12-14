import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { dirs } from '../src/config/dirs.ts';

test('windows: roaming config, local state', () => {
  const env = { APPDATA: 'C:\\Users\\Jan O\'Brien\\AppData\\Roaming', LOCALAPPDATA: 'C:\\Users\\Jan O\'Brien\\AppData\\Local' };
  assert.deepEqual(dirs('win32', env, 'C:\\Users\\Jan O\'Brien'), {
    config: 'C:\\Users\\Jan O\'Brien\\AppData\\Roaming\\drime-mcp',
    state: 'C:\\Users\\Jan O\'Brien\\AppData\\Local\\drime-mcp',
  });
});

test('windows: falls back to the profile folder without APPDATA', () => {
  assert.deepEqual(dirs('win32', {}, 'C:\\Users\\jan'), {
    config: 'C:\\Users\\jan\\AppData\\Roaming\\drime-mcp',
    state: 'C:\\Users\\jan\\AppData\\Local\\drime-mcp',
  });
});

test('macOS: Application Support for both', () => {
  const base = '/Users/jan/Library/Application Support/drime-mcp';
  assert.deepEqual(dirs('darwin', {}, '/Users/jan'), { config: base, state: base });
});

test('linux: XDG folders, relative values ignored', () => {
  assert.deepEqual(dirs('linux', { XDG_CONFIG_HOME: '/cfg', XDG_STATE_HOME: 'relative/state' }, '/home/jan'), {
    config: '/cfg/drime-mcp',
    state: '/home/jan/.local/state/drime-mcp',
  });
  assert.deepEqual(dirs('linux', {}, '/home/jan'), {
    config: '/home/jan/.config/drime-mcp',
    state: '/home/jan/.local/state/drime-mcp',
  });
});

test('DRIME_MCP_HOME overrides every platform', () => {
  const home = path.resolve('portable home');
  for (const platform of ['win32', 'darwin', 'linux'] as const) {
    assert.deepEqual(dirs(platform, { DRIME_MCP_HOME: home, APPDATA: 'X:\\ignored' }, '/ignored'), {
      config: path.join(home, 'config'),
      state: path.join(home, 'state'),
    });
  }
});
