import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { createClient } from '../src/http/client.ts';
import { EXTRA } from '../src/registry/extra.ts';
import { EXCLUDED, OPERATIONS } from '../src/registry/ops.ts';
import { findOperations } from '../src/registry/search.ts';
import { hasNameMatch } from '../src/recipes/workspaces.ts';
import { compact, fit } from '../src/format/shape.ts';
import { buildRequest, checkParams } from '../src/result/execute.ts';
import { mockDrime } from './helpers/mock-drime.ts';

test('every operation is complete', () => {
  assert.equal(new Set(OPERATIONS.map((op) => op.id)).size, OPERATIONS.length);
  for (const op of OPERATIONS) {
    assert.match(op.id, /^[a-z]+\.[a-zA-Z]+$/);
    if (op.risk !== 'read') assert.ok(op.verify, `${op.id}: no verify`);
    if (op.risk === 'destructive') assert.ok(op.preview, `${op.id}: no preview`);
    assert.deepEqual([...op.path.matchAll(/\{(\w+)\}/g)].map((match) => match[1]), Object.keys(op.inPath ?? {}), op.id);
    const names = [op.inPath, op.inQuery, op.inBody, op.fixed].flatMap((shape) => Object.keys(shape ?? {}));
    assert.equal(new Set(names).size, names.length, `${op.id}: a parameter in two places`);
  }
});

test('the example of every operation goes out with the right method, path, query and body', async (t) => {
  const { baseUrl, seen } = await mockDrime(t, { json: {} });
  const client = createClient({ token: () => 'x'.repeat(30), baseUrl });
  for (const op of OPERATIONS) {
    const params = checkParams(op, op.example);
    await client.request(buildRequest(op, params));
    const request = seen.at(-1)!;
    const url = new URL(request.url, 'http://x');
    const disguised = op.method === 'PUT' || op.method === 'DELETE';
    assert.equal(request.method, disguised ? 'POST' : op.method, op.id);
    assert.equal(request.headers['x-http-method-override'] ?? url.searchParams.get('_method') ?? request.method, op.method, op.id);
    url.searchParams.delete('_method');
    const expectedPath = op.path.replace(/\{(\w+)\}/g, (_match, name: string) => encodeURIComponent(String(op.example[name])));
    assert.equal(url.pathname, `/api/v1${expectedPath}`, op.id);
    const given = (shape = {}) => Object.fromEntries(Object.entries(op.example).filter(([key]) => key in shape));
    assert.deepEqual(Object.fromEntries(url.searchParams), Object.fromEntries(Object.entries(given(op.inQuery)).map(([key, value]) => [key, String(value)])), op.id);
    assert.deepEqual(request.body ? JSON.parse(request.body) : {}, { ...Object.fromEntries(Object.keys(given(op.inBody)).map((key) => [key, params[key]])), ...op.fixed }, op.id);
  }
});

test('parameters are checked before anything is sent', () => {
  const op = (id: string) => OPERATIONS.find((candidate) => candidate.id === id)!;
  for (const [id, params, message] of [
    ['files.move', { entryIds: ['abc'], destinationId: 1 }, /entryIds/],
    ['files.move', { entryIds: [1] }, /destinationId/],
    ['files.trash', { entryIds: [1], deleteForever: true }, /deleteForever/],
    ['files.update', { entryId: 1 }, /Nothing to change/],
    ['links.create', { entryId: 1, allow_edit: true }, /allow_edit/],
  ] as const) {
    assert.throws(() => checkParams(op(id), { ...params }), { code: 'BAD_INPUT', message }, id);
  }
  assert.deepEqual(buildRequest(op('files.list'), { deletedOnly: true, starredOnly: false }).query, { deletedOnly: 1, starredOnly: 0 });
});

test('drime_find understands English and Polish', () => {
  const expected: Record<string, string> = {
    'share link': 'links.create', 'udostępnij link': 'links.create', 'udostepnij plik osobie': 'sharing.invite',
    'delete file': 'files.trash', 'usuń plik': 'files.trash', 'usuń plik na zawsze': 'files.deleteForever', 'opróżnij kosz': 'trash.empty',
    'przywróć z kosza': 'files.restore', 'zmień nazwę pliku': 'files.update', 'rename file': 'files.update', 'przenieś plik': 'files.move',
    'nowy folder': 'folders.create', 'create folder': 'folders.create', 'szukaj pliku': 'files.list', 'find file': 'files.list',
    'wolne miejsce': 'account.space', 'rozpakuj zip': 'files.extract', 'lista przestrzeni': 'workspaces.list', 'skopiuj plik': 'files.copy',
    'kto otworzył plik': 'tracking.stats', 'wersje strony': 'notes.versions', 'usuń link': 'links.delete', 'wersje pliku': 'versions.list', 'przywróć poprzednią wersję': 'versions.revert',
    'usuń napisy z filmu': 'subtitles.delete', 'zmień domyślne napisy': 'subtitles.update', 'lista tabel': 'tables.list', 'usuń wiersz z tabeli': 'tables.deleteRow', 'usuń tabelę': 'tables.delete',
    'dodaj komentarz': 'comments.add', 'dodaj tag': 'tags.add', 'usuń notatkę': 'notes.trash', 'największe pliki': 'files.largest', 'rozmiar folderu': 'folders.usage', 'ostatnie pliki': 'files.recent',
  };
  const wrong = Object.entries(expected).filter(([query, id]) => findOperations(query)[0]?.id !== id).map(([query, id]) => `${query}: ${findOperations(query, 3).map((op) => op.id)} instead of ${id}`);
  assert.deepEqual(wrong, []);
  assert.deepEqual(findOperations('xyzzy'), []);
});

