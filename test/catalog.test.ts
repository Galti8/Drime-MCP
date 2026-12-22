// drime_find / drime_describe / drime_run over stdio against a fake Drime that remembers changes.
import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fakeDrime } from './helpers/fake-drime.ts';
import { tempHome } from './helpers/home.ts';

const ENTRY = fileURLToPath(new URL('../src/index.ts', import.meta.url));

async function start(t: TestContext, human?: 'accept' | 'decline', era: 'legacy' | 'modern' = 'modern') {
  const { env } = tempHome(t);
  const drime = await fakeDrime(t);
  const client = new Client(
    { name: 'catalog-test', version: '1' },
    { capabilities: human ? { elicitation: { form: {} } } : {}, ...(era === 'modern' ? { versionNegotiation: { mode: 'auto' as const } } : {}) },
  );
  const asked: string[] = [];
  if (human) {
    client.setRequestHandler('elicitation/create', async (request) => {
      asked.push(request.params.message);
      return human === 'accept' ? { action: 'accept' as const, content: { confirm: true } } : { action: 'decline' as const };
    });
  }
  await client.connect(
    new StdioClientTransport({
      command: process.execPath, args: [ENTRY],
      env: { ...process.env, ...env, DRIME_API_TOKEN: '99|SENTINEL-token-that-must-never-leak', DRIME_BASE_URL: drime.baseUrl } as Record<string, string>,
    }),
  );
  t.after(() => client.close());
  const call = async (name: string, args: Record<string, unknown>) => {
    const result = await client.callTool({ name, arguments: args });
    const { text } = (result.content as Array<{ text: string }>)[0]!;
    assert.ok(!text.includes('SENTINEL'));
    return { isError: result.isError === true, ...JSON.parse(text) };
  };
  const writes = () => drime.seen.filter((request) => request.method === 'POST');
  return { ...drime, asked, call, writes, run: (id: string, params: object = {}, confirm?: boolean) => call('drime_run', { id, params, ...(confirm === undefined ? {} : { confirm }) }) };
}

test('find, describe and helpful errors', async (t) => {
  const { call, run, seen } = await start(t);
  assert.equal((await call('drime_find', { query: 'udostępnij link' })).operations[0].id, 'links.create');
  assert.ok((await call('drime_find', { query: 'xyzzy' })).operations.length > 30);
  const described = await call('drime_describe', { id: 'files.move' });
  assert.deepEqual(described.params.required, ['entryIds', 'destinationId']);
  assert.match((await call('drime_describe', { id: 'files.delete' })).error.drime, /files\./);
  const bad = await run('files.move', { entryIds: ['1'], destinationId: 2 });
  assert.equal(bad.isError, true);
  assert.equal(bad.error.code, 'BAD_INPUT');
  assert.ok(bad.error.fields.schema && bad.error.fields.example);
  assert.equal(seen.length, 0);
});

test('a file missing in the default workspace: the model is told to ask about the others, and nothing else is searched', async (t) => {
  const { run, seen } = await start(t);
  const missing = await run('files.list', { query: 'umowa najmu' });
  assert.deepEqual(missing.workspace, { id: 0, from: 'default' });
  assert.match(missing.next, /ask whether to look in the other workspaces: "Firma" \(7\), "Archiwum" \(8\)/);
  assert.match(missing.warnings[0], /only found something similar/);
  assert.deepEqual(seen.filter((request) => request.url.includes('query=')).map((request) => new URL(request.url, 'http://x').searchParams.get('workspaceId')), ['0']);

  const found = await run('files.list', { query: 'umowa najmu', workspaceId: 7 });
  assert.equal(found.result.items.some((item: { name: string }) => item.name === 'Umowa najmu 2026.pdf'), true);
  assert.equal(found.next, undefined);
  assert.equal((await run('files.list', { query: 'private' })).next, undefined);
});

