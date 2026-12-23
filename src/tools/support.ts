import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkPref, needsHuman, PREF_KEYS, readPrefs, setPref, unsetPref } from '../config/prefs.ts';
import { DrimeError } from '../http/errors.ts';
import { confirmWithUser } from '../mcp/context.ts';

function toolError(error: unknown): CallToolResult {
  if (!(error instanceof DrimeError)) throw error;
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(error) }] };
}

export function registerPrefs(server: McpServer): void {
  server.registerTool(
    'drime_prefs',
    {
      title: 'Drime preferences',
      description:
        'Reads or saves lasting preferences, used by every session. Save one only when the user asks for it ("always download to ..."). ' +
        `Keys: ${PREF_KEYS.join(', ')}. ` +
        'downloadDir: existing local folder, full path; unset = the system Downloads folder. uploadFolder: Drime folder like "/Inbox". onConflict: fail, skip or rename. ' +
        'verify: basic or full. places.<name>: "drime:/Folder" or "local:<full path>", later used as @name. ' +
        'localAccess and journal are changed only with the user\'s approval.',
      inputSchema: z.object({
        action: z.enum(['get', 'set', 'unset']),
        key: z.string().optional().describe('Needed for set and unset'),
        value: z.union([z.string(), z.number(), z.boolean(), z.record(z.string(), z.unknown())]).optional().describe('Needed for set'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ action, key, value }, ctx) => {
      try {
        if (action === 'get') return saved(readPrefs());
        if (key === undefined || (action === 'set' && value === undefined)) {
          throw new DrimeError('BAD_INPUT', action === 'set' ? 'set needs key and value' : 'unset needs key');
        }
        if (action === 'set') checkPref(key, value);
        if (needsHuman(key)) {
          const change = action === 'set' ? `${key} = ${JSON.stringify(value)}` : `${key} back to its default`;
          const answer = await confirmWithUser(server, ctx, `Change a protected Drime MCP setting: ${change}?`);
          if (answer.status === 'pending') return answer.result;
          if (answer.status === 'declined') throw new DrimeError('DECLINED', `${key} was not changed`);
          if (answer.status === 'unsupported') throw new DrimeError('TERMINAL_ONLY', `${key} cannot be changed from this client`);
        }
        return saved(action === 'set' ? setPref(key, value) : unsetPref(key));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

const saved = (prefs: unknown): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify({ ok: true, status: 'done', prefs }) }] });
