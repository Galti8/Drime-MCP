import { spawn } from 'node:child_process';
import { existsSync, mkdtempSync } from 'node:fs';
import { rm } from 'node:fs/promises';
import { homedir, tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import type { Readable, Writable } from 'node:stream';
import { DrimeError } from '../http/errors.ts';

const WIDTH = 1000;
/** Taller pictures would be made smaller by the model, and small text could not be read. */
const PART_HEIGHT = 1400;
const LIMIT_MS = 30_000;

/** An installed Chrome, Edge or Chromium; nothing is downloaded. DRIME_MCP_BROWSER names another one. */
export function findBrowser(): string | undefined {
  const own = process.env.DRIME_MCP_BROWSER;
  if (own) return existsSync(own) ? own : undefined;
  const under = (bases: Array<string | undefined>, names: string[]) => bases.flatMap((base) => (base ? names.map((name) => path.join(base, name)) : []));
  const places = process.platform === 'win32'
    ? under([process.env.ProgramFiles, process.env['ProgramFiles(x86)'], process.env.LOCALAPPDATA], ['Google/Chrome/Application/chrome.exe', 'Microsoft/Edge/Application/msedge.exe', 'Chromium/Application/chrome.exe'])
    : process.platform === 'darwin'
      ? under(['/Applications', path.join(homedir(), 'Applications')], ['Google Chrome', 'Microsoft Edge', 'Chromium'].map((name) => `${name}.app/Contents/MacOS/${name}`))
      : under((process.env.PATH ?? '').split(':'), ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser', 'microsoft-edge']);
  return places.find((file) => existsSync(file));
}

export interface Picture {
  /** JPEG, base64. */
  parts: string[];
  /** How many parts the whole page has. */
  total: number;
}

/** Photographs a document in a hidden browser of its own: empty profile, no scripts, no network. */
export async function photograph(html: string, { from = 0, count = 3, signal }: { from?: number; count?: number; signal?: AbortSignal } = {}): Promise<Picture> {
  const browser = findBrowser();
  if (!browser) throw new DrimeError('NO_BROWSER', 'No Chrome, Edge or Chromium was found on this computer, so the page cannot be shown as a picture');
  signal?.throwIfAborted();
  const profile = mkdtempSync(path.join(tmpdir(), 'drime-mcp-look-'));
  const { DRIME_API_TOKEN: _secret, ...env } = process.env;
  // With another home than the system knows, Chrome on Windows waits for ever.
  if (process.platform === 'win32') env.USERPROFILE = userInfo().homedir;
  const child = spawn(browser, [
    '--headless=new', '--remote-debugging-pipe', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-extensions', '--disable-background-networking',
    // Without the second one, addresses of this computer would still be reached.
    '--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>', '--disable-sync', '--disable-component-update', '--disable-gpu', '--hide-scrollbars', '--mute-audio', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'ignore', 'pipe', 'pipe'], env, windowsHide: true });
  const [, , , input, output] = child.stdio as unknown as [null, null, null, Writable, Readable];
  const waiting = new Map<number, { resolve: (value: any) => void; reject: (error: Error) => void }>();
  let ended: Error | undefined;
  const end = (error: Error) => {
    ended ??= error;
    for (const { reject } of waiting.values()) reject(ended);
    waiting.clear();
  };
  const closed = new Promise<void>((resolve) => child.once('close', () => resolve()));
  child.once('error', (error) => end(new DrimeError('NO_BROWSER', `The browser could not be started: ${error.message}`)));
  child.once('exit', () => end(new DrimeError('NO_BROWSER', 'The browser closed before the picture was ready')));
  input.on('error', () => undefined); // The exit above says it already.
  output.on('error', () => undefined);
  const stop = () => end(signal?.reason instanceof Error ? signal.reason : new Error('aborted'));
  signal?.addEventListener('abort', stop, { once: true });
  const timer = setTimeout(() => end(new DrimeError('NO_BROWSER', `The browser did not make the picture within ${LIMIT_MS / 1000} seconds`)), LIMIT_MS);

  let rest = '';
  output.setEncoding('utf8');
  output.on('data', (chunk: string) => {
    const messages = (rest + chunk).split('\0');
    rest = messages.pop()!;
    for (const message of messages) {
      const { id, result, error } = JSON.parse(message);
      const waiter = waiting.get(id);
      waiting.delete(id);
      if (error) waiter?.reject(new DrimeError('NO_BROWSER', `The browser refused: ${error.message}`));
      else waiter?.resolve(result);
    }
  });
  let last = 0;
  const send = (method: string, params: object = {}, sessionId?: string) =>
    new Promise<any>((resolve, reject) => {
      if (ended) return reject(ended);
      waiting.set(++last, { resolve, reject });
      input.write(`${JSON.stringify({ id: last, method, params, ...(sessionId ? { sessionId } : {}) })}\0`);
    });

  try {
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
    await send('Emulation.setScriptExecutionDisabled', { value: true }, sessionId);
    await send('Network.enable', {}, sessionId);
    await send('Network.setBlockedURLs', { urls: ['*'] }, sessionId);
    await send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: PART_HEIGHT, deviceScaleFactor: 1, mobile: false }, sessionId);
    const { frameTree } = await send('Page.getFrameTree', {}, sessionId);
    await send('Page.setDocumentContent', { frameId: frameTree.frame.id, html }, sessionId);
    const { cssContentSize } = await send('Page.getLayoutMetrics', {}, sessionId);
    const height = Math.max(1, Math.ceil(cssContentSize.height));
    const total = Math.ceil(height / PART_HEIGHT);
    const parts: string[] = [];
    for (let part = from; part < Math.min(total, from + count); part++) {
      const y = part * PART_HEIGHT;
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 80, captureBeyondViewport: true, clip: { x: 0, y, width: WIDTH, height: Math.min(PART_HEIGHT, height - y), scale: 1 } }, sessionId);
      parts.push(data);
    }
    return { parts, total };
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener('abort', stop);
    // Asked first, so that its helper processes close too.
    input.write(`${JSON.stringify({ id: ++last, method: 'Browser.close' })}\0`); // Not with send, which refuses after a time-out.
    await Promise.race([closed, new Promise((resolve) => setTimeout(resolve, 3000).unref())]);
    if (child.exitCode === null) child.kill();
    // The profile is a throw-away folder of its own; a file still held by the browser is no reason to fail.
    await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }).catch(() => undefined);
  }
}
