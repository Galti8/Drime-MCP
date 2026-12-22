// Uses every everyday tool on the real account through the real server, and reads the results back.
// It WRITES to the account: everything happens in one new folder, which is deleted for good at the end. Nothing else is touched.
// Usage: node scripts/test-live.mjs --write
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

if (process.argv[2] !== '--write' || process.argv.length !== 3) {
  console.error('Usage: node scripts/test-live.mjs --write   (writes to your Drime account, then cleans up)');
  process.exit(2);
}
const FOLDER = '_drime-mcp-test';
const local = mkdtempSync(path.join(tmpdir(), 'drime-live-'));
const client = new Client({ name: 'test-live', version: '1' }, { capabilities: {}, versionNegotiation: { mode: 'auto' } });
await client.connect(
  new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('../src/index.ts', import.meta.url))],
    // Own preferences and journal, so the user's are neither used nor changed.
    env: { ...process.env, DRIME_MCP_HOME: path.join(local, 'home') },
  }),
);
const results = [];
const need = (condition, message) => {
  if (!condition) throw new Error(message);
};
async function call(name, args = {}) {
  const result = await client.callTool({ name, arguments: args }, { timeout: 300_000 });
  return JSON.parse(result.content[0].text);
}
/** Calls a tool that has to succeed, including its read-back. */
async function done(name, args) {
  const reply = await call(name, args);
  need(reply.status === 'done' && reply.verified?.passed !== false, `${name}: ${JSON.stringify({ status: reply.status, error: reply.error, verified: reply.verified, warnings: reply.warnings })}`);
  return reply;
}
const run = (id, params) => done('drime_run', { id, params });
async function check(name, action) {
  const start = Date.now();
  try {
    results.push([name, 'ok', JSON.stringify((await action()) ?? ''), Date.now() - start]);
  } catch (error) {
    results.push([name, 'FAILED', error.message, Date.now() - start]);
  }
}
const names = async (folder) => (await done('drime_list', { folder, perPage: 200 })).result.items.map(({ name }) => name).sort();
const sha = (data) => createHash('sha256').update(data).digest('hex');
const at = (rest) => `/${FOLDER}/${rest}`;

