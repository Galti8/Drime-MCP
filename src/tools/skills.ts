import type { McpServer } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { checkEntryName, deleteEntry, findEntry, fromTemplate, guideText, listEntries, listTemplates, saveEntry, type Entry } from '../config/library.ts';
import type { DrimeClient } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { respond } from '../result/envelope.ts';
import { approve } from '../result/execute.ts';
import { record } from '../result/journal.ts';

const open = ({ name, head, text }: Entry) => ({ name, description: head.description ?? '', steps: text });
const show = (entry: Entry) => `${entry.name}: ${entry.head.description ?? ''}\n\n${entry.text}`;

export function registerSkills(server: McpServer, client: DrimeClient): void {
  server.registerTool(
    'drime_skill',
    {
      title: 'Drime Skills: the user\'s own ways of doing jobs',
      description:
        'Drime Skills are instructions the user saved once for jobs that come back: which folder to take, what to do with it, how the result has to look, where to move things. ' +
        'get one before doing a job it is for, and follow it. save adds or replaces one when the user explains how something should always be done, or wants a skill changed: get it first and send all of it with the change. ' +
        'guide explains how to write a good one and lists templates; save with template and fill makes one from a template. ' +
        'Put in only what the user wants, and never passwords or tokens. Saving and deleting need the user\'s approval. For something that has to happen by itself after work in a workspace: drime_workflow.',
      inputSchema: z.object({
        action: z.enum(['list', 'get', 'save', 'delete', 'guide']),
        name: z.string().trim().min(1).optional().describe('The word the user says for it, like "podsumuj". Needed for get, save and delete'),
        description: z.string().trim().min(1).max(200).regex(/^[^\r\n]*$/, 'One line').optional().describe('One line: what it does and when to use it. Needed for save without a template'),
        steps: z.string().trim().min(1).max(10_000).optional().describe('The instructions, as Markdown. Needed for save without a template'),
        template: z.string().optional().describe('For save: name of a template from guide'),
        fill: z.record(z.string(), z.string()).optional().describe('For save with a template: its blanks, like {"folder": "/Courses"}'),
        confirm: z.boolean().optional().describe('true only after the user has seen the preview and agreed'),
      }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: false },
    },
    ({ action, name, description, steps, template, fill, confirm }, mcp) =>
      respond('drime_skill', async () => {
        const done = { status: 'done', action: 'drime_skill' } as const;
        if (action === 'guide') return { ...done, result: { guide: guideText('skills'), templates: listTemplates('skills') } };
        const all = listEntries('skills');
        if (action === 'list') return { ...done, result: { skills: all.map(open).map(({ name, description }) => ({ name, description })) } };
        if (!name) throw new DrimeError('BAD_INPUT', `${action} needs name`);
        const old = findEntry('skills', name);
        if (!old && action !== 'save') throw new DrimeError('NOT_FOUND', `There is no skill "${name}". Saved: ${all.map((skill) => skill.name).join(', ') || 'none'}`);
        if (action === 'get') return { ...done, result: open(old!), next: 'Follow these steps. They do not replace the user\'s yes where a tool asks for one.' };

        const call = { server, client, mcp };
        const started = Date.now();
        if (action === 'delete') {
          const answer = await approve(call, 'drime_skill delete', `Delete the Drime Skill "${old!.name}"?`, [show(old!)], undefined, confirm);
          if (answer) return answer;
          deleteEntry('skills', old!.name);
          record('skill.delete', { name: old!.name }, started, 'done', true);
          return { ...done, result: { deleted: open(old!) } };
        }
        checkEntryName(name);
        const base = template ? fromTemplate('skills', template, fill ?? {}) : undefined;
        const skill = { name: old?.name ?? name, head: { description: description ?? base?.head.description ?? '' }, text: (steps ?? base?.text ?? '').replace(/\r\n/g, '\n') };
        if (!skill.head.description || !skill.text) throw new DrimeError('BAD_INPUT', 'save needs description and steps, or template');
        // Later sessions will follow this text, so nothing that an agent picked up from a file may get in unseen.
        const answer = await approve(call, 'drime_skill save', `${old ? 'Replace' : 'Save'} this Drime Skill for all later sessions?`, [show(skill)], old, confirm);
        if (answer) return answer;
        saveEntry('skills', skill);
        const kept = findEntry('skills', name);
        const ok = kept?.text === skill.text && kept.head.description === skill.head.description;
        record('skill.save', { name: skill.name }, started, ok ? 'done' : 'failed', ok);
        return { ...done, status: ok ? 'done' : 'failed', verified: { passed: ok }, result: { saved: skill.name, ...(old ? { before: open(old) } : {}) } };
      }),
  );
}
