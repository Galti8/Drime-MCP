import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkEntryName, deleteEntry, fromTemplate, guideText, listTemplates, saveEntry } from '../config/library.ts';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { expandPlace, resolveFolder, splitPath } from '../recipes/path.ts';
import { ACTIONS, begin, FILE_TYPES, findWorkflow, fromWorkflow, howToTick, listWorkflows, ON_PAGES, progress, readRun, startsBy, stopRun, tick, toWorkflow, type When, type Workflow } from '../recipes/workflows.ts';
import { findWorkspace, workspaceName } from '../recipes/workspaces.ts';
import { respond } from '../result/envelope.ts';
import { approve, type Call } from '../result/execute.ts';
import { record } from '../result/journal.ts';

const show = (workflow: Workflow) => `${workflow.name}: ${workflow.description}\nStarts ${startsBy(workflow)}\n\n${fromWorkflow(workflow).text}`;
const brief = (workflow: Workflow) => {
  const run = readRun(workflow);
  return { name: workflow.name, description: workflow.description, starts: startsBy(workflow), stages: workflow.stages.length, ...(run ? { openAtStage: run.stage + 1, since: run.started } : {}) };
};
export const workflowList = () => listWorkflows().map(brief);

/** A workspace or folder with a typing mistake would mean a workflow that never starts. */
async function checked({ client, mcp }: Call, when: When): Promise<When> {
  const { signal } = mcp.mcpReq;
  if ((when.folder || when.files) && when.actions.some((action) => ON_PAGES.includes(action))) throw new DrimeError('BAD_INPUT', `folder and files do not go with ${ON_PAGES.join(' and ')}: pages are in no folder`);
  if (when.folder && !when.workspace) throw new DrimeError('BAD_INPUT', 'folder needs workspace');
  if (!when.workspace) return when;
  const id = (await findWorkspace(client, when.workspace, signal))!;
  const folder = when.folder && expandPlace(when.folder, 'drime');
  if (folder) await resolveFolder(client, folder, id, signal);
  return { ...when, workspace: (await workspaceName(client, id, signal)).trim(), ...(folder ? { folder: `/${splitPath(folder).join('/')}` } : {}) };
}

