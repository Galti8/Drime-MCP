import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, statSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { setPref } from '../src/config/prefs.ts';
import { systemDownloads } from '../src/local/downloads.ts';
import { localTarget } from '../src/recipes/download.ts';
import { useTempHome } from './helpers/home.ts';

test('the system Downloads folder: moved, unknown, broken', () => {
  assert.equal(systemDownloads('win32', 'C:\\Users\\Ł', () => 'D:\\Pobrane\r\n'), 'D:\\Pobrane');
  assert.equal(systemDownloads('win32', 'C:\\Users\\Ł', () => ''), 'C:\\Users\\Ł\\Downloads');
  assert.equal(systemDownloads('win32', 'C:\\Users\\Ł', () => { throw new Error('no powershell'); }), 'C:\\Users\\Ł\\Downloads');
  assert.equal(systemDownloads('linux', '/home/a', () => '/home/a/Pobrane'), '/home/a/Pobrane');
  assert.equal(systemDownloads('darwin', '/Users/a'), '/Users/a/Downloads');
});

test('this computer has a Downloads folder', { skip: process.platform !== 'win32' }, () => {
  assert.ok(statSync(systemDownloads()).isDirectory());
});

test('where a download goes: this call, then the preference, then the system folder', (t) => {
  const home = useTempHome(t);
  const system = path.join(home, 'Pobrane');
  const docs = path.join(home, 'docs');
  const target = (to?: string) => localTarget(to, 'a.txt', () => system);
  assert.throws(() => target(), { code: 'LOCAL_ERROR' });
  mkdirSync(system);
  assert.deepEqual(target(), { target: path.join(system, 'a.txt'), from: 'system Downloads folder' });
  setPref('downloadDir', docs);
  assert.deepEqual(target(), { target: path.join(docs, 'a.txt'), from: 'preference downloadDir' });
  assert.deepEqual(target(system), { target: path.join(system, 'a.txt'), from: 'this call' });
  assert.equal(target(path.join(docs, 'b.txt')).target, path.join(docs, 'b.txt'));
  writeFileSync(system + 'file', '');
  assert.throws(() => target(path.join(home, 'nope', 'b.txt')), { code: 'LOCAL_ERROR' });
});