test('an entry of another workspace works without naming the workspace', async (t) => {
  const { run, seen, entries } = await start(t);
  const folder = await run('files.list', { folderId: 20 });
  assert.deepEqual(folder.workspace, { id: 7, from: 'entry' });
  assert.equal(folder.result.items.length, 1);
  assert.equal((await run('files.update', { entryId: 21, name: 'nowa.pdf' })).status, 'done');
  assert.equal(entries.get(21)!.name, 'nowa.pdf');
  assert.match(seen.find((request) => request.headers['x-http-method-override'] === 'PUT')!.url, /workspaceId=7/);
  assert.equal((await run('folders.create', { name: 'Aneksy', parentId: 20 })).result.folder.workspaceId, 7);
});

test('a workspace that does not exist is an error, not an empty list, and the preference is used', async (t) => {
  const { run, call, writes } = await start(t);
  const wrong = await run('files.list', { workspaceId: 999 });
  assert.equal(wrong.error.code, 'BAD_INPUT');
  assert.match(wrong.error.drime, /0 = personal, 7 = Firma, 8 = Archiwum/);
  assert.equal((await run('files.list', { workspaceId: 8 })).status, 'done');
  assert.equal((await run('folders.create', { name: 'x', parentId: null, workspaceId: 999 })).error.code, 'BAD_INPUT');
  assert.equal(writes().length, 0);
  await call('drime_prefs', { action: 'set', key: 'workspaceId', value: 7 });
  const listed = await run('files.list');
  assert.deepEqual(listed.workspace, { id: 7, from: 'prefs' });
  assert.equal(listed.result.items[0].name, 'Umowy');
});

test('writes are read back; an unclear answer is settled by looking', async (t) => {
  const { run, trouble, entries } = await start(t);
  const created = await run('folders.create', { name: 'Nowy', parentId: null });
  assert.equal(created.ok, true);
  assert.equal(created.verified.passed, true);
  const id = created.result.folder.id;

  trouble.next = 'after';
  const trashed = await run('files.trash', { entryIds: [1] });
  assert.equal(trashed.status, 'done', JSON.stringify(trashed));

  trouble.next = 'after';
  const unclear = await run('folders.create', { name: 'Drugi', parentId: null });
  assert.equal(unclear.status, 'uncertain');
  assert.equal(unclear.isError, true);

  trouble.next = 'before';
  const link = await run('links.create', { entryId: id, allow_edit: true });
  assert.equal(link.status, 'failed');
  assert.equal((await run('links.create', { entryId: id, allow_edit: true })).status, 'done');

  const typo = await run('files.trash', { entryIds: [555] });
  assert.equal(typo.error.code, 'INVALID_PARAMS');
  assert.ok(entries.has(id));
});

for (const era of ['legacy', 'modern'] as const) {
  test(`deleting for good, ${era} era: a person decides, the model cannot confirm for them`, async (t) => {
    const no = await start(t, 'decline', era);
    no.entries.get(1)!.deleted_at = 'now';
    const declined = await no.run('files.deleteForever', { entryIds: [1] }, true);
    assert.equal(declined.status, 'skipped');
    assert.match(no.asked[0]!, /private\.txt/);
    assert.equal(no.writes().length, 0);

    const yes = await start(t, 'accept', era);
    yes.entries.get(1)!.deleted_at = 'now';
    const gone = await yes.run('files.deleteForever', { entryIds: [1] });
    assert.equal(gone.status, 'done', JSON.stringify(gone));
    assert.equal(yes.asked.length, 1);
    assert.ok(!yes.entries.has(1));
  });
}

test('a client that cannot ask gets a preview first', async (t) => {
  const { run, writes, entries, workspaces } = await start(t);
  assert.match((await run('files.deleteForever', { entryIds: [1] }, true)).error.drime, /not in the trash/);
  entries.get(1)!.deleted_at = 'now';
  const preview = await run('files.deleteForever', { entryIds: [1] });
  assert.equal(preview.status, 'preview');
  assert.equal(preview.ok, false);
  assert.match(preview.result.wouldAffect[0], /private\.txt/);
  assert.match((await run('workspaces.delete', { id: 7 })).result.wouldAffect[0], /Firma.*2 member/);
  assert.equal(writes().length, 0);
  assert.equal((await run('files.deleteForever', { entryIds: [1] }, true)).status, 'done');
  assert.equal((await run('workspaces.delete', { id: 7 }, true)).status, 'done');
  assert.deepEqual(workspaces.map((workspace) => workspace.id), [8]);
});
