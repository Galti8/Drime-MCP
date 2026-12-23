import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { OPERATIONS } from '../registry/ops.ts';
import { findOperations, getOperation, notOffered } from '../registry/search.ts';
import type { Operation } from '../registry/types.ts';
import { failure, respond } from '../result/envelope.ts';
import { findWorkspace, forgetWorkspaces } from '../recipes/workspaces.ts';
import { checkParams, execute, jsonSchema, type Call, type Reply } from '../result/execute.ts';
import { copy, move, update } from './core.ts';

function known(id: string): Operation {
  const op = getOperation(id);
  if (op) return op;
  const near = findOperations(id.replace(/([A-Z])/g, ' $1'), 3).map((other) => other.id);
  throw new DrimeError('BAD_INPUT', `There is no operation "${id}". ${near.length > 0 ? `Similar: ${near.join(', ')}. ` : ''}Use drime_find.`);
}

/** Moves, copies and renames go the way of their own tools, which look for taken names and folders put into themselves. */
async function runOne(call: Call, id: string, input: Record<string, unknown>, confirm?: boolean): Promise<Reply> {
  const op = known(id);
  if (id === 'files.update') return update(call, input);
  if (id !== 'files.move' && id !== 'files.copy') {
    try {
      return await execute(call, op, input, { confirm });
    } finally {
      // The remembered list is wrong after a change of the workspaces.
      if (id.startsWith('workspaces.') && op.risk !== 'read') forgetWorkspaces(call.client);
    }
  }
  const workspaceId = await findWorkspace(call.client, input.workspaceId as string | number | undefined, call.mcp.mcpReq.signal);
  const { entryIds, destinationId } = checkParams(op, { ...input, workspaceId }) as { entryIds: number[]; destinationId?: number | null };
  if (id === 'files.move') return move(call, { items: entryIds, destination: destinationId ?? '/', toWorkspace: workspaceId });
  return destinationId === undefined ? execute(call, op, input) : copy(call, entryIds, destinationId ?? '/', undefined, workspaceId);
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
      const missing = notOffered(query);
      const text = JSON.stringify(missing ? { note: missing, operations: found.length > 0 ? list : [] } : found.length > 0 ? { operations: list } : { note: 'Nothing fits these words. All operations:', operations: list });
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
        'Operations that cannot be undone, and invitations, show a preview first; set confirm: true only after a new message from the user that agrees to it.',
      inputSchema: z.object({ id: z.string(), params: z.record(z.string(), z.unknown()).optional(), confirm: z.boolean().optional() }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    ({ id, params = {}, confirm }, mcp) => respond(id, () => runOne({ server, client, mcp }, id, params, confirm)),
  );
}
