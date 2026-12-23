import { accessSync, constants, mkdirSync, realpathSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { z } from 'zod';
import { dirs } from './config/dirs.ts';
import { prefsFile, PREF_KEYS, readPrefs, setPref, unsetPref } from './config/prefs.ts';
import { defaultStore, deleteToken, keyringProblem, loadSecret, SOURCE_WARNINGS } from './config/secrets.ts';
import { createClient, type DrimeClient } from './http/client.ts';
import { DrimeError } from './http/errors.ts';
import { readPage } from './http/paginate.ts';
import { clearJournal, readJournal } from './result/journal.ts';
import { accountName, setup } from './setup.ts';
import { VERSION } from './version.ts';

const USAGE = `drime-mcp ${VERSION}

  drime-mcp                              start the MCP server (used by MCP clients)
  drime-mcp setup [--store file]         enter the token (invisible) and defaults
  drime-mcp setup --stdin < file         the same without questions
  drime-mcp status                       token, account, preferences, folders
  drime-mcp prefs get
  drime-mcp prefs set <key> <value>      keys: ${PREF_KEYS.join(', ')}
  drime-mcp prefs unset <key>
  drime-mcp history [--clear]            changes made in Drime in the last 30 days
  drime-mcp config <client>              claude-code, claude-desktop, chatgpt or opencode
  drime-mcp doctor                       check this computer and the connection to Drime, changes nothing in Drime
  drime-mcp logout                       remove the token from this computer

The token is never accepted as an argument.`;

class UsageError extends Error {}

/** Text from the command line: as it is when that is valid, otherwise read as JSON (numbers, true, objects). */
function setFromText(key: string, value: string) {
  try {
    return setPref(key, value);
  } catch (error) {
    let json: unknown;
    try {
      json = JSON.parse(value);
    } catch {
      throw error;
    }
    return setPref(key, json);
  }
}

/** Ready-made client configuration; it holds no secrets, because the server reads the token itself. */
export function clientConfig(client: string, entry: string): string {
  // npx runs from a cache folder that can disappear.
  const command = /[\\/]_npx[\\/]/.test(entry) ? ['npx', '-y', 'drime-mcp'] : ['node', entry];
  const json = (value: unknown) => JSON.stringify(value, null, 2);
  switch (client) {
    case 'claude-code':
      return `claude mcp add --transport stdio --scope user drime -- ${command.map((part) => (/^[\w-]+$/.test(part) ? part : `"${part}"`)).join(' ')}`;
    case 'claude-desktop':
      return json({ mcpServers: { drime: { command: command[0], args: command.slice(1) } } });
    case 'chatgpt':
      // Without these, ChatGPT ends every call after 60 seconds, which is too short for big files. JSON strings are valid TOML.
      return `[mcp_servers.drime]\ncommand = ${JSON.stringify(command[0])}\nargs = [${command.slice(1).map((part) => JSON.stringify(part)).join(', ')}]\ntool_timeout_sec = 3600\ndefault_tools_approval_mode = "writes"`;
    case 'opencode':
      return json({ mcp: { servers: { drime: { type: 'local', command } } } });
    default:
      throw new UsageError();
  }
}

async function status(): Promise<number> {
  const secret = loadSecret();
  let account = '-';
  let ok = false;
  if (secret) {
    try {
      account = await accountName(secret.token);
      ok = true;
    } catch (error) {
      account = `not available: ${(error as Error).message}`;
    }
  }
  console.log(`drime-mcp    ${VERSION}, Node ${process.version}`);
  console.log(`token        ${secret ? secret.source : 'missing, run `drime-mcp setup`'}`);
  if (secret && SOURCE_WARNINGS[secret.source]) console.log(`warning      ${SOURCE_WARNINGS[secret.source]}`);
  console.log(`account      ${account}`);
  console.log(`folders      ${Object.values(dirs()).join(', ')}`);
  console.log(`preferences  ${JSON.stringify(readPrefs(), null, 2)}`);
  return ok ? 0 : 1;
}

const CERT_HINT = 'a virus scanner or company network may re-sign connections; Node 22.19+ uses the system certificates by itself, older Node needs NODE_EXTRA_CA_CERTS';
const CERTIFICATE = /UNABLE_TO_VERIFY_LEAF_SIGNATURE|SELF_SIGNED|DEPTH_ZERO|CERT_|TLS/i;

function connectionProblem(error: unknown): string {
  if (error instanceof DrimeError) {
    if (error.code === 'AUTH_INVALID') return 'Drime refused the token';
    return CERTIFICATE.test(error.message) ? `${error.message}: ${CERT_HINT}` : error.message;
  }
  if (error instanceof Error && (error.name === 'TimeoutError' || error.name === 'AbortError')) return 'timed out after 20 seconds';
  return (error as Error).message;
}

const workspace = z.object({ id: z.number(), name: z.string() }).loose();
const entry = z.object({ id: z.number(), name: z.string(), type: z.string() }).loose();
const note = z.object({ id: z.string(), title: z.string() }).loose();
const database = z.object({ id: z.string(), title: z.string() }).loose();
const workspaces = z.object({ workspaces: z.array(workspace) }).loose();
const notes = z.object({ notes: z.array(note) }).loose();
const databases = z.object({ databases: z.array(database) }).loose();

/** Names the route whose answer no longer fits what this server reads from it. */
async function lookAsExpected(client: DrimeClient, signal: AbortSignal): Promise<string | undefined> {
  type Look = { path: string; query?: Record<string, string | number | boolean | undefined>; parse: (value: unknown) => void };
  const routes: Look[] = [
    { path: '/me/workspaces', parse: (value) => workspaces.parse(value) },
    { path: '/drive/file-entries', query: { workspaceId: 0, perPage: 200, page: 1 }, parse: (value) => z.array(entry).parse(readPage(value).items) },
    { path: '/v1/notes', query: { workspaceId: 0 }, parse: (value) => notes.parse(value) },
    { path: '/v1/note-databases', query: { workspaceId: 0 }, parse: (value) => databases.parse(value) },
  ];
  for (const { path, query, parse } of routes) {
    try {
      parse(await client.request({ path, query, signal }));
    } catch {
      // The parse error may hold the value, so only the route is shown.
      return signal.aborted ? 'timed out after 20 seconds' : path;
    }
  }
  return undefined;
}

async function doctor(): Promise<number> {
  const checks: Array<[string, () => string | undefined]> = [
    ['Node 22 or newer', () => (Number(process.versions.node.split('.')[0]) >= 22 ? undefined : `this is ${process.version}`)],
    ['credential store', () => (defaultStore() === 'file' ? 'switched off by DRIME_MCP_SECRET_BACKEND' : keyringProblem())],
    ['preferences', () => void readPrefs()],
    ...[...new Set(Object.values(dirs()))].map((dir): [string, () => undefined] => [
      `can write to ${dir}`,
      () => {
        mkdirSync(dir, { recursive: true, mode: 0o700 });
        accessSync(dir, constants.W_OK);
      },
    ]),
  ];
  let failed = 0;
  for (const [name, check] of checks) {
    let problem: string | undefined;
    try {
      problem = check();
    } catch (error) {
      problem = (error as Error).message;
    }
    if (problem) failed++;
    console.log(`${problem ? 'FAIL' : 'ok  '}  ${name}${problem ? `: ${problem}` : ''}`);
  }

  const report = (name: string, problem?: string) => {
    if (problem === undefined) console.log(`ok    ${name}`);
    else if (problem === 'skip') console.log(`skip  ${name}`);
    else {
      failed++;
      console.log(`FAIL  ${name}: ${problem}`);
    }
  };

  const secret = loadSecret();
  if (!secret) {
    report('token', 'no token; run `drime-mcp setup`');
    report('connection to Drime', 'skip');
    report('answers of Drime look as expected', 'skip');
    return failed > 0 ? 1 : 0;
  }
  report('token');

  const client = createClient({ token: () => secret.token });
  const signal = AbortSignal.timeout(20_000);
  const connection = await (async () => {
    try {
      await client.request({ path: '/me/workspaces', signal });
      return undefined;
    } catch (error) {
      return connectionProblem(error);
    }
  })();
  report('connection to Drime', connection);
  report('answers of Drime look as expected', connection === undefined ? await lookAsExpected(client, signal) : 'skip');
  return failed > 0 ? 1 : 0;
}

function prefs([action, key, value, ...rest]: string[]): number {
  if (rest.length > 0) throw new UsageError();
  if (action === 'get' && key === undefined) console.log(JSON.stringify(readPrefs(), null, 2));
  else if (action === 'set' && key !== undefined && value !== undefined) console.log(JSON.stringify(setFromText(key, value), null, 2));
  else if (action === 'unset' && key !== undefined && value === undefined) console.log(JSON.stringify(unsetPref(key), null, 2));
  else throw new UsageError();
  return 0;
}

async function dispatch(command: string, args: string[]): Promise<number> {
  if (command === 'prefs') return prefs(args);
  if (command === 'history' && (args.length === 0 || (args.length === 1 && args[0] === '--clear'))) {
    if (args.length > 0) clearJournal();
    else for (const entry of readJournal(100)) console.log(JSON.stringify(entry));
    return 0;
  }
  if (command === 'config' && args.length === 1) {
    console.log(clientConfig(args[0]!, realpathSync(process.argv[1]!)));
    return 0;
  }
  if (command === 'setup') {
    let options: { stdin?: boolean; store?: string };
    try {
      options = parseArgs({ args, options: { stdin: { type: 'boolean' }, store: { type: 'string' } } }).values;
    } catch {
      throw new UsageError(); // The original message would repeat the argument, which may be a token.
    }
    if (options.store !== undefined && options.store !== 'file') throw new UsageError();
    await setup({ stdin: options.stdin ?? false, store: options.store });
    if (options.stdin) return 0;
    const entry = realpathSync(process.argv[1]!);
    for (const client of ['claude-code', 'claude-desktop', 'chatgpt', 'opencode']) console.log(`\n--- ${client} ---\n${clientConfig(client, entry)}`);
    console.log('');
    return status();
  }
  if (args.length > 0) throw new UsageError();
  if (command === 'status') return status();
  if (command === 'doctor') return await doctor();
  if (command === 'logout') {
    console.log(deleteToken() ? 'Token removed from this computer. To cancel it for good, delete it in the Drime settings too.' : 'There was no saved token.');
    if (process.env.DRIME_API_TOKEN) console.log(SOURCE_WARNINGS.env);
    return 0;
  }
  if (['help', '--help', '-h'].includes(command)) {
    console.log(USAGE);
    return 0;
  }
  throw new UsageError();
}

/** Runs one command and returns the exit code: 0 ok, 1 failed, 2 wrong usage. */
export async function run([command = 'help', ...args]: string[]): Promise<number> {
  try {
    return await dispatch(command, args);
  } catch (error) {
    // Arguments are not repeated here: someone may have typed the token there.
    console.error(error instanceof UsageError ? `Wrong command or arguments.\n\n${USAGE}` : `Failed: ${(error as Error).message}`);
    return error instanceof UsageError ? 2 : 1;
  }
}
