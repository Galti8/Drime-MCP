// F0 probe: a throwaway MCP server exercising the SDK features later phases rely on.
import { setTimeout as sleep } from 'node:timers/promises';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio } from '@modelcontextprotocol/server/stdio';
import { z } from 'zod';
import { confirmWithUser } from '../../src/mcp/context.ts';

const state = { done: -1, running: false };

serveStdio(() => {
  const server = new McpServer({ name: 'probe', version: '0.0.0' });
  server.registerTool(
    'probe',
    {
      description: 'Counts to `steps`, optionally asking the human first.',
      inputSchema: z.object({ steps: z.number().int(), ask: z.boolean() }),
      outputSchema: z.object({ done: z.number(), confirmed: z.string() }),
    },
    async ({ steps, ask }, ctx) => {
      let confirmed = 'not asked';
      if (ask) {
        const answer = await confirmWithUser(server, ctx, 'Delete 3 files permanently?');
        if (answer.status === 'pending') return answer.result;
        confirmed = answer.status;
      }
      state.done = 0;
      state.running = true;
      while (state.done < steps && !ctx.mcpReq.signal.aborted) {
        const progressToken = ctx.mcpReq._meta?.progressToken;
        if (progressToken !== undefined) {
          await ctx.mcpReq.notify({
            method: 'notifications/progress',
            params: { progressToken, progress: state.done + 1, total: steps },
          });
        }
        await sleep(10);
        state.done++;
      }
      state.running = false;
      const out = { done: state.done, confirmed };
      return { content: [{ type: 'text', text: JSON.stringify(out) }], structuredContent: out };
    },
  );
  server.registerTool('probe_state', { description: 'Last probe counter.', inputSchema: z.object({}) }, async () => ({
    content: [{ type: 'text', text: JSON.stringify(state) }],
  }));
  return server;
});
