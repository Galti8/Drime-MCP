import { accessSync, constants, mkdirSync, realpathSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { dirs } from './config/dirs.ts';
import { prefsFile, PREF_KEYS, readPrefs, setPref, unsetPref } from './config/prefs.ts';
import { defaultStore, deleteToken, keyringProblem, loadSecret, SOURCE_WARNINGS } from './config/secrets.ts';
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
  drime-mcp config <client>              claude-code, claude-desktop or opencode
  drime-mcp doctor                       check this computer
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

function doctor(): number {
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
    for (const client of ['claude-code', 'claude-desktop', 'opencode']) console.log(`\n--- ${client} ---\n${clientConfig(client, entry)}`);
    console.log('');
    return status();
  }
  if (args.length > 0) throw new UsageError();
  if (command === 'status') return status();
  if (command === 'doctor') return doctor();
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
