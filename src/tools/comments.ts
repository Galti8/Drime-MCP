import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';
import { comments } from '../recipes/comments.ts';
import { findWorkspace } from '../recipes/workspaces.ts';
import { respond } from '../result/envelope.ts';

const page = z.string().min(1).describe('Title, link or id of the page');
const workspace = z.union([z.number().int().nonnegative(), z.string().min(1)]).optional().describe('Name of the workspace ("personal" = the main one). Omit it unless the user named one');
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

export function registerComments(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_comments',
    {
      title: 'Comments on a Drime page',
      description:
        'Lists and writes comments on a page ("strona", note). list shows them as threads: author, date and text, replies nested, and the first words of the block each one hangs on. ' +
        'add writes a new top comment, reply answers one, resolve and reopen close and open one. Colleagues see them at once, so write only what the user asked for, in their words. Resolved ones are not listed.',
      inputSchema: z.object({
        page,
        action: z.enum(['list', 'add', 'reply', 'resolve', 'reopen']).default('list').describe('What to do. Default: list'),
        text: z.string().trim().min(1).max(5000).optional().describe('The text of the comment, for add and reply. Only what the user asked for, in their words'),
        comment: z.string().regex(/^[\w-]+$/, 'An id from list').optional().describe('Id of the comment to reply to, resolve or reopen'),
        offset: z.number().int().nonnegative().optional().describe('For long lists: where to go on, from "next"'),
        workspace,
      }),
      annotations: WRITE,
    },
    ({ workspace, ...input }, mcp) =>
      respond('drime_comments', async () => comments({ server, client, mcp }, { ...input, workspace: await findWorkspace(client, workspace, mcp.mcpReq.signal) })),
  );
}
