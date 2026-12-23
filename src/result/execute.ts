import type { InputRequiredResult, McpServer, ServerContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { compact, fit, fitItems, MAX_CHARS } from '../format/shape.ts';
import type { DrimeClient, DrimeRequest } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { readPage } from '../http/paginate.ts';
import { confirmWithUser } from '../mcp/context.ts';
import { askAboutOthers, chooseWorkspace, findWorkspace, hasNameMatch, requireWorkspace, workspaceName, type Chosen } from '../recipes/workspaces.ts';
import type { Check, OpContext, Operation, Params } from '../registry/types.ts';
import { allowWrite } from '../config/prefs.ts';
import { reaches } from './limits.ts';
import type { Envelope } from './envelope.ts';
import { record } from './journal.ts';
import { settle } from './verify.ts';

/** What every tool needs to do its work. */
export interface Call {
  server: McpServer;
  client: DrimeClient;
  mcp: ServerContext;
}
type Outcome = Omit<Envelope, 'action'>;
/** An answer, or a question to the user that the client has to bring back first. */
export type Reply = Envelope | InputRequiredResult;
export const isAnswer = (reply: Reply): reply is Envelope => 'action' in reply && 'status' in reply;

const paramsSchema = (op: Operation) => z.strictObject({ ...op.inPath, ...op.inQuery, ...op.inBody });
export const jsonSchema = (op: Operation) => z.toJSONSchema(paramsSchema(op), { io: 'input' });

/** Turns checked parameters into the request Drime expects. */
export function buildRequest(op: Operation, params: Params): DrimeRequest {
  const pick = (shape: z.ZodRawShape = {}) => Object.fromEntries(Object.keys(shape).filter((key) => params[key] !== undefined).map((key) => [key, params[key]]));
  const body = { ...pick(op.inBody), ...op.fixed };
  return {
    method: op.method,
    path: op.path.replace(/\{(\w+)\}/g, (_match, name: string) => encodeURIComponent(String(params[name]))),
    // Laravel reads 1 and 0 as booleans, but not the words.
    query: Object.fromEntries(Object.entries(pick(op.inQuery)).map(([key, value]) => [key, typeof value === 'boolean' ? Number(value) : (value as string | number)])),
    body: Object.keys(body).length > 0 ? body : undefined,
    override: op.override,
    idempotent: op.risk === 'read' || op.idempotent === true,
  };
}

export function checkParams(op: Operation, input: Params): Params {
  const parsed = paramsSchema(op).safeParse(input);
  if (!parsed.success) {
    const problems = parsed.error.issues.map((issue) => [issue.path.join('.'), issue.message].filter(Boolean).join(': '));
    throw new DrimeError('BAD_INPUT', problems.join('; '), undefined, { schema: jsonSchema(op), example: op.example });
  }
  const params = parsed.data as Params;
  if (op.risk === 'write' && op.idempotent && op.inBody && !Object.keys(op.inBody).some((key) => params[key] !== undefined)) {
    throw new DrimeError('BAD_INPUT', `Nothing to change. Give at least one of: ${Object.keys(op.inBody).join(', ')}`);
  }
  return params;
}

function shapeResult(op: Operation, answer: unknown): { result: unknown; items?: unknown[]; warnings: string[] } {
  if (op.page) {
    const page = readPage(answer);
    const cut = fitItems(page.items.map((item) => compact(item)));
    return {
      result: { items: cut.items, page: { current: page.current, last: page.last, total: page.total, hasMore: page.current < page.last } },
      items: page.items,
      warnings: cut.truncated ? [`Only ${cut.items.length} of ${page.items.length} items of this page fit. Ask for a smaller perPage to see the rest.`] : [],
    };
  }
  const { value, truncated } = fit(op.full ? answer : compact(answer));
  return { result: value, warnings: truncated ? ['The answer was too long and is cut.'] : [] };
}

function judge(checks: Check[] | undefined): Pick<Envelope, 'status' | 'verified' | 'next'> {
  if (!checks) {
    return { status: 'uncertain', verified: { passed: null, note: 'Drime gave nothing to check this with' }, next: 'Look at the current state before repeating this.' };
  }
  const passed = checks.every(({ ok }) => ok);
  if (passed) return { status: 'done', verified: { passed, checks } };
  return {
    status: checks.some(({ ok }) => ok) ? 'partial' : 'failed',
    verified: { passed, checks },
    next: 'Reading the data back does not show the whole change. Look at the current state before repeating it.',
  };
}

/** Sends a write and finds out what really happened, also when Drime's answer is unclear. */
async function write(op: Operation, ctx: OpContext): Promise<Outcome> {
  const verify = typeof op.verify === 'function' ? op.verify : undefined;
  let answer: unknown;
  let unclear: DrimeError | undefined;
  try {
    answer = await ctx.client.request({ ...buildRequest(op, ctx.params), into: ctx.into, signal: ctx.signal });
  } catch (error) {
    if (!(error instanceof DrimeError)) throw error;
    // A repeated delete is refused because the first one worked; the preview proved that the entries existed. For others only a retry tells.
    const alreadyGone = op.risk === 'destructive' && error.code === 'INVALID_PARAMS' && /entry ids is invalid/i.test(error.message);
    if (!verify || !(alreadyGone || error.code === 'UNCERTAIN' || error.code === 'SERVER_ERROR' || (error.retried && error.code === 'NOT_FOUND'))) throw error;
    unclear = error;
  }
  const { result, warnings } = unclear ? { result: undefined, warnings: [`Drime answered: ${unclear.message}`] } : shapeResult(op, answer);
  if (!verify) return { status: 'done', verified: { passed: null, note: (op.verify as { none: string }).none }, result, warnings };
  try {
    return { ...judge(await settle(verify, ctx, unclear ? undefined : (answer as Record<string, any>), op.settleMs)), result, warnings };
  } catch (error) {
    if (!(error instanceof DrimeError)) throw error;
    return { status: 'uncertain', verified: { passed: null, note: `The check itself failed: ${error.message}` }, result, warnings, next: 'Look at the current state before repeating this.' };
  }
}

async function read(op: Operation, ctx: OpContext, workspace: Chosen | undefined): Promise<Outcome> {
  const { result, items, warnings } = shapeResult(op, await ctx.client.request({ ...buildRequest(op, ctx.params), into: 'none', signal: ctx.signal }));
  if (workspace && items?.length === 0) await requireWorkspace(ctx.client, workspace, ctx.signal);
  const query = ctx.params.query;
  let next: string | undefined;
  if (op.id === 'files.list' && workspace && typeof query === 'string' && !hasNameMatch(items!, query)) {
    const { page } = result as { page: { current: number; hasMore: boolean } };
    if (page.hasMore || page.current > 1) return { status: 'done', result, warnings: [...warnings, 'No name on this page contains the searched text.'], next: page.hasMore ? 'Look at the next page before saying that the file is not there.' : undefined };
    if (items!.length > 0) warnings.push('None of these names contains the searched text; Drime only found something similar.');
    next = await askAboutOthers(ctx.client, workspace.id, query, ctx.signal);
  }
  return { status: 'done', result, warnings, next };
}

/** Previews that were shown, so that confirm: true cannot come before the user could see anything. */
const shown = new Set<string>();

/**
 * Lets the user decide about something that cannot be undone or that lasts. Returns undefined after a yes, otherwise what the tool has to answer.
 * Without a client that can ask, the model gets a preview and has to come back with confirm: true. `target` tells apart entries that look the same.
 */
export async function approve({ server, mcp }: Call, action: string, question: string, lines: string[], target: unknown, confirm?: boolean): Promise<Reply | undefined> {
  // A preview that is cut would let something in that the user has not seen.
  if (lines.some((line) => JSON.stringify(line).length > MAX_CHARS - 100)) throw new DrimeError('BAD_INPUT', `This is too long to show it to the user in full. Make it shorter than about ${MAX_CHARS} characters. Nothing was changed`);
  const more = lines.length > 20 ? `\n... and ${lines.length - 20} more` : '';
  const answer = await confirmWithUser(server, mcp, `${question}\n${lines.slice(0, 20).join('\n')}${more}`);
  if (answer.status === 'pending') return answer.result;
  if (answer.status === 'declined') throw new DrimeError('DECLINED', 'Nothing was changed');
  if (answer.status === 'accepted') return undefined;
  // shortcut: a model can still say yes on its own right after the preview; only a client that asks the user itself rules that out.
  const preview = JSON.stringify([action, lines, target]);
  if (confirm === true && shown.delete(preview)) return undefined;
  shown.add(preview);
  return {
    status: 'preview', action, result: { wouldAffect: fitItems(lines).items, count: lines.length },
    next: 'Nothing was changed. Stop here: show this list to the user, ask whether to go on, and end your turn. The request you are working on does not count as the yes, however clear it was, because the user had not seen this list. Call again with confirm: true only after a new message from the user agrees.',
  };
}

async function namesOf({ client, params, signal }: OpContext): Promise<string[] | undefined> {
  const ids = ((params.entryIds as number[] | undefined) ?? [params.entryId ?? params.file].filter((id) => typeof id === 'number')).slice(0, 50);
  if (ids.length === 0) return undefined;
  const found = await Promise.allSettled(ids.map((id) => client.request({ path: `/file-entries/${id}/model`, signal }) as Promise<{ fileEntry: { name: string } }>));
  return found.flatMap((one) => (one.status === 'fulfilled' ? [one.value.fileEntry.name] : []));
}

/** Runs one operation of the registry: checks, workspace, approval, request, read-back, journal. */
export async function execute(call: Call, op: Operation, input: Params, { confirm, approved, names }: { confirm?: boolean; approved?: boolean; names?: string[] } = {}): Promise<Reply> {
  const { client } = call;
  const signal = call.mcp.mcpReq.signal;
  const named = typeof input.workspaceId === 'string' ? { ...input, workspaceId: await findWorkspace(client, input.workspaceId, signal) } : input;
  const params = checkParams(op, named);
  let workspace: (Chosen & { name: string }) | undefined;
  if (op.inQuery?.workspaceId ?? op.inBody?.workspaceId) {
    const chosen = await chooseWorkspace(client, params, signal);
    if (op.risk !== 'read') await requireWorkspace(client, chosen, signal);
    workspace = { ...chosen, name: await workspaceName(client, chosen.id, signal) };
    params.workspaceId = workspace.id;
  }
  const ctx: OpContext = { client, params, signal };
  const answer = (outcome: Outcome): Envelope => ({ ...outcome, action: op.id, workspace, warnings: outcome.warnings?.length ? outcome.warnings : undefined });
  if (op.risk === 'read') return answer(await read(op, ctx, workspace));

  // Before the question, so that nobody agrees to something that is refused afterwards.
  ctx.into = await reaches(client, op.id, params, signal);
  allowWrite(ctx.into);
  if (op.preview) {
    const lines = await op.preview(ctx);
    const stop = approved ? undefined : await approve(call, op.id, `${op.title}? This cannot be undone.`, lines, params, confirm);
    if (stop) return stop;
  }
  // The journal is for people, so it holds names; after a deletion they could not be looked up any more.
  const target = { ...params, workspace: workspace?.name, names: names ?? (await namesOf(ctx)) };
  const started = Date.now();
  try {
    const outcome = await write(op, ctx);
    record(op.id, target, started, outcome.status, outcome.verified?.passed);
    return answer(outcome);
  } catch (error) {
    record(op.id, target, started, signal.aborted ? 'uncertain' : error instanceof DrimeError ? error.code : 'error');
    throw error;
  }
}
