// A big file, a call cancelled half way and a folder with many files, on the real account.
// It WRITES to the account: everything happens in one new folder, which is deleted for good at the end.
// Usage: node scripts/test-live-load.mjs --write [megabytes]
import { createHash, randomBytes } from 'node:crypto';
import { createReadStream, mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream/promises';

const megabytes = Number(process.argv[3] ?? 105);
if (process.argv[2] !== '--write' || !(megabytes > 0)) {
  console.error('Usage: node scripts/test-live-load.mjs --write [megabytes]   (writes to your Drime account, then cleans up)');
  process.exit(2);
}
const { call, check, done, finish, FOLDER, local, need, results } = await import('./live-harness.mjs');
const name = `${FOLDER}-load`;
const FILES = 210;
const sha = async (file) => {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file), hash);
  return hash.digest('hex');
};

let root;
try {
  const made = await call('drime_mkdir', { path: `/${name}`, workspace: 'personal' });
  if (made.status !== 'done') throw new Error(`${name} could not be created; if it exists, check it and remove it yourself: ${JSON.stringify(made.error ?? made.status)}`);
  root = made.result.folder.id;
  const big = path.join(local, 'big.bin');
  const chunk = randomBytes(1024 * 1024);
  writeFileSync(big, Buffer.concat(Array.from({ length: megabytes }, () => chunk)));
  const many = path.join(local, 'many');
  mkdirSync(many);
  for (let number = 0; number < FILES; number++) writeFileSync(path.join(many, `${number}.txt`), String(number));

  await check(`${megabytes} MB: send with progress, SHA-256 compared by Drime, download, compare`, async () => {
    let steps = 0;
    const { file } = (await done('drime_upload', { localPath: big, destination: root, verify: 'full' }, { onprogress: () => steps++ })).result;
    need(steps > 2, `only ${steps} progress messages`);
    const saved = (await done('drime_download', { item: file.id, to: path.join(local, 'back.bin') })).result.savedAs;
    need((await sha(saved)) === (await sha(big)), 'the downloaded file differs');
    return { progressMessages: steps };
  });
  await check('cancelled half way: no file, noted in the history', async () => {
    const stop = new AbortController();
    const cancelled = await call('drime_upload', { localPath: big, name: 'cancelled.bin', destination: root }, { signal: stop.signal, onprogress: ({ progress }) => progress > 0 && stop.abort() }).then(() => false, () => true);
    need(cancelled, 'the call ended before it could be cancelled');
    await new Promise((resolve) => setTimeout(resolve, 3000));
    const items = (await done('drime_list', { folder: root })).result.items;
    need(!items.some((item) => item.name === 'cancelled.bin'), 'the file is there');
    const last = (await done('drime_history', { limit: 5 })).result.items.map((item) => item.status);
    need(last.includes('cancelled'), `history: ${last}`);
  });
  await check(`folder with ${FILES} files: send, list page by page`, async () => {
    const sent = await done('drime_upload', { localPath: many, destination: root });
    const seen = new Set();
    let pages = 0;
    for (let more = true; more; ) {
      const { items, page } = (await done('drime_list', { folder: sent.result.id, perPage: 100, page: ++pages })).result;
      for (const item of items) seen.add(item.name);
      more = page.hasMore;
    }
    need(seen.size === FILES, `${seen.size} of ${FILES} listed`);
    return { pages };
  });
} catch (error) {
  console.error(error.message);
  results.push(['run', 'FAILED', error.message, 0]);
} finally {
  if (root) await check('cleanup', async () => void (await done('drime_delete', { items: [root], permanent: true, confirm: true })));
  await finish();
}
