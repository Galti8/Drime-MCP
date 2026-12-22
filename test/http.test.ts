import { test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createClient, createLimiter } from '../src/http/client.ts';
import { DrimeError } from '../src/http/errors.ts';
import { listAll } from '../src/http/paginate.ts';
import { fitItems, redact } from '../src/format/shape.ts';
import { parseToken } from '../src/setup.ts';
import { mockDrime, type Reply } from './helpers/mock-drime.ts';

const TOKEN = '99|SENTINEL-token-that-must-never-leak';

async function setup(t: TestContext, ...replies: Reply[]) {
  const mock = await mockDrime(t, ...replies);
  const waits: number[] = [];
  const client = createClient({ token: () => TOKEN, baseUrl: mock.baseUrl, sleep: async (ms) => waits.push(ms) });
  return { ...mock, client, waits };
}
const code = (expected: string) => (error: unknown) => error instanceof DrimeError && error.code === expected;

test('sends token, JSON and query; skips undefined query values', async (t) => {
  const { client, seen } = await setup(t, { json: { ok: 1 } });
  assert.deepEqual(await client.request({ method: 'POST', path: '/folders', query: { workspaceId: 0, x: undefined }, body: { name: 'ą' } }), { ok: 1 });
  assert.equal(seen[0]!.url, '/api/v1/folders?workspaceId=0');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${TOKEN}`);
  assert.equal(seen[0]!.headers.accept, 'application/json');
  assert.deepEqual(JSON.parse(seen[0]!.body), { name: 'ą' });
});

test('PUT and DELETE travel as POST, by header or by query', async (t) => {
  const { client, seen } = await setup(t, { json: {} });
  await client.request({ method: 'PUT', path: '/file-entries/1' });
  await client.request({ method: 'DELETE', path: '/workspace/1', override: 'query' });
  assert.equal(seen[0]!.method, 'POST');
  assert.equal(seen[0]!.headers['x-http-method-override'], 'PUT');
  assert.equal(seen[1]!.method, 'POST');
  assert.equal(seen[1]!.url, '/api/v1/workspace/1?_method=DELETE');
  assert.equal(seen[1]!.headers['x-http-method-override'], undefined);
});

test('429 is retried after Retry-After, even for a non-idempotent write', async (t) => {
  const { client, seen, waits } = await setup(t, { status: 429, headers: { 'Retry-After': '7' } }, { json: { id: 5 } });
  assert.deepEqual(await client.request({ method: 'POST', path: '/folders' }), { id: 5 });
  assert.equal(seen.length, 2);
  assert.deepEqual(waits, [7000]);
});

test('429 with a very long Retry-After gives up at once', async (t) => {
  const { client, seen } = await setup(t, { status: 429, headers: { 'Retry-After': '3600' } });
  await assert.rejects(client.request({ path: '/x' }), code('RATE_LIMITED'));
  assert.equal(seen.length, 1);
});

for (const [name, reply] of [['520', { status: 520 }], ['dropped connection', { drop: true }]] as const) {
  test(`${name}: GET is retried, POST is not and reports UNCERTAIN`, async (t) => {
    const get = await setup(t, reply, { json: { ok: 1 } });
    assert.deepEqual(await get.client.request({ path: '/x' }), { ok: 1 });
    assert.equal(get.seen.length, 2);

    const post = await setup(t, reply, { json: { ok: 1 } });
    await assert.rejects(post.client.request({ method: 'POST', path: '/folders' }), code('UNCERTAIN'));
    assert.equal(post.seen.length, 1);
  });
}

test('gives up after 5 attempts with growing waits', async (t) => {
  const { client, seen, waits } = await setup(t, { status: 503 });
  await assert.rejects(client.request({ path: '/x' }), code('SERVER_ERROR'));
  assert.equal(seen.length, 5);
  assert.equal(waits.length, 4);
  assert.ok(waits[3]! >= 2000 && waits[3]! <= 4000);
});

test('timeout of a write is UNCERTAIN; caller abort is not turned into a DrimeError', async (t) => {
  const { client } = await setup(t, { hang: true });
  await assert.rejects(client.request({ method: 'POST', path: '/x', timeoutMs: 50 }), code('UNCERTAIN'));
  await assert.rejects(client.request({ path: '/x', signal: AbortSignal.timeout(50) }), { name: 'TimeoutError' });
});

test('error answers map to codes the model can act on', async (t) => {
  const cases: Array<[number, string, string]> = [
    [401, 'Unauthenticated.', 'AUTH_INVALID'],
    [403, 'This API key is missing the required scope: files.write', 'SCOPE_MISSING'],
    [403, 'This endpoint cannot be accessed with a restricted API key.', 'ROUTE_BLOCKED'],
    [403, 'This action is unauthorized.', 'FORBIDDEN'],
    [404, 'No query results', 'NOT_FOUND'],
    [422, 'Invalid', 'INVALID_PARAMS'],
  ];
  for (const [status, message, expected] of cases) {
    const { client, seen } = await setup(t, { status, json: { message, errors: { name: ['required'] } } });
    await assert.rejects(client.request({ path: '/x' }), (error: unknown) => {
      assert.ok(error instanceof DrimeError);
      const { hint, ...shown } = error.toJSON();
      assert.deepEqual(shown, { code: expected, http: status, drime: message, fields: { name: ['required'] } });
      assert.ok(hint);
      return true;
    });
    assert.equal(seen.length, 1);
  }
});

test('no token: AUTH_MISSING without any request', async (t) => {
  const { baseUrl, seen } = await mockDrime(t, { json: {} });
  await assert.rejects(createClient({ token: () => undefined, baseUrl }).request({ path: '/x' }), code('AUTH_MISSING'));
  assert.equal(seen.length, 0);
});

test('the token and secret fields never come back, in results, errors or stderr', async (t) => {
  const logged = t.mock.method(console, 'error', () => {});
  const ok = await setup(t, { json: { user: { email: 'a@b.c', access_token: TOKEN, tokens: [{ id: 1 }], editor_token: 'e', preview_link_token: 'p', note: `x ${TOKEN} y` } } });
  assert.deepEqual(await ok.client.request({ path: '/users/me' }), { user: { email: 'a@b.c', note: 'x [redacted] y' } });

  const bad = await setup(t, { status: 422, json: { message: `bad ${TOKEN}`, errors: { a: [TOKEN] } } });
  await assert.rejects(bad.client.request({ path: '/x' }), (error: DrimeError) => {
    assert.ok(!`${error.stack}${JSON.stringify(error)}`.includes('SENTINEL'));
    return true;
  });
  assert.equal(logged.mock.callCount(), 0);
});

test('an HTML page with status 200 is an error; an empty answer is null', async (t) => {
  const { client } = await setup(t, { text: '<html>' }, { text: '' });
  await assert.rejects(client.request({ path: '/x' }), code('HTTP_ERROR'));
  assert.equal(await client.request({ path: '/x' }), null);
});

test('download keeps bytes as they are and does not ask for JSON', async (t) => {
  const { client, seen } = await setup(t, { text: `raw ${TOKEN}` });
  assert.equal(await (await client.download({ path: '/file-entries/1' })).text(), `raw ${TOKEN}`);
  assert.notEqual(seen[0]!.headers.accept, 'application/json');
});

test('limiter waits when the minute is full and slows down near the server limit', async () => {
  let now = 0;
  const waits: number[] = [];
  const limiter = createLimiter(async (ms) => { waits.push(ms); now += ms; }, () => now, 2);
  await limiter.take();
  now = 10_000;
  await limiter.take();
  await limiter.take();
  assert.deepEqual(waits, [50_000]);
  limiter.observe(new Headers({ 'X-Ratelimit-Remaining': '99' }));
  now += 60_000;
  await limiter.take();
  assert.deepEqual(waits, [50_000, 1000]);
});

test('listAll reads flat and wrapped pages', async () => {
  const page = (n: number) => ({ data: [n], current_page: n, last_page: 3, total: 3 });
  const expected = { items: [1, 2, 3], total: 3, truncated: false };
  assert.deepEqual(await listAll(async (n) => page(n)), expected);
  assert.deepEqual(await listAll(async (n) => ({ pagination: page(n) })), expected);
  await assert.rejects(listAll(async () => ({ status: 'success' })), code('HTTP_ERROR'));
});

test('listAll stops with a warning on a repeated page and at the item limit', async () => {
  const repeated = await listAll(async (n) => ({ data: [n], current_page: Math.min(n, 2), last_page: 9, total: 9 }));
  assert.deepEqual(repeated.items, [1, 2]);
  assert.equal(repeated.truncated, true);
  assert.match(repeated.warning!, /20,000/);

  const pages = async (n: number) => ({ data: [n, n], current_page: n, last_page: 2, total: 4 });
  assert.deepEqual((await listAll(pages, 3)).items, [1, 1, 2]);
  assert.equal((await listAll(pages, 2)).truncated, true);
  assert.equal((await listAll(pages, 4)).truncated, false);
});

test('fitItems cuts whole items; redact leaves other values alone', () => {
  assert.deepEqual(fitItems(['aaaa', 'bbbb', 'cccc'], 17), { items: ['aaaa', 'bbbb'], truncated: true });
  assert.deepEqual(fitItems(['aaaa'], 17), { items: ['aaaa'], truncated: false });
  assert.deepEqual(redact({ Password: 1, has_password: true, list: [null, 2] }), { hasPassword: true, has_password: true, list: [null, 2] });
});

test('parseToken accepts one bare token only', () => {
  assert.equal(parseToken(`\uFEFF${TOKEN}\r\n`), TOKEN);
  for (const bad of ['', 'short', `token: ${TOKEN}`, `${TOKEN}\n${TOKEN}`]) assert.equal(parseToken(bad), undefined);
});
