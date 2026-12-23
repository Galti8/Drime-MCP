import type { CallToolResult, McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkPref, needsHuman, PREF_KEYS, readPrefs, setPref, unsetPref } from '../config/prefs.ts';
import { DrimeError } from '../http/errors.ts';
import type { DrimeClient } from '../http/client.ts';
import { confirmWithUser } from '../mcp/context.ts';
import { findWorkspace, workspaceName } from '../recipes/workspaces.ts';

function toolError(error: unknown): CallToolResult {
  if (!(error instanceof DrimeError)) throw error;
  return { isError: true, content: [{ type: 'text', text: JSON.stringify(error) }] };
}

export function registerPrefs(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_prefs',
    {
      title: 'Drime preferences',
      description:
        'Reads or saves lasting preferences, used by every session. Save one only when the user asks for it ("always download to ..."). ' +
        `Keys: ${PREF_KEYS.join(', ')}. ` +
        'downloadDir: existing local folder, full path; unset = the system Downloads folder. uploadFolder: Drime folder like "/Inbox". onConflict: fail, skip or rename. ' +
        'verify: basic or full. places.<name>: "drime:/Folder" or "local:<full path>", later used as @name. ' +
        'writeWorkspaces: list of workspace names; nothing outside them can be changed, reading stays possible. localAccess, journal and writeWorkspaces are changed only with the user\'s approval.',
      inputSchema: z.object({
        action: z.enum(['get', 'set', 'unset']),
        key: z.string().optional().describe('Needed for set and unset'),
        value: z.union([z.string(), z.number(), z.boolean(), z.array(z.union([z.string(), z.number()])), z.record(z.string(), z.unknown())]).optional().describe('Needed for set'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    async ({ action, key, value: given }, ctx) => {
      try {
        if (action === 'get') return saved(readPrefs());
        if (key === undefined || (action === 'set' && given === undefined)) {
          throw new DrimeError('BAD_INPUT', action === 'set' ? 'set needs key and value' : 'unset needs key');
        }
        const { signal } = ctx.mcpReq;
        // Names, because that is what the user knows and has to agree to; saved as ids, because a name can change.
        const spaces = action === 'set' && key === 'writeWorkspaces' && Array.isArray(given) ? await Promise.all(given.map(async (one) => (await findWorkspace(client, one, signal))!)) : undefined;
        const value = spaces ?? given;
        if (action === 'set') checkPref(key, value);
        if (needsHuman(key)) {
          const shown = spaces ? await Promise.all(spaces.map((id) => workspaceName(client, id, signal))) : value;
          const change = action === 'set' ? `${key} = ${JSON.stringify(shown)}` : `${key} back to its default`;
          const answer = await confirmWithUser(server, ctx, `Change a protected Drime MCP setting: ${change}?`);
          if (answer.status === 'pending') return answer.result;
          if (answer.status === 'declined') throw new DrimeError('DECLINED', `${key} was not changed`);
          if (answer.status === 'unsupported') throw new DrimeError('TERMINAL_ONLY', `${key} cannot be changed from this client. The user can do it in a terminal: drime-mcp prefs ${action} ${key}${action === 'set' ? ` ${JSON.stringify(value)}` : ''}`);
        }
        return saved(action === 'set' ? setPref(key, value) : unsetPref(key));
      } catch (error) {
        return toolError(error);
      }
    },
  );
}

const saved = (prefs: unknown): CallToolResult => ({ content: [{ type: 'text', text: JSON.stringify({ ok: true, status: 'done', prefs }) }] });
