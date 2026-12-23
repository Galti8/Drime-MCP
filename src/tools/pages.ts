import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';
import { FORMAT } from '../pages/markdown.ts';
import { copyPage, COVERS, readPage, writePage } from '../recipes/pages.ts';
import { lookAt } from '../recipes/look.ts';
import { findWorkspace } from '../recipes/workspaces.ts';
import { respond } from '../result/envelope.ts';

const page = z.string().min(1).describe('Title, link or id of the page');
const workspace = z.union([z.number().int().nonnegative(), z.string().min(1)]).optional().describe('Name of the workspace ("personal" = the main one). Omit it unless the user named one');
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

export function registerPages(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_page_read',
    {
      title: 'Read a Drime page',
      description: 'Shows a page ("strona", note) with its whole layout as Markdown, and its icon and cover. Always read a page before changing it. All pages of a workspace: drime_run notes.list.',
      inputSchema: z.object({ page, offset: z.number().int().nonnegative().optional().describe('For long pages: where to go on, from "next"'), workspace }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ page, offset, workspace }, mcp) => respond('drime_page_read', async () => readPage({ server, client, mcp }, page, await findWorkspace(client, workspace, mcp.mcpReq.signal), offset)),
  );

  server.registerTool(
    'drime_page_look',
    {
      title: 'See a Drime page',
      description: 'A picture of a page, to judge its layout with your own eyes: after building or changing one, or when the user speaks about how it looks. For the words use drime_page_read. Needs Chrome, Edge or Chromium on this computer.',
      inputSchema: z.object({ page, part: z.number().int().positive().optional().describe('For long pages: where to go on, from "next"'), workspace }),
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    ({ page, part, workspace }, mcp) => respond('drime_page_look', async () => lookAt({ server, client, mcp }, page, await findWorkspace(client, workspace, mcp.mcpReq.signal), part)),
  );

  server.registerTool(
    'drime_page_write',
    {
      title: 'Create or change a Drime page',
      description:
        'Without "page" creates a page. With it, changes one: edits for small changes, markdown for a new layout of the whole page. Only what you give is changed, and undo: true takes back the last change made here. ' +
        `When the user wants a page to look better, keep all of its words and use the layout: boxes for tips and warnings, columns, tables, fold-outs, an icon and a cover, with few colours. Good for lists and reports: one emoji at the start of each main heading, --- between the parts, totals in columns with one box each (INFO all, SUCCESS done, WARNING still to do) and not in a table as well, remarks in a TIP box.\nmarkdown is ${FORMAT}`,
      inputSchema: z.object({
        page: page.optional(),
        title: z.string().min(1).max(255).optional(),
        markdown: z.string().max(400_000).optional().describe('The whole page. For an existing page also give updatedAt'),
        updatedAt: z.string().optional().describe('From drime_page_read; stops the write when somebody changed the page since'),
        edits: z.array(z.object({ old: z.string().min(1), new: z.string() })).min(1).max(100).optional().describe('Pieces of the Markdown to replace. Each "old" must be there exactly once'),
        icon: z.string().max(16).optional().describe('One emoji; "" removes it'),
        cover: z.union([z.enum(['', ...COVERS]), z.url({ protocol: /^https$/ })]).optional().describe('A ready background or an https picture; "" removes it'),
        dropKept: z.boolean().optional().describe('true only when the user wants the [[keep n]] things gone'),
        undo: z.boolean().optional(),
        preview: z.boolean().optional().describe('true: save nothing, only show a picture of the page as it would be'),
        workspace,
      }),
      annotations: WRITE,
    },
    (input, mcp) => respond('drime_page_write', async () => writePage({ server, client, mcp }, { ...input, workspace: await findWorkspace(client, input.workspace, mcp.mcpReq.signal) })),
  );

  server.registerTool(
    'drime_page_copy',
    {
      title: 'Copy a Drime page',
      description: 'Makes a copy of a page, also in another workspace. The original is not changed.',
      inputSchema: z.object({ page, workspace, toWorkspace: workspace.describe('Workspace for the copy. Default: the same one'), title: z.string().min(1).max(255).optional().describe('Default: the same title') }),
      annotations: WRITE,
    },
    ({ page, workspace, toWorkspace, title }, mcp) =>
      respond('drime_page_copy', async () => {
        const [from, to] = await Promise.all([workspace, toWorkspace].map((name) => findWorkspace(client, name, mcp.mcpReq.signal)));
        return copyPage({ server, client, mcp }, page, from, to, title);
      }),
  );
}
