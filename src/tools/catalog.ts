import type { CallToolResult, InputRequiredResult, McpServer, ServerContext } from '@modelcontextprotocol/server';
import { z } from 'zod';
import { compact, fit, fitItems } from '../format/shape.ts';
import type { DrimeClient, DrimeRequest } from '../http/client.ts';
import { DrimeError } from '../http/errors.ts';
import { readPage } from '../http/paginate.ts';
import { confirmWithUser } from '../mcp/context.ts';
import { askAboutOthers, chooseWorkspace, hasNameMatch, requireWorkspace, type Chosen } from '../recipes/workspaces.ts';
import { OPERATIONS } from '../registry/ops.ts';
import { findOperations, getOperation } from '../registry/search.ts';
import type { Check, OpContext, Operation, Params } from '../registry/types.ts';
import { failure, toResult, type Envelope } from '../result/envelope.ts';
import { settle } from '../result/verify.ts';

const paramsSchema = (op: Operation) => z.strictObject({ ...op.inPath, ...op.inQuery, ...op.inBody });
const jsonSchema = (op: Operation) => z.toJSONSchema(paramsSchema(op), { io: 'input' });

function known(id: string): Operation {
  const op = getOperation(id);
  if (op) return op;
  const near = findOperations(id.replace(/([A-Z])/g, ' $1'), 3).map((other) => other.id);
  throw new DrimeError('BAD_INPUT', `There is no operation "${id}". ${near.length > 0 ? `Similar: ${near.join(', ')}. ` : ''}Use drime_find.`);
}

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
    return { status: 'uncertain', verified: { passed: null, note: 'Drime gave no id to check' }, next: 'Look at the current state before repeating this.' };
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
async function write(op: Operation, ctx: OpContext): Promise<Omit<Envelope, 'action'>> {
  const verify = typeof op.verify === 'function' ? op.verify : undefined;
  let answer: unknown;
  let unclear: DrimeError | undefined;
  try {
    answer = await ctx.client.request({ ...buildRequest(op, ctx.params), signal: ctx.signal });
  } catch (error) {
    if (!(error instanceof DrimeError)) throw error;
    // A repeated delete is refused because the first one worked; the preview proved that the entries existed.
    const alreadyGone = op.risk === 'destructive' && error.code === 'INVALID_PARAMS' && /entry ids is invalid/i.test(error.message);
    if (!verify || !(alreadyGone || error.code === 'UNCERTAIN' || error.code === 'SERVER_ERROR')) throw error;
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

async function read(op: Operation, ctx: OpContext, workspace: Chosen | undefined): Promise<Omit<Envelope, 'action'>> {
  const { result, items, warnings } = shapeResult(op, await ctx.client.request({ ...buildRequest(op, ctx.params), signal: ctx.signal }));
  if (workspace && items?.length === 0) await requireWorkspace(ctx.client, workspace, ctx.signal);
  const query = ctx.params.query;
  let next: string | undefined;
  if (op.id === 'files.list' && workspace && typeof query === 'string' && !hasNameMatch(items!, query)) {
    if (items!.length > 0) warnings.push('None of these names contains the searched text; Drime only found something similar.');
    next = await askAboutOthers(ctx.client, workspace.id, query, ctx.signal);
  }
  return { status: 'done', result, warnings, next };
}

async function run(
  server: McpServer,
  client: DrimeClient,
  { id, params: input = {}, confirm }: { id: string; params?: Params; confirm?: boolean },
  mcp: ServerContext,
): Promise<CallToolResult | InputRequiredResult> {
  const op = known(id);
  const params = checkParams(op, input);
  const signal = mcp.mcpReq.signal;
  let workspace: Chosen | undefined;
  if (op.inQuery?.workspaceId ?? op.inBody?.workspaceId) {
    workspace = await chooseWorkspace(client, params, signal);
    if (op.risk !== 'read') await requireWorkspace(client, workspace, signal);
    params.workspaceId = workspace.id;
  }
  const ctx: OpContext = { client, params, signal };

  if (op.risk === 'destructive') {
    const lines = await op.preview!(ctx);
    const answer = await confirmWithUser(server, mcp, `${op.title}? This cannot be undone.\n${lines.slice(0, 20).join('\n')}${lines.length > 20 ? `\n... and ${lines.length - 20} more` : ''}`);
    if (answer.status === 'pending') return answer.result;
    if (answer.status === 'declined') throw new DrimeError('DECLINED', 'Nothing was changed');
    if (answer.status === 'unsupported' && confirm !== true) {
      return toResult({
        status: 'preview', action: op.id, result: { wouldAffect: fitItems(lines).items, count: lines.length },
        next: 'Nothing was changed. Show this to the user; call again with confirm: true only after they clearly agree.',
      });
    }
  }
  const outcome = op.risk === 'read' ? await read(op, ctx, workspace) : await write(op, ctx);
  return toResult({ ...outcome, action: op.id, workspace, warnings: outcome.warnings?.length ? outcome.warnings : undefined });
}

export function registerCatalog(server: McpServer, client: DrimeClient): void {
  const areas = [...new Set(OPERATIONS.map((op) => op.id.split('.')[0]))].join(', ');

  server.registerTool(
    'drime_find',
    {
      title: 'Find a Drime operation',
      description: `Finds what Drime can do, by words in English or Polish ("share link", "przenieś plik"). Areas: ${areas}. Then use drime_describe and drime_run.`,
      inputSchema: z.object({ query: z.string().min(1), limit: z.number().int().min(1).max(60).optional() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ query, limit }) => {
      const found = findOperations(query, limit);
      const list = (found.length > 0 ? found : OPERATIONS).map(({ id, title, risk }) => ({ id, title, risk }));
      const text = JSON.stringify(found.length > 0 ? { operations: list } : { note: 'Nothing fits these words. All operations:', operations: list });
      return { content: [{ type: 'text', text }] };
    },
  );

  server.registerTool(
    'drime_describe',
    {
      title: 'Describe a Drime operation',
      description: 'Parameters (JSON Schema), an example, the needed token permission, the risk and known traps of one operation from drime_find.',
      inputSchema: z.object({ id: z.string() }),
      annotations: { readOnlyHint: true, openWorldHint: false },
    },
    async ({ id }) => {
      try {
        const op = known(id);
        const { title, description, risk, scope, traps, example } = op;
        const verified = op.risk === 'read' ? undefined : typeof op.verify === 'function' ? 'the change is read back' : (op.verify as { none: string }).none;
        return { content: [{ type: 'text', text: JSON.stringify({ id, title, description, risk, permission: scope, params: jsonSchema(op), example, traps, verified }) }] };
      } catch (error) {
        return failure('drime_describe', error);
      }
    },
  );

  server.registerTool(
    'drime_run',
    {
      title: 'Run a Drime operation',
      description:
        'Runs one operation from drime_find with the parameters from drime_describe. Look at "ok", "status" and "verified" in the answer, and follow "next". ' +
        'Without workspaceId the default workspace is used. When a file is not there, ask the user whether to look in the other workspaces; do not search them unasked. ' +
        'Operations that cannot be undone show a preview first; set confirm: true only after the user clearly agreed.',
      inputSchema: z.object({ id: z.string(), params: z.record(z.string(), z.unknown()).optional(), confirm: z.boolean().optional() }),
      annotations: { readOnlyHint: false, destructiveHint: true, openWorldHint: true },
    },
    async (args, ctx) => {
      try {
        return await run(server, client, args, ctx);
      } catch (error) {
        return failure(args.id, error);
      }
    },
  );
}
