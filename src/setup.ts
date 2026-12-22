import { createInterface } from 'node:readline/promises';
import { Writable } from 'node:stream';
import { text } from 'node:stream/consumers';
import { checkPref, readPrefs, setPref } from './config/prefs.ts';
import { defaultStore, keyringProblem, saveToken, type Store } from './config/secrets.ts';
import { createClient } from './http/client.ts';
import { DrimeError } from './http/errors.ts';

/** The token alone, or undefined; callers must not print the rejected text. */
export function parseToken(input: string): string | undefined {
  const token = input.replace(/^\uFEFF/, '').trim();
  return /^[\x21-\x7e]{20,}$/.test(token) ? token : undefined;
}

/** "anna@example.com" → "a***@example.com" */
export const maskEmail = (value: string): string => value.replace(/([^\s@<])[^\s@]*@/g, '$1***@');

/** Account name for display; also proves that Drime accepts the token. */
export async function accountName(token: string): Promise<string> {
  const { user } = (await createClient({ token: () => token }).request({ path: '/users/me' })) as {
    user: { display_name?: string | null; email?: string };
  };
  return maskEmail([user.display_name, user.email && `<${user.email}>`].filter(Boolean).join(' '));
}

async function ask(question: string, hidden = false): Promise<string> {
  if (hidden) process.stdout.write(question);
  // readline does the echo, so a hidden answer needs an output that shows nothing.
  const output = hidden ? new Writable({ write: (_chunk, _encoding, done) => done() }) : process.stdout;
  const rl = createInterface({ input: process.stdin, output, terminal: true, historySize: 0 });
  rl.on('SIGINT', () => {
    process.stdout.write('\nCancelled.\n');
    process.exit(130);
  });
  try {
    return await rl.question(hidden ? '' : question);
  } finally {
    rl.close();
    if (hidden) process.stdout.write('\n');
  }
}

async function askToken(): Promise<{ token: string; account: string }> {
  for (let attempt = 1; ; attempt++) {
    const token = parseToken(await ask('Paste your Drime API token (it stays invisible) and press Enter: ', true));
    let problem = 'That does not look like a token (one line, no spaces).';
    if (token) {
      try {
        return { token, account: await accountName(token) };
      } catch (error) {
        if (!(error instanceof DrimeError) || error.code !== 'AUTH_INVALID') throw error;
        problem = 'Drime did not accept this token.';
      }
    }
    if (attempt === 3) throw new Error(`${problem} Stopped after 3 tries.`);
    console.log(`${problem} Try again.`);
  }
}

async function askPref(key: string, question: string, convert: (answer: string) => unknown = (answer) => answer): Promise<void> {
  const current = readPrefs()[key as 'downloadDir'];
  for (;;) {
    const answer = (await ask(`${question}${current === undefined ? '' : ` [now: ${current}]`} (Enter = skip): `)).trim();
    if (!answer) return;
    try {
      checkPref(key, convert(answer));
      setPref(key, convert(answer));
      return;
    } catch (error) {
      console.log((error as Error).message);
    }
  }
}

async function askPrefs(token: string): Promise<void> {
  console.log('\nOptional defaults. You can change them later with `drime-mcp prefs`.');
  await askPref('downloadDir', 'Folder on this computer for downloads (default: the system Downloads folder)');
  await askPref('uploadFolder', 'Drime folder for uploads, for example /Inbox');
  const { workspaces = [] } = (await createClient({ token: () => token }).request({ path: '/me/workspaces' })) as {
    workspaces?: Array<{ id: number; name: string }>;
  };
  if (workspaces.length > 0) {
    console.log(`Workspaces: ${[{ id: 0, name: 'personal' }, ...workspaces].map(({ id, name }) => `${id} = ${name}`).join(', ')}`);
    await askPref('workspaceId', 'Default workspace number', Number);
  }
  await askPref('onConflict', 'When a name is already taken: fail, skip or rename');
}

/** Checks the token with Drime, then stores it. Never prints it. */
export async function setup({ stdin, store = defaultStore() }: { stdin: boolean; store?: Store }): Promise<void> {
  if (!stdin && !process.stdin.isTTY) {
    throw new Error('Run this in a terminal window (on Windows: PowerShell or cmd), or pass the token with --stdin.');
  }
  const problem = store === 'keyring' ? keyringProblem() : undefined;
  if (problem) {
    const advice =
      process.platform === 'linux'
        ? 'Install and unlock a keyring (gnome-keyring or KWallet), or accept a plain file that any program of yours can read: `drime-mcp setup --store file`.'
        : 'Unlock it and try again.';
    throw new Error(`The system credential store does not work: ${problem}. ${advice}`);
  }

  let token: string | undefined;
  let account: string;
  if (stdin) {
    token = parseToken(await text(process.stdin));
    if (!token) throw new Error('Input is not a single token (expected one line without spaces).');
    account = await accountName(token);
  } else {
    ({ token, account } = await askToken());
  }
  saveToken(token, store);
  console.log(`Token accepted for ${account} and saved in ${store === 'file' ? 'a plain file (any program of yours can read it)' : 'the system credential store'}.`);
  if (!stdin) await askPrefs(token);
}
