import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { findBrowser, photograph } from '../src/local/browser.ts';

const skip = findBrowser() ? false : 'no browser on this computer';
const profiles = () => readdirSync(tmpdir()).filter((name) => name.startsWith('drime-mcp-look-'));

test('a page is photographed in parts, without scripts or network, and nothing is left behind', { skip }, async (t) => {
  let asked = 0;
  const server = createServer((_request, response) => void (asked++, response.end())).listen(0, '127.0.0.1');
  t.after(() => server.close());
  await new Promise((resolve) => server.once('listening', resolve));
  const url = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const before = profiles();
  const html = `<body style="margin:0"><div id="a" style="height:3000px">Żółć</div><img src="${url}/a.png"><script>document.getElementById('a').style.height = '9000px'; fetch('${url}/b')</script></body>`;
  const all = await photograph(html);
  assert.deepEqual([all.total, all.parts.length], [3, 3]);
  for (const part of all.parts) assert.equal(Buffer.from(part, 'base64').subarray(0, 3).toString('hex'), 'ffd8ff');
  assert.equal((await photograph(html, { from: 2, count: 1 })).parts.length, 1);
  assert.equal(asked, 0);
  assert.deepEqual(profiles(), before);
});

test('a cancelled picture ends at once', { skip }, async () => {
  const stop = new AbortController();
  const picture = photograph('<p>x</p>', { signal: stop.signal });
  setTimeout(() => stop.abort(), 50);
  await assert.rejects(picture, { name: 'AbortError' });
});

test('a missing browser is said plainly', async (t) => {
  process.env.DRIME_MCP_BROWSER = '/does/not/exist';
  t.after(() => delete process.env.DRIME_MCP_BROWSER);
  await assert.rejects(photograph('<p>x</p>'), { code: 'NO_BROWSER' });
});
