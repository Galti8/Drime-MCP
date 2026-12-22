import { text } from 'node:stream/consumers';
import { saveToken } from './config/secrets.ts';
import { createClient } from './http/client.ts';

/** The token alone, or undefined; callers must not print the rejected text. */
export function parseToken(input: string): string | undefined {
  const token = input.replace(/^\uFEFF/, '').trim();
  return /^[\x21-\x7e]{20,}$/.test(token) ? token : undefined;
}

/** `drime-mcp setup --stdin`: checks the token with Drime, then stores it. Never prints it. */
export async function setup(): Promise<void> {
  const token = parseToken(await text(process.stdin));
  if (!token) throw new Error('Input is not a single token (expected one line without spaces)');
  await createClient({ token: () => token }).request({ path: '/users/me' });
  saveToken(token);
  console.error('Token accepted by Drime and saved in the system credential store.');
}
