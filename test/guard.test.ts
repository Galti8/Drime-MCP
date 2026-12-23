import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { checkLocalPath, type LocalAccess } from '../src/local/guard.ts';
import { useTempHome } from './helpers/home.ts';

const WINDOWS = process.platform === 'win32';
const denied = { code: 'LOCAL_PATH_DENIED' };
const link = (target: string, at: string) => symlinkSync(target, at, 'junction');

test('ordinary paths pass, existing or not, and come back resolved', (t) => {
  const home = useTempHome(t);
  const file = path.join(home, 'docs', 'umowa ż.pdf');
  assert.equal(checkLocalPath(file, 'write'), file);
  writeFileSync(file, '');
  assert.equal(checkLocalPath(path.join(home, 'docs', 'x', '..', 'umowa ż.pdf'), 'read'), file);
  assert.equal(checkLocalPath(path.join(home, '.sshx'), 'read'), path.join(home, '.sshx'));
  link(path.join(home, 'docs'), path.join(home, 'alias'));
  assert.equal(checkLocalPath(path.join(home, 'alias', 'new', 'a.txt'), 'write'), path.join(home, 'docs', 'new', 'a.txt'));
});

test('protected places and secret file names are refused', (t) => {
  const home = useTempHome(t);
  for (const name of [
    '.ssh', '.ssh/config', 'docs/../.ssh/config', '.claude/projects/x.jsonl', '.config/opencode/opencode.json', '.npmrc',
    'mcp/config/secret', 'mcp/state/history.jsonl', 'docs/.env', 'docs/.env.local', 'docs/id_ed25519', 'docs/id_ed25519.pub', 'docs/server.PEM', 'docs/a.kdbx',
    'docs/prod.env', 'docs/cert.pfx', 'docs/klucz.ppk', '.commandcode/auth.json', '.pypirc',
  ]) {
    assert.throws(() => checkLocalPath(path.join(home, name), 'read'), denied, name);
    assert.throws(() => checkLocalPath(`${home}/${name}`, 'write'), denied, name);
  }
});

test('links cannot lead into a protected place', (t) => {
  const home = useTempHome(t);
  link(path.join(home, '.ssh'), path.join(home, 'docs', 'innocent'));
  assert.throws(() => checkLocalPath(path.join(home, 'docs', 'innocent', 'config'), 'read'), denied);
  link(path.join(home, 'gone'), path.join(home, 'docs', 'dangling'));
  assert.throws(() => checkLocalPath(path.join(home, 'docs', 'dangling'), 'write'), denied);
  // The protected folder itself may be a link: its target is protected too.
  mkdirSync(path.join(home, 'vault'));
  link(path.join(home, 'vault'), path.join(home, '.gnupg'));
  assert.throws(() => checkLocalPath(path.join(home, 'vault', 'k'), 'read'), denied);
});

test('files that run by themselves can be read but not written', (t) => {
  const home = useTempHome(t);
  for (const name of ['.bashrc', 'docs/Microsoft.PowerShell_profile.ps1', '.gitconfig', 'docs/PowerShell/Modules/A/A.psm1', 'docs/repo/.git/hooks/pre-commit', 'docs/repo/.claude/commands/x.md', 'docs/repo/.mcp.json', 'docs/repo/CLAUDE.md', 'docs/repo/AGENTS.md', 'docs/repo/.opencode/plugin/x.js', 'docs/repo/opencode.jsonc', 'docs/repo/.vscode/tasks.json', 'docs/repo/.github/workflows/x.yml']) {
    assert.ok(checkLocalPath(path.join(home, name), 'read'));
    assert.throws(() => checkLocalPath(path.join(home, name), 'write'), denied, name);
  }
  for (const mode of ['read', 'write'] as const) assert.throws(() => checkLocalPath(path.join(home, 'docs/repo/.claude/settings.local.json'), mode), denied);
});

test('relative paths and NUL are refused', () => {
  for (const bad of ['', 'a.txt', './a', '~/a', '/tmp/a\0b']) assert.throws(() => checkLocalPath(bad, 'read'), denied, bad);
});

test('Windows spellings do not get around the list', { skip: !WINDOWS }, (t) => {
  const home = useTempHome(t);
  const ssh = path.join(home, '.ssh');
  for (const bad of [
    ssh.toUpperCase(), `\\\\?\\${ssh}`, `\\\\.\\${ssh}`, `//?/${ssh}`, `\\\\localhost\\${ssh.replace(':', '$')}`, ssh.slice(2), `C:${path.basename(ssh)}`,
    `${ssh}.\\config`, `${ssh} \\config`, path.join(home, 'docs', '.env::$DATA'), path.join(home, 'docs', 'a.txt:hidden'),
    path.join(home, 'AppData', 'Local', 'Packages', 'Claude_x', 'LocalCache', 'x'),
    path.join(home, 'AppData', 'Local', 'Google', 'Chrome', 'User Data', 'x'),
  ]) {
    assert.throws(() => checkLocalPath(bad, 'read'), denied, bad);
  }
  for (const base of [path.join(home, 'AppData', 'Roaming'), process.env.ProgramData!]) {
    assert.throws(() => checkLocalPath(path.join(base, 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup', 'x.lnk'), 'write'), denied);
  }
});

test('allow list limits, denyExtra narrows, neither opens protected places', (t) => {
  const home = useTempHome(t);
  mkdirSync(path.join(home, 'docs', 'private'));
  const access: LocalAccess = { mode: 'allowlist', allow: [path.join(home, 'docs'), path.join(home, '.ssh')], denyExtra: [path.join(home, 'docs', 'private')] };
  assert.ok(checkLocalPath(path.join(home, 'docs', 'a.txt'), 'write', access));
  for (const name of ['other.txt', 'docs2/a.txt', 'docs/private/a.txt', '.ssh/config']) {
    assert.throws(() => checkLocalPath(path.join(home, name), 'read', access), denied, name);
  }
  link(home, path.join(home, 'docs', 'up'));
  assert.throws(() => checkLocalPath(path.join(home, 'docs', 'up', 'other.txt'), 'read', access), denied);
});