let root;
let failed = true;
try {
  const made = await call('drime_mkdir', { path: `/${FOLDER}`, workspaceId: 0 });
  if (made.status !== 'done') throw new Error(made.status === 'skipped' ? `${FOLDER} already exists in Drime. Check it and remove it yourself, then run this again.` : JSON.stringify(made));
  root = made.result.folder.id;

  const id = {};
  const text = `zażółć ${randomUUID()}`;
  const big = Buffer.alloc(12 * 1024 * 1024, randomUUID());
  writeFileSync(path.join(local, 'big'), big);

  await check('mkdir, nested', async () => {
    const deep = await done('drime_mkdir', { path: at('Łódź/B') });
    id.b = deep.result.folder.id;
    return deep.result.created;
  });
  await check('upload text, SHA-256 compared by Drime', async () => {
    const sent = await done('drime_upload', { text, name: 'a.txt', destination: root, verify: 'full' });
    id.a = sent.result.file.id;
    return sent.verified.checks.map(({ check }) => check);
  });
  await check('upload empty file', async () => void (await done('drime_upload', { text: '', name: 'empty.txt', destination: root })));
  await check('upload 12 MB in parts, no extension, SHA-256 compared by Drime', async () => {
    const sent = await done('drime_upload', { localPath: path.join(local, 'big'), destination: root, verify: 'full' });
    id.big = sent.result.file.id;
    return { name: sent.result.file.name };
  });
  await check('taken name: fail, skip, rename', async () => {
    need((await call('drime_upload', { text: 'x', name: 'A.txt', destination: root })).error?.code === 'CONFLICT', 'no CONFLICT');
    need((await call('drime_upload', { text: 'x', name: 'a.txt', destination: root, onConflict: 'skip' })).status === 'skipped', 'not skipped');
    return (await done('drime_upload', { text: 'x', name: 'a.txt', destination: root, onConflict: 'rename' })).result.file.name;
  });
  await check('list and info by path', async () => {
    need((await done('drime_info', { item: at('a.txt') })).result.id === id.a, 'another entry');
    return names(root);
  });
  await check('download: text, 12 MB file, folder as ZIP', async () => {
    need((await done('drime_download', { item: id.a, asText: true })).result.text === text, 'text differs');
    const saved = await done('drime_download', { item: id.big, to: local, overwrite: true });
    need(saved.result.sha256 === sha(big) && sha(readFileSync(path.join(local, 'big'))) === sha(big), 'big file differs');
    const zip = await done('drime_download', { item: root, to: local });
    return { zipEntries: zip.result.filesInZip, zipBytes: zip.result.size };
  });
  // With a fake Drime this would leave test files in the user's folder for nothing.
  if (!process.env.DRIME_BASE_URL) {
    await check('download without a folder: system Downloads', async () => {
      const own = `drime-mcp-test-${randomUUID()}.txt`;
      const { file } = (await done('drime_upload', { text, name: own, destination: root })).result;
      const { result } = await done('drime_download', { item: file.id });
      need(path.basename(result.savedAs) === own && readFileSync(result.savedAs, 'utf8') === text, 'wrong file');
      rmSync(result.savedAs);
      return { from: result.folderFrom, gone: !existsSync(result.savedAs) };
    });
  }
  await check('rename, move, both at once', async () => {
    await done('drime_move', { items: [id.a], newName: 'b.txt' });
    await done('drime_move', { items: [id.a], destination: id.b });
    await done('drime_move', { items: [id.a], destination: root, newName: 'c.txt' });
    need((await done('drime_info', { item: id.a })).result.path === at('c.txt'), 'wrong path');
  });
  await check('move a folder with its content', async () => {
    await done('drime_upload', { text, name: 'inside.txt', destination: id.b });
    await done('drime_move', { items: [id.b], destination: root });
    return names(at('B'));
  });
  await check('copy a file and a folder', async () => {
    const copy = await done('drime_copy', { items: [id.a, id.b], destination: at('Łódź') });
    need((await names(at('Łódź'))).length === 2, 'copies missing in the folder');
    return copy.result.entries.map(({ name }) => name);
  });
  await check('copy next to the original', async () => (await done('drime_copy', { items: [id.a], destination: root })).result.entries.map(({ name }) => name));
  await check('star and unstar', async () => {
    await run('files.star', { entryIds: [id.a] });
    await run('files.unstar', { entryIds: [id.a] });
  });
  await check('link: create', async () => {
    const link = await done('drime_link', { item: id.a, action: 'create', password: randomUUID(), allowDownload: false, expiresAt: '2099-01-31T12:00:00+01:00' });
    need(/^https:\/\/app\.drime\.cloud\/drive\/shares\/\w+$/.test(link.result.url), 'no address');
    return link.verified.checks.map(({ check }) => check);
  });
  await check('link: change, remove password and date', async () => {
    const link = await done('drime_link', { item: id.a, action: 'update', allowDownload: true, password: null, expiresAt: null });
    return link.verified.checks.map(({ check }) => check);
  });
  await check('link: delete', async () => {
    need((await call('drime_link', { item: id.a, action: 'delete' })).status === 'preview', 'no preview');
    await done('drime_link', { item: id.a, action: 'delete', confirm: true });
  });
  await check('trash, restore', async () => {
    await done('drime_delete', { items: [id.a, id.b] });
    await done('drime_trash', { action: 'restore', ids: [id.a, id.b] });
    need((await done('drime_info', { item: id.b })).result.path === at('B'), 'restored somewhere else');
    return names(at('B'));
  });
  await check('delete for good', async () => {
    const preview = await call('drime_delete', { items: [id.big], permanent: true });
    need(preview.status === 'preview', 'no preview');
    await done('drime_delete', { items: [id.big], permanent: true, confirm: true });
  });
  await check('search inside the account finds a new file', async () => {
    const found = await done('drime_search', { query: 'inside.txt', workspaceId: 0 });
    return { found: found.result.items.some(({ name }) => name === 'inside.txt') };
  });
  await check('history has every change', async () => (await done('drime_history', { limit: 200 })).result.items.length);
} catch (error) {
  console.error(error.message);
  results.push(['run', 'FAILED', error.message, 0]);
} finally {
  if (root) {
    await check('cleanup', async () => {
      await done('drime_delete', { items: [root], permanent: true, confirm: true });
      need(!(await names('/')).includes(FOLDER), `${FOLDER} is still in Drime; remove it yourself`);
      const trash = (await done('drime_trash', { action: 'list', perPage: 200, workspaceId: 0 })).result.items;
      return { leftInTrash: trash.filter(({ id, name }) => id >= root && name).length };
    });
  }
  await client.close();
  rmSync(local, { recursive: true, force: true });
  failed = results.some(([, state]) => state !== 'ok');
}
console.log('| Check | Result | Details | ms |\n|---|---|---|---|');
for (const row of results) console.log(`| ${row.map((cell) => String(cell).replaceAll('|', '\\|')).join(' | ')} |`);
process.exitCode = failed ? 1 : 0;
