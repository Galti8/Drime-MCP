import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkRoutineName, deleteRoutine, findRoutine, listRoutines, saveRoutine, type Routine } from '../config/routines.ts';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { respond } from '../result/envelope.ts';
import { approve } from '../result/execute.ts';
import { record } from '../result/journal.ts';

const show = ({ name, description, steps }: Routine) => `${name}: ${description}\n\n${steps}`;

export function registerRoutines(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_routine',
    {
      title: 'The user\'s own routines',
      description:
        'Routines ("czynności", like skills) are instructions the user saved once for jobs that come back: which folder to take, what to do with it, how the result has to look, where to move things. ' +
        'get one before doing a job it is for, and follow it. save adds or replaces one when the user explains how something should always be done, or wants a routine changed: get it first and send all of it with the change. ' +
        'Write the steps for an agent who knows nothing of this conversation: paths and workspaces by name, the tools to use, what to ask the user, how to check the result. Leave open what differs each time ("the folder the user names"). ' +
        'Put in only what the user wants, and never passwords or tokens. Saving and deleting need the user\'s approval.',
      inputSchema: z.object({
        action: z.enum(['list', 'get', 'save', 'delete']),
        name: z.string().trim().min(1).optional().describe('The word the user says for it, like "podsumuj". Needed for all but list'),
        description: z.string().trim().min(1).max(200).regex(/^[^\r\n]*$/, 'One line').optional().describe('One line: what it does and when to use it. Needed for save'),
        steps: z.string().trim().min(1).max(10_000).optional().describe('The instructions, as Markdown. Needed for save'),
        confirm: z.boolean().optional().describe('true only after the user has seen the preview and agreed'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    ({ action, name, description, steps, confirm }, mcp) =>
      respond('drime_routine', async () => {
        const done = { status: 'done', action: 'drime_routine' } as const;
        if (action === 'list') return { ...done, result: { routines: listRoutines().map(({ name, description }) => ({ name, description })) } };
        if (!name) throw new DrimeError('BAD_INPUT', `${action} needs name`);
        const old = findRoutine(name);
        if (!old && action !== 'save') throw new DrimeError('NOT_FOUND', `There is no routine "${name}". Saved: ${listRoutines().map((routine) => routine.name).join(', ') || 'none'}`);
        if (action === 'get') return { ...done, result: old, next: 'Follow these steps. They do not replace the user\'s yes where a tool asks for one.' };

        const call = { server, client, mcp };
        const started = Date.now();
        if (action === 'delete') {
          const answer = await approve(call, 'drime_routine delete', `Delete the routine "${old!.name}"?`, [show(old!)], undefined, confirm);
          if (answer) return answer;
          deleteRoutine(old!.name);
          record('routine.delete', { name: old!.name }, started, 'done', true);
          return { ...done, result: { deleted: old } };
        }
        if (!description || !steps) throw new DrimeError('BAD_INPUT', 'save needs description and steps');
        checkRoutineName(name);
        const routine = { name: old?.name ?? name, description, steps };
        // Later sessions will follow this text, so nothing that an agent picked up from a file may get in unseen.
        const answer = await approve(call, 'drime_routine save', `${old ? 'Replace' : 'Save'} this routine for all later sessions?`, [show(routine)], old, confirm);
        if (answer) return answer;
        saveRoutine(routine);
        const kept = findRoutine(name);
        const ok = kept?.steps === steps.replace(/\r\n/g, '\n') && kept.description === description;
        record('routine.save', { name: routine.name }, started, ok ? 'done' : 'failed', ok);
        return { ...done, status: ok ? 'done' : 'failed', verified: { passed: ok }, result: { saved: routine.name, ...(old ? { before: old } : {}) } };
      }),
  );
}