test('a name matches when it has all the words, whatever the case and accents', () => {
  const items = [{ name: 'Umowa Najmu – Łódź 2026.pdf' }, { name: 'inne.txt' }];
  for (const query of ['umowa', 'lodz', 'najmu umowa', 'ŁÓDŹ 2026']) assert.equal(hasNameMatch(items, query), true, query);
  for (const query of ['umowa 2027', 'faktura']) assert.equal(hasNameMatch(items, query), false, query);
});

test('answers are shortened to what a model needs', () => {
  const entry = { id: 1, hash: 'h', name: 'a', type: 'text', file_name: 'uuid', file_size: 5, parent_id: null, workspace_id: 0, updated_at: 'd', blurhash: 'x' };
  assert.deepEqual(compact({ folder: entry }), { folder: { id: 1, hash: 'h', name: 'a', type: 'text', size: 5, parentId: null, workspaceId: 0, updatedAt: 'd' } });
  const cut = fit({ status: 'ok', list: Array.from({ length: 100 }, (_item, index) => index) }, 100);
  assert.equal(cut.truncated, true);
  assert.ok(JSON.stringify(cut.value).length <= 100);
  assert.equal((cut.value as { status: string }).status, 'ok');
  assert.equal(fit({ body: 'x'.repeat(200) }, 100).truncated, true);
});

const SNAPSHOTS = new URL('../docs/research/snapshots/', import.meta.url);
const snapshot = existsSync(SNAPSHOTS) ? readdirSync(SNAPSHOTS).filter((name) => name.startsWith('openapi-') && name.endsWith('.yaml')).sort().at(-1) : undefined;

/** Parameters Drime needs although its documentation does not name them. */
const UNDOCUMENTED = [
  'GET /workspace_roles workspaceId',
  // The documented expires_at, allow_edit and allow_download are ignored without an error (research/12).
  ...['expiresAt', 'allowEdit', 'allowDownload'].map((name) => `POST /file-entries/{entryId}/shareable-link ${name}`),
];

test('contract: every documented route is offered or excluded with a reason, with the documented names', { skip: !snapshot && 'run scripts/fetch-snapshots.mjs' }, () => {
  const spec = parse(readFileSync(new URL(snapshot!, SNAPSHOTS), 'utf8'));
  const deref = (node: any): any => (node?.$ref ? deref(node.$ref.slice(2).split('/').reduce((at: any, key: string) => at[key], spec)) : node);
  const documented = new Map<string, { names: Set<string>; required: string[] }>();
  for (const [path, item] of Object.entries<any>(spec.paths)) {
    for (const method of ['get', 'post', 'put', 'delete', 'patch']) {
      if (!item[method]) continue;
      const parameters = [...(item.parameters ?? []), ...(item[method].parameters ?? [])].map(deref).filter((parameter) => parameter.in !== 'header' && parameter.name !== '_method');
      const body = Object.values<any>(deref(item[method].requestBody)?.content ?? {}).map(({ schema }) => deref(schema));
      documented.set(`${method.toUpperCase()} ${path}`, {
        names: new Set([...parameters.map(({ name }) => name), ...body.flatMap((schema) => Object.keys(schema?.properties ?? {}))]),
        required: [...parameters.filter(({ required }) => required).map(({ name }) => name), ...body.flatMap((schema) => schema?.required ?? [])],
      });
    }
  }
  // When Drime documents one of these, it moves to ops.ts.
  assert.deepEqual(EXTRA.filter((op) => documented.has(`${op.method} ${op.path}`)).map((op) => op.id), []);
  const official = OPERATIONS.filter((op) => !EXTRA.includes(op));
  const offered = new Set(official.map((op) => `${op.method} ${op.path}`));
  assert.deepEqual([...documented.keys()].filter((route) => !offered.has(route) && !(route in EXCLUDED)), [], 'new routes');
  assert.deepEqual([...offered, ...Object.keys(EXCLUDED)].filter((route) => !documented.has(route)), [], 'routes that no longer exist');
  for (const op of official) {
    const route = `${op.method} ${op.path}`;
    const { names, required } = documented.get(route)!;
    const ours = [op.inPath, op.inQuery, op.inBody, op.fixed].flatMap((shape) => Object.keys(shape ?? {}));
    assert.deepEqual(ours.filter((name) => !names.has(name) && !UNDOCUMENTED.includes(`${route} ${name}`)), [], `${op.id}: unknown names`);
    assert.deepEqual(required.filter((name) => !ours.includes(name)), [], `${op.id}: missing required`);
  }
});
