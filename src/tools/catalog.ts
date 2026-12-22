import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { OPERATIONS } from '../registry/ops.ts';
import { findOperations, getOperation } from '../registry/search.ts';
import type { Operation } from '../registry/types.ts';
import { failure, respond } from '../result/envelope.ts';
import { execute, jsonSchema } from '../result/execute.ts';

function known(id: string): Operation {
  const op = getOperation(id);
  if (op) return op;
  const near = findOperations(id.replace(/([A-Z])/g, ' $1'), 3).map((other) => other.id);
  throw new DrimeError('BAD_INPUT', `There is no operation "${id}". ${near.length > 0 ? `Similar: ${near.join(', ')}. ` : ''}Use drime_find.`);
}

export function registerCatalog(server: McpServer, client: DrimeClient): void {
  const areas = [...new Set(OPERATIONS.map((op) => op.id.split('.')[0]))].join(', ');

  server.registerTool(
    'drime_find',
    {
      title: 'Find a Drime operation',
      description: `Finds what Drime can do, by words in English or Polish ("share link", "przenieś plik"). Areas: ${areas}. Then use drime_describe and drime_run.`,
      inputSchema: z.object({ query: z.string().min(1), limit: z.number().int().min(1).max(60).optional() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query, limit }) => {
      const found = findOperations(query, limit);
      const list = (found.length > 0 ? found : OPERATIONS).map(({ id, title, risk }) => ({ id, title, risk }));
      const text = JSON.stringify(found.length > 0 ? { operations: list } : { note: 'Nothing fits these words. All operations:', operations: list });
      return { content: [{ type: 'text', text }] };
    },
  );

  server.registerTool(
    'drime_describe',
    {
      title: 'Describe a Drime operation',
      description: 'Parameters (JSON Schema), an example, the needed token permission, the risk and known traps of one operation from drime_find.',
      inputSchema: z.object({ id: z.string() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      try {
        const op = known(id);
        const { title, description, risk, scope, traps, example } = op;
        const verified = op.risk === 'read' ? undefined : typeof op.verify === 'function' ? 'the change is read back' : (op.verify as { none: string }).none;
        return { content: [{ type: 'text', text: JSON.stringify({ id, title, description, risk, permission: scope, params: jsonSchema(op), example, traps, verified }) }] };
      } catch (error) {
        return failure('drime_describe', error);
      }
    },
  );

  server.registerTool(
    'drime_run',
    {
      title: 'Run a Drime operation',
      description:
        'Runs one operation from drime_find with the parameters from drime_describe. Look at "ok", "status" and "verified" in the answer, and follow "next". ' +
        'Tell the user names, not ids. workspaceId also takes the name of a workspace; without it the default one is used. When a file is not there, ask the user whether to look in the other workspaces; do not search them unasked. ' +
        'Operations that cannot be undone show a preview first; set confirm: true only after a new message from the user that agrees to it.',
      inputSchema: z.object({ id: z.string(), params: z.record(z.string(), z.unknown()).optional(), confirm: z.boolean().optional() }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    ({ id, params = {}, confirm }, mcp) => respond(id, () => execute({ server, client, mcp }, known(id), params, { confirm })),
  );
}
