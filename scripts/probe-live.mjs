// Checks on the real account how Drime reacts to the ways this program sends changes.
// It WRITES to the account: everything happens in one new folder, which is deleted at the end.
// Usage: node scripts/probe-live.mjs --transport
import { createHash, randomUUID } from 'node:crypto';
import { loadToken } from '../src/config/secrets.ts';
import { createClient } from '../src/http/client.ts';
import { listAll } from '../src/http/paginate.ts';

if (process.argv[2] !== '--transport' || process.argv.length !== 3) {
  console.error('Usage: node scripts/probe-live.mjs --transport   (writes to your Drime account, then cleans up)');
  process.exit(2);
}

const FOLDER = '_drime-mcp-test';
const client = createClient({ token: loadToken });
const ws = { workspaceId: 0 };
const results = [];

const post = (path, body, extra) => client.request({ method: 'POST', path, query: ws, body, ...extra });
const model = async (id) => (await client.request({ path: `/file-entries/${id}/model`, query: ws })).fileEntry;
const list = async (query) =>
  (await listAll((page) => client.request({ path: '/drive/file-entries', query: { ...ws, perPage: 200, page, ...query } }), 20_000)).items;

/** Records what happened; a failed check does not stop the rest. */
async function check(name, action) {
  try {
    results.push([name, 'ok', JSON.stringify(await action())]);
  } catch (error) {
    results.push([name, 'FAILED', JSON.stringify(error.code ? error : String(error))]);
  }
}

async function upload(name, content) {
  const form = new FormData();
  form.set('file', new Blob([content]), name);
  form.set('parentId', String(root));
  form.set('workspaceId', '0');
  const { fileEntry } = await post('/uploads', form, { timeoutMs: 300_000 });
  return fileEntry;
}

async function rename(id, override) {
  const name = `renamed-${override}.txt`;
  await client.request({ method: 'PUT', path: `/file-entries/${id}`, query: ws, body: { name }, override });
  const now = (await model(id)).name;
  if (now !== name) throw new Error(`answered ok, but the name is still ${now}`);
  return { name: now };
}

// A listing, because Drime's search is approximate and may miss an exact name.
const taken = (await list({})).some((entry) => entry.name === FOLDER);
if (taken) {
  console.error(`A folder or file named ${FOLDER} already exists in Drime. Check it and remove it yourself, then run this again.`);
  process.exit(1);
}
const { folder } = await post('/folders', { name: FOLDER, parentId: null });
const root = folder.id;
// Without it the uploads would land in the main folder.
if (!Number.isInteger(root)) throw new Error('Drime did not return the id of the new folder');

try {
  const content = randomUUID().repeat(29).slice(0, 1024);
  const sha256 = createHash('sha256').update(content).digest('hex');
  let file;
  await check('upload 1 KB', async () => {
    file = await upload('probe.txt', content);
    return { size: file.file_size, fields: Object.keys(file) };
  });
  if (file) {
    for (const override of ['header', 'query', 'none']) await check(`rename, override ${override}`, () => rename(file.id, override));
    await check('verify-integrity, lower case', async () => {
      const before = (await model(file.id)).file_hash;
      const { verified, serverHash } = await post(`/file-entries/${file.id}/verify-integrity`, { sha256 });
      const after = (await model(file.id)).file_hash;
      return { verified, serverHashMatches: serverHash === sha256, hashBefore: before === sha256 ? 'right' : (before ?? null), hashAfterRight: after === sha256 };
    });
    await check('verify-integrity, upper case', async () => {
      const { verified } = await post(`/file-entries/${file.id}/verify-integrity`, { sha256: sha256.toUpperCase() });
      return { verified };
    });
    await check('upload with a taken name', async () => {
      const first = await upload('same.txt', 'first');
      const second = await upload('same.txt', 'second');
      const names = (await list({ parentIds: root })).map((entry) => entry.name).filter((name) => name.startsWith('same'));
      const old = await model(first.id).then((entry) => (entry.deleted_at ? 'in trash' : 'still there'), (error) => error.code);
      const { user } = await client.request({ path: '/users/me' });
      return {
        sameId: first.id === second.id, secondName: second.name, listed: names, firstFile: old,
        firstInTrashList: (await list({ deletedOnly: 1 })).some((entry) => entry.id === first.id),
        content: await (await client.download({ path: `/file-entries/${second.id}`, query: ws })).text(),
        fileVersioning: user.file_versioning_enabled,
      };
    });
    await check('move to trash', async () => {
      await post('/file-entries/delete', { entryIds: [file.id], deleteForever: false });
      const state = await model(file.id).then((entry) => ({ deleted_at: Boolean(entry.deleted_at) }), (error) => ({ model: error.code }));
      return { ...state, inTrashList: (await list({ deletedOnly: 1 })).some((entry) => entry.id === file.id) };
    });
    await check('delete forever', async () => {
      await post('/file-entries/delete', { entryIds: [file.id], deleteForever: true });
      return model(file.id).then(() => ({ stillThere: true }), (error) => ({ model: error.code }));
    });
  }
  await check('multipart create and abort', async () => {
    const { key, uploadId } = await post('/s3/multipart/create', {
      filename: 'big.bin', mime: 'application/octet-stream', size: 6 * 1024 * 1024, extension: 'bin', relativePath: '', parentId: root, workspaceId: 0,
    });
    await post('/s3/multipart/abort', { key, uploadId });
    return { aborted: true };
  });
} finally {
  // The folder takes its files along; deleting is safe to repeat.
  await check('cleanup', async () => {
    await post('/file-entries/delete', { entryIds: [root], deleteForever: false }, { idempotent: true });
    await post('/file-entries/delete', { entryIds: [root], deleteForever: true }, { idempotent: true });
    const left = await model(root).then((entry) => !entry.deleted_at, () => false);
    if (left) throw new Error(`Folder ${FOLDER} is still in Drime; remove it yourself`);
    return { removed: FOLDER };
  });
}

console.log('| Check | Result | Details |\n|---|---|---|');
for (const row of results) console.log(`| ${row.map((cell) => cell.replaceAll('|', '\\|')).join(' | ')} |`);
process.exitCode = results.some(([name, state]) => name === 'cleanup' && state !== 'ok') ? 1 : 0;