export function registerWorkflows(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_workflow',
    {
      title: 'Drime workflow: stages that start after work in Drime',
      description:
        'A Drime workflow is a list of stages the user wants done after certain work, for example "whenever films are added to workspace X, look whether their summary is up to date". It starts by itself: the answer of the tool that did the work says so in "workflows" and "next". ' +
        'Then do the open stage and tick it off with done (stage number, and note: what came out); the answer has the next stage. get shows a workflow and its open stage, start starts one by hand, stop drops the open run when the user does not want it. ' +
        'To make or change one: guide explains it and lists templates; save with template and fill, or with description, when and stages. Saving and deleting need the user\'s approval. The stages do not replace the user\'s yes where one is needed.',
      inputSchema: z.object({
        action: z.enum(['list', 'get', 'done', 'start', 'stop', 'save', 'delete', 'guide']),
        name: z.string().trim().min(1).optional().describe('Needed for all but list and guide'),
        stage: z.number().int().positive().optional().describe('For done: number of the stage that is finished'),
        note: z.string().trim().min(1).max(1000).optional().describe('For done: what came out, for the later stages. For start: what it is about, like the folder'),
        description: z.string().trim().min(1).max(200).regex(/^[^\r\n]*$/, 'One line').optional().describe('For save: one line, what it is for'),
        when: z.object({
          actions: z.array(z.enum(ACTIONS)).min(1).describe('What starts it. "New files" are upload, move and copy'),
          workspace: z.string().min(1).optional().describe('Name of the workspace; without it every workspace'),
          folder: z.string().min(1).optional().describe('Path; folders below it count too'),
          files: z.array(z.enum(FILE_TYPES)).min(1).optional().describe('Only when such files are among them'),
        }).nullable().optional().describe('For save: when it starts by itself. null: only when the user asks for it. Missing: the conditions of the template, or none'),
        stages: z.array(z.object({ title: z.string().trim().min(1).max(120).regex(/^[^\r\n]*$/, 'One line'), steps: z.string().trim().min(1).max(5000) })).min(1).max(20).optional().describe('For save: in the order they are done'),
        template: z.string().optional().describe('For save: name of a template from guide'),
        fill: z.record(z.string(), z.string()).optional().describe('For save with a template: its blanks, like {"workspace": "Team"}'),
        confirm: z.boolean().optional().describe('true only after the user has seen the preview and agreed'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    ({ action, name, stage, note, description, when, stages, template, fill, confirm }, mcp) =>
      respond('drime_workflow', async () => {
        const done = { status: 'done', action: 'drime_workflow' } as const;
        if (action === 'guide') return { ...done, result: { guide: guideText('workflows'), templates: listTemplates('workflows') } };
        if (action === 'list') return { ...done, result: { workflows: workflowList() } };
        if (!name) throw new DrimeError('BAD_INPUT', `${action} needs name`);
        const old = findWorkflow(name);
        if (!old && action !== 'save') throw new DrimeError('NOT_FOUND', `There is no workflow "${name}". Saved: ${listWorkflows().map((one) => one.name).join(', ') || 'none'}`);
        const call = { server, client, mcp };
        const started = Date.now();
        if (action === 'get') {
          const run = readRun(old!);
          return { ...done, result: { ...old!, starts: startsBy(old!), ...(run ? { open: progress(old!, run) } : {}) }, next: run ? howToTick(old!, run) : 'It is not running now. Action "start" starts it when the user wants that.' };
        }
        if (action === 'start') {
          const { run, fresh } = begin(old!, note ? [note] : []);
          return { ...done, result: progress(old!, run), ...(fresh ? {} : { warnings: ['It was running already, so it goes on at the open stage. "stop" first to begin anew.'] }), next: howToTick(old!, run) };
        }
        if (action === 'stop') {
          const run = readRun(old!);
          stopRun(old!.name);
          return { ...done, status: run ? 'done' : 'skipped', result: run ? { stopped: progress(old!, run).list } : { note: 'It was not running' } };
        }
        if (action === 'done') {
          if (!stage || !note) throw new DrimeError('BAD_INPUT', 'done needs stage and note');
          const { run, since } = tick(old!, stage, note);
          return run ? { ...done, result: progress(old!, run), next: `Now stage ${run.stage + 1}. ${howToTick(old!, run)}` } : { ...done, result: { workflow: old!.name, finished: true, ...(since.length ? { cameInMeanwhile: since } : {}) }, next: `That was the last stage. Tell the user briefly what came out.${since.length ? ' "cameInMeanwhile" was added after stage 1. If it is not work of this workflow itself and was not covered, start the workflow again for it.' : ''}` };
        }
        if (action === 'delete') {
          const answer = await approve(call, 'drime_workflow delete', `Delete the Drime workflow "${old!.name}"?`, [show(old!)], undefined, confirm);
          if (answer) return answer;
          stopRun(old!.name);
          deleteEntry('workflows', old!.name);
          record('workflow.delete', { name: old!.name }, started, 'done', true);
          return { ...done, result: { deleted: old } };
        }

        checkEntryName(name);
        const base = template ? toWorkflow(fromTemplate('workflows', template, fill ?? {})) : undefined;
        const wanted = when === undefined ? base?.when : (when ?? undefined);
        const plan = { name: old?.name ?? name, description: description ?? base?.description ?? '', when: wanted && (await checked(call, wanted)), stages: (stages ?? base?.stages ?? []).map(({ title, steps }) => ({ title, steps: steps.replace(/\r\n/g, '\n') })) };
        if (!plan.description || plan.stages.length === 0) throw new DrimeError('BAD_INPUT', 'save needs description and stages, or template');
        if (plan.stages.some(({ steps }) => /^## /m.test(steps))) throw new DrimeError('BAD_INPUT', 'A line in steps cannot begin with "## ", because that marks a new stage');
        // Later sessions will be told to follow this text, so nothing that an agent picked up from a file may get in unseen.
        const answer = await approve(call, 'drime_workflow save', `${old ? 'Replace' : 'Save'} this Drime workflow for all later sessions?`, [show(plan)], old, confirm);
        if (answer) return answer;
        saveEntry('workflows', fromWorkflow(plan));
        const kept = findWorkflow(name);
        const ok = kept !== undefined && show(kept) === show(plan);
        record('workflow.save', { name: plan.name }, started, ok ? 'done' : 'failed', ok);
        return { ...done, status: ok ? 'done' : 'failed', verified: { passed: ok }, result: { saved: plan.name, starts: startsBy(plan), stages: plan.stages.length, ...(old ? { before: old } : {}) } };
      }),
  );
}
