import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { text } from 'node:stream/consumers';
import { fileURLToPath } from 'node:url';
import { fakeDrime } from './helpers/fake-drime.ts';
import { tempHome } from './helpers/home.ts';

for (const [script, ...args] of [['test-live.mjs'], ['test-live-folders.mjs', fileURLToPath(new URL('./fixtures/tree', import.meta.url)), 'Firma']]) test(`scripts/${script} against a fake Drime: all checks pass, only its own entries are deleted`, async (t) => {
  const { env } = tempHome(t);
  const { baseUrl, entries, deleted, tags, comments, notes } = await fakeDrime(t);
  const before = [...entries.keys()];
  const child = spawn(process.execPath, [fileURLToPath(new URL(`../scripts/${script}`, import.meta.url)), '--write', ...args], {
    env: { ...process.env, ...env, DRIME_API_TOKEN: '99|SENTINEL-token-that-must-never-leak', DRIME_BASE_URL: baseUrl },
  });
  const [out, err, code] = await Promise.all([text(child.stdout), text(child.stderr), new Promise((resolve) => child.on('close', resolve))]);
  assert.equal(code, 0, err + out);
  assert.deepEqual([...entries.keys()], before);
  assert.deepEqual([tags.size, notes.size], [0, 0]);
  assert.ok([...comments.values()].every((comment) => comment.replying_to));
  assert.ok(deleted.length > 0 && deleted.every((id) => id >= 100));
  assert.ok(!(out + err).includes('SENTINEL'));
});
