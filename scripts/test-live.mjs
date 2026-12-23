// Uses every everyday tool on the real account through the real server, and reads the results back.
// It WRITES to the account: everything happens in one new folder, which is deleted for good at the end. Nothing else is touched.
// Usage: node scripts/test-live.mjs --write
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { loadToken } from '../src/config/secrets.ts';
import { createClient } from '../src/http/client.ts';

if (process.argv[2] !== '--write' || process.argv.length !== 3) {
  console.error('Usage: node scripts/test-live.mjs --write   (writes to your Drime account, then cleans up)');
  process.exit(2);
}
const { call, check, done, finish, FOLDER, local, need, results, run } = await import('./live-harness.mjs');
const names = async (folder) => (await done('drime_list', { folder, perPage: 200 })).result.items.map(({ name }) => name).sort();
const sha = (data) => createHash('sha256').update(data).digest('hex');
const at = (rest) => `/${FOLDER}/${rest}`;

const direct = createClient({ token: loadToken });
let root;
const id = { pages: [], tables: [] };
try {
  const made = await call('drime_mkdir', { path: `/${FOLDER}`, workspace: 'personal' });
  if (made.status !== 'done') throw new Error(made.status === 'skipped' ? `${FOLDER} already exists in Drime. Check it and remove it yourself, then run this again.` : JSON.stringify(made));
  root = made.result.folder.id;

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
    const found = await done('drime_search', { query: 'inside.txt', workspace: 'personal' });
    return { found: found.result.items.some(({ name }) => name === 'inside.txt') };
  });
  await check('tags: add, seen in a listing, remove, delete', async () => {
    const tag = `drime-mcp-test-${id.a}`;
    const added = await run('tags.add', { entryIds: [id.a], tags: [tag] });
    id.tag = added.result.tags.find(({ name }) => name === tag).id;
    const seen = (await done('drime_list', { folder: root })).result.items.find((item) => item.id === id.a).tags;
    need(seen?.includes(tag), 'the listing does not show the tag');
    await run('tags.remove', { entryIds: [id.a], tags: [tag] });
    await done('drime_run', { id: 'tags.delete', params: { id: id.tag }, confirm: true });
  });
  await check('folder colour: set and remove', async () => {
    await run('folders.setColor', { file: id.b, color: '#ff8800' });
    await run('folders.setColor', { file: id.b, color: null });
  });
  await check('comments: add, reply, change, delete', async () => {
    const [comment] = (await run('comments.add', { id: id.a, text: 'one' })).result.comment;
    await run('comments.reply', { id: id.a, commentId: comment.id, text: 'two' });
    await run('comments.update', { id: comment.id, text: 'three' });
    await done('drime_run', { id: 'comments.delete', params: { entryId: id.a, id: comment.id }, confirm: true });
  });
  await check('versions: name one and go back to it', async () => {
    // The tools never replace a file, so the second version is sent directly.
    const form = new FormData();
    // Without the same type Drime keeps two files of one name instead of a new version.
    form.append('file', new Blob(['second'], { type: 'text/plain' }), 'c.txt');
    form.append('parentId', String(root));
    form.append('workspaceId', '0');
    const { fileEntry } = await direct.request({ method: 'POST', path: '/uploads', body: form });
    const [version] = (await run('versions.list', { entryId: fileEntry.id })).result.versions;
    await run('versions.name', { entryId: fileEntry.id, versionId: version.id, name: 'first' });
    await run('versions.revert', { versionId: version.id });
    need((await done('drime_download', { item: fileEntry.id, asText: true })).result.text === text, 'other content');
  });
  await check('pages: create with every kind of layout, read, edit, undo, versions, copy, trash, restore', async () => {
    const title = `drime-mcp-test ${id.a}`;
    const markdown = `## Zażółć {color=blue align=center}\n\nzwykły **gruby** <u>pod</u> <span color="red" bg="yellow">kolor</span> \`kod\` [link](https://drime.cloud)\n\n> [!TIP] 💡\n> rada\n\n> cytat\n\n::: columns\n::: column 2\nlewa\n:::\n::: column\nprawa\n:::\n:::\n\n::: toggle ### Więcej\n- a\n\n  1. b\n- [x] c\n:::\n\n| A | B {bg=green} |\n|---|---|\n| 1 | 2 |\n\n\`\`\`js\nx\n\`\`\`\n\n[[toc]]\n\n---\n\n<br>`;
    const page = (await done('drime_page_write', { title, workspace: 'personal', markdown, icon: '📘', cover: 'ocean' })).result.id;
    id.pages.push(page);
    const seen = (await done('drime_page_read', { page: title, workspace: 'personal' })).result;
    need(seen.markdown === markdown && seen.icon === '📘' && seen.cover === 'ocean', `other page: ${seen.markdown}`);
    need((await run('notes.search', { q: title })).result.notes.some((note) => note.id === page), 'not found by its title');
    await done('drime_page_write', { page, edits: [{ old: 'rada', new: 'lepsza rada' }], title: `${title} b`, icon: '' });
    await done('drime_page_write', { page, undo: true });
    need((await done('drime_page_read', { page })).result.markdown === seen.markdown, 'undo gave another page');
    const [version] = (await run('notes.versions', { noteId: page })).result.versions;
    await run('notes.restoreVersion', { noteId: page, version: version.id });
    id.pages.push((await done('drime_page_copy', { page, title: `${title} copy` })).result.id);
    await run('notes.trash', { noteId: page, workspaceId: 'personal' });
    await run('notes.restore', { noteId: page });
  });
  await check('film: subtitles found by name, linked once, changed, removed', async () => {
    const folder = (await done('drime_mkdir', { path: at('Film/Napisy') })).result.folder.id;
    // Not a playable film: Drime goes by the name, and only the subtitles matter here.
    writeFileSync(path.join(local, '(01 (Test_1) Żagiel.mp4'), randomUUID());
    const film = (await done('drime_upload', { localPath: path.join(local, '(01 (Test_1) Żagiel.mp4'), destination: at('Film') })).result.file.id;
    const cue = (words) => `1\r\n00:00:00,500 --> 00:00:02,000\r\n${words}\r\n\r\n2\r\n00:00:02,000 --> 00:00:04,250\r\n<i>${words}</i> & co\r\n`;
    await done('drime_upload', { text: cue('źródło światła, żółta łódź'), name: 'PL (Test_1)  Żagiel.srt', destination: folder });
    await done('drime_upload', { text: cue('this is the light of the boat'), name: 'EN (Test_1)  Żagiel.srt', destination: folder });
    const linked = (await done('drime_subtitles', { folder: at('Film'), defaultLanguage: 'pl' })).result;
    need(linked.linked.length === 2, JSON.stringify(linked));
    need((await call('drime_subtitles', { folder: at('Film') })).result.alreadyLinked.length === 2, 'linked again');
    const [row] = (await done('drime_films', { folder: at('Film'), text: 'pl' })).result.films;
    need(row.linkedSubtitles.length === 2 && row.files.every(({ state }) => state === 'linked') && row.text.startsWith('źródło światła'), JSON.stringify(row));
    const { trackId } = row.linkedSubtitles.find(({ language }) => language === 'en');
    await run('subtitles.update', { entryId: film, trackId, language: 'en', label: 'English', is_default: true });
    await done('drime_run', { id: 'subtitles.delete', params: { entryId: film, trackId }, confirm: true });
    return row.linkedSubtitles;
  });
  await check('a workflow starts after an upload into its folder, and its last tick ends it', async () => {
    const name = 'test';
    await done('drime_workflow', { action: 'save', name, description: 'test', when: { actions: ['upload'], workspace: 'personal', folder: `/${FOLDER}`, files: ['text'] }, stages: [{ title: 'Look', steps: 'Look at it' }], confirm: true });
    const { workflows } = await done('drime_upload', { text: 'x', name: 'workflow.txt', destination: at('Łódź/B'), workspace: 'personal' });
    need(workflows?.[0].do === 'Look at it', 'not started');
    need((await done('drime_workflow', { action: 'done', name, stage: 1, note: 'ok' })).result.finished, 'not finished');
    await done('drime_workflow', { action: 'delete', name, confirm: true });
    return workflows[0].about;
  });
  await check('comments on a page, and a picture of it', async () => {
    const title = `${FOLDER} rozmowa`;
    const page = (await done('drime_page_write', { title, markdown: '# Żagiel\n\ntekst', workspace: 'personal' })).result.id;
    id.pages.push(page);
    const first = (await done('drime_comments', { page, action: 'add', text: 'Pierwszy' })).result.id;
    await done('drime_comments', { page, action: 'reply', comment: first, text: 'Odpowiedź' });
    const { threads } = (await done('drime_comments', { page })).result;
    need(threads.length === 1 && threads[0].replies.length === 1, `threads: ${JSON.stringify(threads)}`);
    await done('drime_comments', { page, action: 'resolve', comment: first });
    await done('drime_comments', { page, action: 'reopen', comment: first });
    need((await done('drime_page_look', { page })).result.parts === 1, 'the picture has other parts');
  });

  await check('table on a page: create, tick, read, delete', async () => {
    const title = `_drime-mcp-test ${randomUUID().slice(0, 8)}`;
    const { id: page } = (await done('drime_page_write', { title, markdown: 'Filmy', workspace: 'personal' })).result;
    id.pages.push(page);
    const columns = [{ name: 'Film', type: 'text' }, { name: 'YouTube', type: 'checkbox' }, { name: 'Data', type: 'date' }, { name: 'Czas', type: 'number' }, { name: 'Stan', type: 'select', options: ['Do zrobienia', 'Gotowe'] }, { name: 'Tagi', type: 'multi_select', options: ['a', 'b'] }];
    const { id: table } = (await done('drime_table_write', { create: { title, page, columns }, add: [{ Film: 'Żagiel', Data: '2026-11-06', Czas: 62.5, Stan: 'Do zrobienia', Tagi: ['a', 'b'] }, { Film: 'Ster' }] })).result;
    id.tables.push(table);
    const { fields, views } = await direct.request({ path: `/v1/note-databases/${table}` });
    const width = (name) => views[0].config.column_widths?.[fields.find((field) => field.name === name).id];
    need(width('Film') >= 280 && width('YouTube') < 130, `widths: ${JSON.stringify(views[0].config)}`);
    await done('drime_table_write', { table: title, workspace: 'personal', update: [{ row: 'zagiel', set: { YouTube: true, Stan: 'Gotowe', Czas: null } }] });
    await done('drime_table_write', { table, columns: { rename: [{ from: 'YouTube', to: 'YT' }], add: [{ name: 'Insta', type: 'checkbox' }] }, update: [{ row: 'Ster', set: { Insta: true } }] });
    const seen = async () => JSON.stringify((await done('drime_table_read', { table })).result.rows);
    const before = await seen();
    const more = await done('drime_table_write', { table, onlyMissing: true, add: [{ Film: 'ster' }, { Film: 'Maszt' }], update: [{ row: 'Ster', set: { YT: true, Czas: 5, Data: '2026-12-01' } }] });
    need(more.result.added === 1 && more.result.alreadyThere[0] === 'ster', 'onlyMissing added a row that was there');
    await done('drime_table_write', { table, undo: true });
    need((await seen()) === before, `undo left something: ${await seen()} instead of ${before}`);
    const { rows, columns: made } = (await done('drime_table_read', { table: page })).result;
    need(rows[0].YT === true && rows[1].Insta === true, `columns: ${JSON.stringify(rows)}`);
    await done('drime_run', { id: 'tables.deleteColumn', params: { tableId: table, columnId: made.find(({ name }) => name === 'Insta').id }, confirm: true });
    need(JSON.stringify(rows.map(({ id, ...row }) => row)[0]) === JSON.stringify({ Film: 'Żagiel', YT: true, Data: '2026-11-06', Czas: null, Stan: 'Gotowe', Tagi: ['a', 'b'], Insta: false }), JSON.stringify(rows));
    need((await done('drime_page_read', { page })).result.tables[0].id === table, 'the page does not name its table');
    await done('drime_run', { id: 'tables.deleteRow', params: { tableId: table, rowId: rows[1].id }, confirm: true });
    await done('drime_run', { id: 'tables.delete', params: { tableId: table }, confirm: true });
    id.tables.pop();
  });
  if (!process.env.DRIME_BASE_URL) {
    await check('overviews answer', async () => {
      for (const [op, params] of [['files.recent'], ['files.largest'], ['account.usage'], ['files.activity', { entryId: root }], ['folders.usage', { folderId: root }], ['notes.trashed'], ['notes.list']]) await run(op, params);
    });
  }
  await check('history has every change', async () => (await done('drime_history', { limit: 200 })).result.items.length);
} catch (error) {
  console.error(error.message);
  results.push(['run', 'FAILED', error.message, 0]);
} finally {
  for (const table of id.tables) await check('cleanup of a table', () => direct.request({ method: 'DELETE', path: `/v1/note-databases/${table}` }));
  for (const page of id.pages) {
    await check('cleanup of a page', async () => {
      await direct.request({ method: 'DELETE', path: `/v1/notes/${page}`, query: { workspaceId: 0 } });
      await direct.request({ method: 'DELETE', path: `/v1/notes/${page}/force` });
    });
  }
  if (root) {
    await check('cleanup', async () => {
      await done('drime_delete', { items: [root], permanent: true, confirm: true });
      need(!(await names('/')).includes(FOLDER), `${FOLDER} is still in Drime; remove it yourself`);
      const trash = (await done('drime_trash', { action: 'list', perPage: 200, workspace: 'personal' })).result.items;
      return { leftInTrash: trash.filter(({ id, name }) => id >= root && name).length };
    });
  }
  await finish();
}
