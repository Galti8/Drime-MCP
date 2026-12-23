import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';
import { linkSubtitles, showFilms } from '../recipes/films.ts';
import { COLUMN_TYPES, readTable, writeTable } from '../recipes/tables.ts';
import { findWorkspace } from '../recipes/workspaces.ts';
import { respond } from '../result/envelope.ts';

const ref = z.union([z.number().int().positive(), z.string().min(1)]);
const workspace = z.union([z.number().int().nonnegative(), z.string().min(1)]).optional().describe('Name of the workspace ("personal" = the main one). Omit it unless the user named one');
const language = z.string().regex(/^[a-z]{2}$/).describe('Two letters, like pl or en');
const offset = z.number().int().nonnegative().optional().describe('Where to go on, from "next"');
const cell = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);
const row = z.record(z.string(), cell);
const column = z.object({ name: z.string().min(1).max(100), type: z.enum(COLUMN_TYPES), options: z.array(z.string().min(1)).min(1).max(50).optional().describe('For select and multi_select') });
const READ = { readOnlyHint: true, openWorldHint: true };
const WRITE = { readOnlyHint: false, destructiveHint: false, openWorldHint: true };

export function registerFilms(server: McpServer, client: DrimeClient): void {
  const space = (wanted: string | number | undefined, signal: AbortSignal) => findWorkspace(client, wanted, signal);

  server.registerTool(
    'drime_films',
    {
      title: 'Films of a Drime folder with their subtitles',
      description:
        'All films in a folder and its subfolders: length, whether it is vertical, when the film was made and uploaded, linked subtitles, and the .srt/.vtt files that belong to it (matched by name, wherever they are below the folder) with their mistakes. "notMeasured" names what Drime does not know yet about a new film. ' +
        'With text it also gives what is said in each film (from its subtitles), when the user wants to know what the films are about. Transcripts that Drime made itself are read only with the user\'s yes.',
      inputSchema: z.object({
        folder: ref.describe('Path like "/Courses/Welding" or id'), text: language.optional().describe('Language of the wanted text, like pl'),
        transcripts: z.boolean().optional().describe('With text: for films without subtitles use the transcripts Drime made. Only when the user agreed'),
        confirm: z.boolean().optional().describe('true only after the user has seen the preview and agreed'), offset, workspace,
      }),
      annotations: READ,
    },
    ({ workspace, ...input }, mcp) => respond('drime_films', async () => showFilms({ server, client, mcp }, { ...input, workspace: await space(workspace, mcp.mcpReq.signal) })),
  );

  server.registerTool(
    'drime_subtitles',
    {
      title: 'Link subtitles to films in Drime',
      description:
        'Links .srt/.vtt files that are in Drime to their films, so that the player shows them. Start with folder: it links every file that clearly fits and has no mistakes, and reports the rest for the user to decide. ' +
        'Then pairs, instead of folder, links exactly what the user decided. Subtitles that are linked already stay as they are. To change or remove linked ones: drime_find "subtitles".',
      inputSchema: z.object({
        folder: ref.optional(),
        pairs: z.array(z.object({ film: ref, subtitles: ref, language })).min(1).max(100).optional(),
        languages: z.array(language).min(1).optional().describe('Only these. Default: all'),
        defaultLanguage: language.optional().describe('Shown without the viewer choosing it, usually the language of the film. Used where a film has no default yet'),
        workspace,
      }),
      annotations: WRITE,
    },
    ({ workspace, ...input }, mcp) => respond('drime_subtitles', async () => linkSubtitles({ server, client, mcp }, { ...input, workspace: await space(workspace, mcp.mcpReq.signal) })),
  );

  server.registerTool(
    'drime_table_read',
    {
      title: 'Read a Drime table',
      description: 'Shows a table (database, "tabela", "baza") from a Drime page: columns, options and rows. drime_page_read names the tables of a page.',
      inputSchema: z.object({ table: z.string().min(1).describe('Title or id of the table, or the page it is on'), offset, workspace }),
      annotations: READ,
    },
    ({ table, offset, workspace }, mcp) => respond('drime_table_read', async () => readTable({ server, client, mcp }, table, await space(workspace, mcp.mcpReq.signal), offset)),
  );

  server.registerTool(
    'drime_table_write',
    {
      title: 'Change or create a Drime table',
      description:
        'Changes cells of a table (ticks checkboxes, sets options, dates, numbers), adds rows, adds or renames columns, or creates a table on a page. Read the table first and use its names of columns, options and rows. ' +
        'Only the given cells change; undo: true takes back the last write to a table. Tick only what you checked or what the user told you.',
      inputSchema: z.object({
        table: z.string().min(1).optional().describe('Title or id of an existing table'),
        update: z.array(z.object({ row: z.string().min(1).describe('Name or id of the row'), set: row.describe('Column name to new value: {"YouTube": true}. null empties a cell') })).min(1).max(200).optional(),
        add: z.array(row).min(1).max(200).optional().describe('New rows, column name to value. Dates like 2027-01-31'),
        onlyMissing: z.boolean().optional().describe('With add: skips rows whose name is already in the table, for repeating an interrupted call or for lists that grow'),
        undo: z.boolean().optional().describe('With table only: takes back the last write to it'),
        columns: z.object({
          add: z.array(column).min(1).max(30).optional(),
          rename: z.array(z.object({ from: z.string().min(1), to: z.string().min(1).max(100) })).min(1).max(30).optional(),
        }).optional().describe('Changes the columns of an existing table before the rows; update and add use the new names. To delete a column: drime_run tables.deleteColumn'),
        create: z.object({
          title: z.string().min(1).max(255),
          page: z.string().min(1).describe('Page that gets the table at its end'),
          columns: z.array(column).min(1).max(30).describe('The first one names the rows and has to be text'),
        }).optional(),
        workspace,
      }),
      annotations: WRITE,
    },
    ({ workspace, ...input }, mcp) => respond('drime_table_write', async () => writeTable({ server, client, mcp }, { ...input, workspace: await space(workspace, mcp.mcpReq.signal) })),
  );
}
