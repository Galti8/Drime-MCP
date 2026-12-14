// F0: proves the SDK v2 features later phases rely on, on both protocol eras, over real stdio.
import { describe, test, type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

type Era = 'legacy' | 'modern';
type Answer = { action: 'accept' | 'decline' | 'cancel'; content?: Record<string, unknown> };
const PROBE = fileURLToPath(new URL('./fixtures/probe-server.ts', import.meta.url));

async function connect(t: TestContext, era: Era, answer?: Answer) {
  const client = new Client(
    { name: 'f0-test', version: '0.0.0' },
    {
      capabilities: answer ? { elicitation: { form: {} } } : {},
      ...(era === 'modern' ? { versionNegotiation: { mode: 'auto' as const } } : {}),
    },
  );
  const asked: string[] = [];
  if (answer) {
    client.setRequestHandler('elicitation/create', async (request) => {
      asked.push(request.params.message);
      return answer;
    });
  }
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [PROBE] }));
  t.after(() => client.close());
  return { client, asked };
}

const text = (result: { content?: unknown }) => (result.content as Array<{ text: string }>)[0]!.text;

for (const era of ['legacy', 'modern'] as const) {
  describe(`SDK v2 over stdio, ${era} era`, () => {
    test('negotiates the expected era', async (t) => {
      const { client } = await connect(t, era);
      assert.equal(client.getProtocolEra(), era);
    });

    test('structuredContent matches outputSchema and the text block', async (t) => {
      const { client } = await connect(t, era);
      const result = await client.callTool({ name: 'probe', arguments: { steps: 2, ask: false } });
      assert.deepEqual(result.structuredContent, { done: 2, confirmed: 'not asked' });
      assert.deepEqual(JSON.parse(text(result)), result.structuredContent);
    });

    test('progress notifications reach the client', async (t) => {
      const { client } = await connect(t, era);
      const seen: number[] = [];
      await client.callTool(
        { name: 'probe', arguments: { steps: 3, ask: false } },
        { onprogress: (p) => seen.push(p.progress) },
      );
      assert.deepEqual(seen, [1, 2, 3]);
    });

    test('cancelling the call stops the handler', async (t) => {
      const { client } = await connect(t, era);
      const controller = new AbortController();
      // abort once the handler has demonstrably started (3 progress steps), not after a fixed delay
      const call = client.callTool(
        { name: 'probe', arguments: { steps: 500, ask: false } },
        { signal: controller.signal, onprogress: (p) => p.progress >= 3 && controller.abort('user clicked stop') },
      );
      await assert.rejects(call);
      await sleep(200);
      const state = JSON.parse(text(await client.callTool({ name: 'probe_state', arguments: {} })));
      assert.equal(state.running, false, 'handler still running after cancel');
      assert.ok(state.done > 0 && state.done < 500, `handler ran ${state.done} steps`);
    });

    test('human says yes: the action runs', async (t) => {
      const { client, asked } = await connect(t, era, { action: 'accept', content: { confirm: true } });
      const result = await client.callTool({ name: 'probe', arguments: { steps: 1, ask: true } });
      assert.deepEqual(result.structuredContent, { done: 1, confirmed: 'accepted' });
      assert.deepEqual(asked, ['Delete 3 files permanently?']);
    });

    for (const answer of [{ action: 'decline' }, { action: 'cancel' }, { action: 'accept', content: { confirm: false } }] as Answer[]) {
      test(`human answers ${JSON.stringify(answer)}: declined`, async (t) => {
        const { client } = await connect(t, era, answer);
        const result = await client.callTool({ name: 'probe', arguments: { steps: 1, ask: true } });
        assert.equal((result.structuredContent as { confirmed: string }).confirmed, 'declined');
      });
    }

    test('client without elicitation: unsupported, no question sent', async (t) => {
      const { client } = await connect(t, era);
      const result = await client.callTool({ name: 'probe', arguments: { steps: 1, ask: true } });
      assert.equal((result.structuredContent as { confirmed: string }).confirmed, 'unsupported');
    });
  });
}
