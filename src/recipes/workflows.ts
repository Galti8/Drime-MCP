import { existsSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { writeFileAtomic } from '../config/atomic.ts';
import { dirs } from '../config/dirs.ts';
import { listEntries, same, type Entry as Saved } from '../config/library.ts';
import { DrimeError } from '../http/errors.ts';
import type { Envelope } from '../result/envelope.ts';
import { isAnswer, type Call, type Reply } from '../result/execute.ts';
import { record } from '../result/journal.ts';
import { filesBelow, pathNames, type Entry } from './path.ts';
import { workspaceName } from './workspaces.ts';

/** What can start a workflow. Only work done through this server is noticed. */
export const ACTIONS = ['upload', 'move', 'copy', 'folder', 'rename', 'delete', 'subtitles', 'page', 'table'] as const;
export type Action = (typeof ACTIONS)[number];
/** These happen on pages, which are in no folder. */
export const ON_PAGES: readonly Action[] = ['page', 'table'];
export const FILE_TYPES = ['video', 'audio', 'image', 'pdf', 'text'] as const;

export interface When {
  actions: Action[];
  workspace?: string;
  /** Path; folders below it count too. */
  folder?: string;
  files?: string[];
}
export interface Stage {
  title: string;
  steps: string;
}
export interface Workflow {
  name: string;
  description: string;
  /** Without it the workflow only starts when somebody asks for it. */
  when?: When;
  stages: Stage[];
}

const listOf = (text = '') => text.split(',').map((one) => one.trim()).filter(Boolean);

export function toWorkflow({ name, head, text }: Saved): Workflow {
  const actions = listOf(head.actions).filter((one): one is Action => (ACTIONS as readonly string[]).includes(one));
  const files = listOf(head.files);
  const [before, ...parts] = `\n${text}`.split(/\n## /);
  const stages = parts.map((part) => ({ title: part.split('\n', 1)[0]!.trim(), steps: part.slice(part.split('\n', 1)[0]!.length).trim() }));
  return {
    name, description: head.description ?? '',
    ...(actions.length ? { when: { actions, ...(head.workspace ? { workspace: head.workspace } : {}), ...(head.folder ? { folder: head.folder } : {}), ...(files.length ? { files } : {}) } } : {}),
    stages: stages.length ? stages : [{ title: name, steps: before!.trim() }],
  };
}

export function fromWorkflow({ name, description, when, stages }: Workflow): Saved {
  const head: Record<string, string> = { description };
  if (when?.workspace) head.workspace = when.workspace;
  if (when?.folder) head.folder = when.folder;
  if (when) head.actions = when.actions.join(', ');
  if (when?.files) head.files = when.files.join(', ');
  return { name, head, text: stages.map(({ title, steps }) => `## ${title}\n${steps}`).join('\n\n') };
}

export const listWorkflows = (): Workflow[] => listEntries('workflows').map(toWorkflow);
export const findWorkflow = (name: string): Workflow | undefined => listWorkflows().find((workflow) => same(workflow.name, name));

export const startsBy = ({ when }: Workflow): string =>
  when
    ? `by itself after: ${when.actions.join(', ')}${when.files ? ` of ${when.files.join(', ')} files` : ''}, in ${when.workspace ? `workspace "${when.workspace}"` : 'every workspace'}${when.folder ? `, folder ${when.folder} and below` : ''}`
    : 'only when the user asks for it';

/** One go through the stages. It is kept on this computer, so that another session can go on with it. */
interface Run {
  started: string;
  updated: string;
  /** Index of the stage to do now. */
  stage: number;
  notes: string[];
  about: string[];
}

const STALE_MS = 12 * 3_600_000;
const MAX_ABOUT = 100;
const runFile = (name: string) => path.join(dirs().state, 'workflows', `${name}.json`);
const saveRun = (name: string, run: Run) => writeFileAtomic(runFile(name), JSON.stringify({ ...run, updated: new Date().toISOString() }));

export function readRun({ name, stages }: Workflow): Run | undefined {
  if (!existsSync(runFile(name))) return undefined;
  try {
    const run = JSON.parse(readFileSync(runFile(name), 'utf8')) as Run;
    // The workflow may have been shortened since.
    return { ...run, stage: Math.min(run.stage, stages.length - 1) };
  } catch {
    return undefined;
  }
}
export const stopRun = (name: string): void => rmSync(runFile(name), { force: true });

/** What to do now, and the ticked list around it. */
export function progress(workflow: Workflow, run: Run) {
  const { title, steps } = workflow.stages[run.stage]!;
  return {
    workflow: workflow.name, stage: run.stage + 1, of: workflow.stages.length, title, do: steps, about: run.about,
    list: workflow.stages.map((stage, index) => `${index < run.stage ? '[x]' : index === run.stage ? '[now]' : '[ ]'} ${index + 1}. ${stage.title}${run.notes[index] ? ` - ${run.notes[index]}` : ''}`),
  };
}
export const howToTick = (workflow: Workflow, run: Run): string =>
  `When stage ${run.stage + 1} is really done, tick it off: drime_workflow action "done", name "${workflow.name}", stage ${run.stage + 1}, note with what came out. ${run.stage + 1 < workflow.stages.length ? 'The answer has the next stage.' : 'It is the last one.'} If a stage waits for the user, ask, end your turn, and tick it after the answer.`;

/** Whether this session knows about the open runs already. */
let told = false;
const FORGET_MS = 7 * 86_400_000;

/** For the first answer of a session: runs that an earlier one left open, usually because they wait for the user. */
export function leftOpen(): string | undefined {
  if (told) return undefined;
  told = true;
  try {
    const open = listWorkflows().flatMap((workflow) => {
      const run = readRun(workflow);
      return run && Date.now() - Date.parse(run.updated) < FORGET_MS ? [`"${workflow.name}" at stage ${run.stage + 1} of ${workflow.stages.length} ("${workflow.stages[run.stage]!.title}"), about: ${run.about.slice(-3).join('; ') || workflow.description}`] : [];
    });
    if (open.length > 0) return `An earlier session left a Drime workflow open: ${open.join('. ')}. If the user's message answers it or is about the same thing, call drime_workflow get now: it has what was found and proposed. Otherwise leave it.`;
  } catch {
    // Unreadable files are reported by drime_status.
  }
  return undefined;
}

/** Starts a run, or adds to the open one. */
export function begin(workflow: Workflow, about: string[]): { run: Run; fresh: boolean } {
  told = true;
  const now = new Date().toISOString();
  const old = readRun(workflow);
  const fresh = !old || Date.now() - Date.parse(old.updated) > STALE_MS;
  // What an abandoned run was about is still not done, so it goes into the new one.
  const run: Run = { ...(fresh ? { started: now, stage: 0, notes: [] } : old!), updated: now, about: [...new Set([...(old?.about ?? []), ...about])].slice(-MAX_ABOUT) };
  saveRun(workflow.name, run);
  if (fresh) record('workflow.start', { name: workflow.name }, Date.now(), 'done');
  return { run, fresh };
}

/** Ticks one stage off. The number has to be the open one, so that nothing is ticked twice or skipped. */
export function tick(workflow: Workflow, stage: number, note: string): Run | undefined {
  const run = readRun(workflow);
  if (!run) throw new DrimeError('CONFLICT', `"${workflow.name}" is not running. Action "start" starts it`);
  if (stage !== run.stage + 1) throw new DrimeError('CONFLICT', `Stage ${run.stage + 1} of "${workflow.name}" is open, not ${stage}`, undefined, progress(workflow, run));
  run.notes[run.stage] = note;
  run.stage += 1;
  if (run.stage < workflow.stages.length) {
    saveRun(workflow.name, run);
    return run;
  }
  stopRun(workflow.name);
  record('workflow.finish', { name: workflow.name }, Date.parse(run.started), 'done');
  return undefined;
}

export interface Happened {
  action: Action;
  workspaceId: number;
  /** The folder it happened in; null is the main one. */
  folder?: number | null;
  items: Entry[];
}

async function fits(call: Call, { when }: Workflow, { action, workspaceId, folder, items }: Happened): Promise<string | undefined> {
  const { client, mcp: { mcpReq: { signal } } } = call;
  if (!when?.actions.includes(action)) return undefined;
  const workspace = await workspaceName(client, workspaceId, signal);
  if (when.workspace && !same(when.workspace, workspace)) return undefined;
  const names = folder === undefined ? undefined : await pathNames(client, folder, signal);
  if (when.folder) {
    const wanted = when.folder.split('/').filter(Boolean);
    if (!names || !wanted.every((name, index) => names[index] !== undefined && same(names[index], name))) return undefined;
  }
  let found = items;
  if (when.files) {
    found = items.filter(({ type }) => when.files!.includes(type));
    for (const item of items) if (item.type === 'folder' && item.id) found.push(...(await filesBelow(client, { id: item.id, workspaceId }, signal)).files.map(({ entry }) => entry).filter(({ type }) => when.files!.includes(type)));
    if (found.length === 0) return undefined;
  }
  const said = found.slice(0, 20).map(({ name }) => JSON.stringify(name)).join(', ');
  return `${action} in ${names ? `/${names.join('/')} of ` : ''}workspace "${workspace}"${said ? `: ${said}${found.length > 20 ? ` and ${found.length - 20} more` : ''}` : ''}`;
}

/** Looks whether work that was just done starts a workflow of the user, and puts the reminder into the answer. */
export async function remind(call: Call, reply: Reply, happened: Happened): Promise<Reply> {
  if (!isAnswer(reply) || !['done', 'partial'].includes(reply.status)) return reply;
  const reminders: unknown[] = [];
  const next: string[] = [];
  try {
    for (const workflow of listWorkflows()) {
      const about = await fits(call, workflow, happened);
      if (!about) continue;
      const { run, fresh } = begin(workflow, [about]);
      const now = progress(workflow, run);
      if (fresh) {
        reminders.push(now);
        next.push(`The user's Drime workflow "${workflow.name}" has started by itself because of this work. Finish the rest of the user's request first, for example the other files; then, in the same turn, do stage 1 as written in "workflows". ${howToTick(workflow, run)}`);
      } else {
        reminders.push({ workflow: now.workflow, stage: now.stage, of: now.of, title: now.title });
        next.push(`The Drime workflow "${workflow.name}" is open at stage ${now.stage} of ${now.of} ("${now.title}")${run.stage > 0 ? '; if this change is not part of it, the earlier stages did not know about it yet' : ''}. Go on with it when the user's request is done; drime_workflow action "get" shows what to do.`);
      }
    }
  } catch (error) {
    // The work itself is done; a broken workflow must not turn it into a failure.
    return { ...reply, warnings: [...(reply.warnings ?? []), `The Drime workflows could not be checked: ${(error as Error).message}`] };
  }
  if (reminders.length === 0) return reply;
  return { ...reply, workflows: reminders, next: [reply.next, ...next].filter(Boolean).join(' ') } satisfies Envelope;
}
