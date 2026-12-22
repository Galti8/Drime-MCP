// Sends a whole local folder, downloads it back, and moves and copies it between two workspaces of the real account.
// It WRITES to the account: one new folder in each workspace, both deleted for good at the end. The local folder is only read.
// Usage: node scripts/test-live-folders.mjs --write <local folder> <name of the second workspace>
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';

const [flag, source, second, ...rest] = process.argv.slice(2);
if (flag !== '--write' || !second || rest.length > 0 || !statSync(source, { throwIfNoEntry: false })?.isDirectory()) {
  console.error('Usage: node scripts/test-live-folders.mjs --write <local folder> <name of the second workspace>');
  process.exit(2);
}
const { call, check, done, finish, FOLDER, local, need, results } = await import('./live-harness.mjs');
const NAME = path.basename(source);

/** Relative path → SHA-256 of every file. */
const hashes = (top) =>
  Object.fromEntries(
    readdirSync(top, { recursive: true, withFileTypes: true }).filter((item) => item.isFile()).map((item) => {
      const file = path.join(item.parentPath, item.name);
      return [path.relative(top, file).replaceAll('\\', '/').normalize('NFC'), createHash('sha256').update(readFileSync(file)).digest('hex')];
    }).sort(([a], [b]) => (a < b ? -1 : 1)),
  );
const wanted = hashes(source);
const sizes = Object.fromEntries(Object.keys(wanted).map((file) => [file, statSync(path.join(source, file)).size]));

/** Relative path → size of every file in a Drime folder. */
async function tree(folder, workspace, prefix = '') {
  const found = {};
  for (let page = 1, more = true; more; page++) {
    const { result } = await done('drime_list', { folder, workspace, perPage: 50, page });
    for (const item of result.items) {
      if (item.type === 'folder') Object.assign(found, await tree(item.id, undefined, `${prefix}${item.name}/`));
      else found[prefix + item.name] = item.size;
    }
    more = result.page.hasMore;
  }
  return found;
}
const same = (found, expected = sizes) => {
  const wrong = [...new Set([...Object.keys(found), ...Object.keys(expected)])].filter((file) => found[file] !== expected[file]);
  need(wrong.length === 0, `${wrong.length} files missing, extra or of another size`);
  return `${Object.keys(found).length} files`;
};
const missing = async (item, workspace) => need((await call('drime_info', { item, workspace })).error?.code === 'NOT_FOUND', 'still in the old place');
const here = `/${FOLDER}`;
const main = 'personal';
const roots = [];

try {
  for (const workspace of [main, second]) {
    const made = await call('drime_mkdir', { path: here, workspace });
    if (made.status !== 'done') throw new Error(made.status === 'skipped' ? `${FOLDER} already exists in "${workspace}". Check it and remove it yourself, then run this again.` : JSON.stringify(made));
    roots.push([workspace, made.result.folder.id]);
  }
  await check('1 send a folder, SHA-256 compared by Drime', async () => {
    const sent = await done('drime_upload', { localPath: source, destination: here, workspace: main, verify: 'full' });
    return [same(await tree(`${here}/${NAME}`, main)), ...sent.verified.checks.map(({ check }) => check)];
  });
  await check('2 the same name again: refused, then under a new name', async () => {
    need((await call('drime_upload', { localPath: source, destination: here, workspace: main })).error?.code === 'CONFLICT', 'no CONFLICT');
    const sent = await done('drime_upload', { localPath: source, destination: here, workspace: main, onConflict: 'rename' });
    same(await tree(`${here}/${NAME}`, main));
    return sent.result.folder;
  });
  // The fake Drime has no real ZIP.
  if (!process.env.DRIME_BASE_URL) {
    await check('3 download as ZIP, unpack, compare SHA-256', async () => {
      const zip = await done('drime_download', { item: `${here}/${NAME}`, workspace: main, to: local });
      const out = path.join(local, 'unpacked');
      mkdirSync(out);
      // This tar reads ZIP on Windows and macOS.
      execFileSync(process.platform === 'win32' ? path.join(process.env.SystemRoot, 'System32', 'tar.exe') : 'tar', ['-xf', zip.result.savedAs, '-C', out]);
      const items = readdirSync(out);
      const got = hashes(items.length === 1 && items[0] === NAME ? path.join(out, NAME) : out);
      const wrong = [...new Set([...Object.keys(got), ...Object.keys(wanted)])].filter((file) => got[file] !== wanted[file]);
      need(wrong.length === 0, `${wrong.length} files differ, for example ${wrong.slice(0, 2)}`);
      return `${Object.keys(got).length} files equal`;
    });
  }
  const [first] = Object.keys(wanted).filter((file) => !file.includes('/'));
  await check('4 copy a folder and a file to the other workspace', async () => {
    await done('drime_copy', { items: [`${here}/${NAME}`], destination: here, workspace: main, toWorkspace: second });
    if (first) await done('drime_copy', { items: [`${here}/${NAME}/${first}`], destination: here, workspace: main, toWorkspace: second });
    same(await tree(`${here}/${NAME}`, main));
    return same(await tree(`${here}/${NAME}`, second));
  });
  const twin = `${here}/${NAME} (1)`;
  await check('7a link on the folder before the move', async () => void (await done('drime_link', { item: twin, workspace: main, action: 'create', allowDownload: false })));
  const before = (await call('drime_link', { item: twin, workspace: main, action: 'get' })).result?.url;
  await check('5 move a folder to the other workspace', async () => {
    await done('drime_move', { items: [twin], destination: here, workspace: main, toWorkspace: second });
    await missing(twin, main);
    return same(await tree(twin, second));
  });
  await check('7b link after the move', async () => {
    const after = await call('drime_link', { item: twin, workspace: second, action: 'get' });
    return after.error ? `gone: ${after.error.code}` : { sameAddress: after.result.url === before, download: after.result.link.allow_download };
  });
  await check('6 move it back', async () => {
    await done('drime_move', { items: [twin], destination: here, workspace: second, toWorkspace: main });
    await missing(twin, second);
    return same(await tree(twin, main));
  });
  await check('move to the main folder of the other workspace, and back', async () => {
    const own = `${FOLDER}-top`;
    await done('drime_move', { items: [twin], newName: own, workspace: main });
    const { id } = (await done('drime_info', { item: `${here}/${own}`, workspace: main })).result;
    roots.push([second, id]);
    await done('drime_move', { items: [id], destination: '/', toWorkspace: second });
    same(await tree(`/${own}`, second));
    await done('drime_move', { items: [id], destination: here, toWorkspace: main });
    return same(await tree(`${here}/${own}`, main));
  });
} catch (error) {
  console.error(error.message);
  results.push(['run', 'FAILED', error.message, 0]);
} finally {
  for (const [workspace, id] of roots.reverse()) {
    await check(`cleanup "${workspace}"`, async () => {
      const gone = await call('drime_delete', { items: [id], permanent: true, confirm: true });
      need(gone.status === 'done' || gone.error?.code === 'NOT_FOUND', JSON.stringify(gone));
    });
  }
  for (const workspace of new Set(roots.map(([name]) => name))) {
    await check(`nothing left in "${workspace}"`, async () => {
      const left = [...(await done('drime_list', { workspace, perPage: 200 })).result.items, ...(await done('drime_trash', { action: 'list', workspace, perPage: 200 })).result.items];
      need(!left.some(({ name }) => name.startsWith(FOLDER)), `${FOLDER} is still there; remove it yourself`);
    });
  }
  await finish();
}
