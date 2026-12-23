import { setTimeout as delay } from 'node:timers/promises';
import { redact } from '../format/shape.ts';
import { allowWrite } from '../config/prefs.ts';
import { VERSION } from '../version.ts';
import { DrimeError, errorFromResponse } from './errors.ts';

export interface DrimeRequest {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Path below /api/v1, starting with "/". */
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  /** Plain objects go out as JSON, FormData as multipart. */
  body?: Record<string, unknown> | FormData;
  /** How PUT/DELETE are disguised as POST; Cloudflare breaks literal PUT (ADR-0003 pt 2). `none` sends them as they are. */
  override?: 'header' | 'query' | 'none';
  /** Safe to repeat after an unclear failure? Defaults to true only for GET. */
  idempotent?: boolean;
  /** Workspaces that a change touches, for the limit the user can set; 'none' for a POST that changes nothing. Without it a limit refuses the request. */
  into?: number[] | 'none';
  signal?: AbortSignal;
  /** Time for one attempt; for `download` only until the headers arrive. */
  timeoutMs?: number;
}

type Sleep = (ms: number, signal?: AbortSignal) => Promise<unknown>;

export interface ClientOptions {
  /** Called for every request, so a replaced token works without a restart. */
  token: () => string | undefined;
  baseUrl?: string;
  /** Tests only. */
  sleep?: Sleep;
}

const BASE_URL = 'https://app.drime.cloud/api/v1';

/** DRIME_BASE_URL is for tests: only this computer is accepted, so it cannot send the token elsewhere. */
function defaultBaseUrl(): string {
  const url = process.env.DRIME_BASE_URL;
  if (!url) return BASE_URL;
  if (new URL(url).hostname !== '127.0.0.1') throw new Error('DRIME_BASE_URL may only point to 127.0.0.1');
  return url;
}

const RETRYABLE = new Set([500, 502, 503, 504, 509, 520, 521, 522, 523, 524]);
const ATTEMPTS = 5;
const MAX_WAIT_MS = 60_000;
const defaultSleep: Sleep = (ms, signal) => delay(ms, undefined, { signal });

/** Sliding 60 s window, kept below Drime's 2000 requests/min; per process (ADR-0003 pt 4). */
export function createLimiter(sleep: Sleep = defaultSleep, now: () => number = Date.now, perMinute = 1500) {
  const sent: number[] = [];
  let slow = false;
  return {
    async take(signal?: AbortSignal) {
      if (slow) await sleep(1000, signal);
      for (;;) {
        while (sent.length > 0 && sent[0]! <= now() - 60_000) sent.shift();
        if (sent.length < perMinute) break;
        await sleep(sent[0]! + 60_000 - now(), signal);
      }
      sent.push(now());
    },
    observe(headers: Headers) {
      const remaining = headers.get('x-ratelimit-remaining');
      if (remaining !== null) slow = Number(remaining) < 100;
    },
  };
}

function backoff(attempt: number): number {
  return Math.min(20_000, 500 * 2 ** attempt) * (0.5 + Math.random() / 2);
}

function retryAfter(headers: Headers): number | undefined {
  const value = headers.get('retry-after');
  if (!value) return undefined;
  const ms = /^\d+$/.test(value) ? Number(value) * 1000 : Date.parse(value) - Date.now();
  return Number.isNaN(ms) ? undefined : Math.max(0, ms);
}

export function createClient({ token, baseUrl = defaultBaseUrl(), sleep = defaultSleep }: ClientOptions) {
  const limiter = createLimiter(sleep);

  async function send<T>(req: DrimeRequest, accept: string | undefined, read: (res: Response, secret: string) => Promise<T>): Promise<T> {
    const secret = token();
    if (!secret) throw new DrimeError('AUTH_MISSING', 'No Drime token configured');

    const method = req.method ?? 'GET';
    if (method !== 'GET' && req.into !== 'none') allowWrite(req.into);
    const idempotent = req.idempotent ?? method === 'GET';
    const disguised = (method === 'PUT' || method === 'DELETE') && req.override !== 'none';
    const url = new URL(baseUrl + req.path);
    for (const [key, value] of Object.entries(req.query ?? {})) {
      if (value !== undefined) url.searchParams.set(key, String(value));
    }
    const headers = new Headers({ Authorization: `Bearer ${secret}`, 'User-Agent': `drime-mcp/${VERSION}` });
    if (accept) headers.set('Accept', accept);
    if (disguised && req.override === 'query') url.searchParams.set('_method', method);
    else if (disguised) headers.set('X-HTTP-Method-Override', method);
    let body: string | FormData | undefined;
    if (req.body instanceof FormData) body = req.body;
    else if (req.body) {
      body = JSON.stringify(req.body);
      headers.set('Content-Type', 'application/json');
    }

    for (let attempt = 0; ; attempt++) {
      await limiter.take(req.signal);
      const last = attempt === ATTEMPTS - 1;
      const timeout = new AbortController();
      const timer = setTimeout(() => timeout.abort(), req.timeoutMs ?? 30_000);
      let wait: number;
      try {
        const res = await fetch(url, {
          method: disguised ? 'POST' : method,
          headers,
          body,
          signal: req.signal ? AbortSignal.any([req.signal, timeout.signal]) : timeout.signal,
        });
        limiter.observe(res.headers);
        if (res.ok) return await read(res, secret);

        const text = await res.text();
        wait = retryAfter(res.headers) ?? backoff(attempt);
        // 429 is refused before anything runs, so even non-idempotent requests may repeat it.
        const retry = res.status === 429 || (RETRYABLE.has(res.status) && idempotent);
        if (!retry || last || wait > MAX_WAIT_MS) {
          if (res.status >= 500 && !idempotent) throw new DrimeError('UNCERTAIN', `HTTP ${res.status}`, res.status);
          throw Object.assign(errorFromResponse(res.status, redact(parseJson(text), secret)), { retried: attempt > 0 });
        }
      } catch (error) {
        if (error instanceof DrimeError) throw error;
        req.signal?.throwIfAborted();
        // Network failure or timeout, possibly after Drime already did the work.
        const cause = (error as { cause?: { code?: string } }).cause?.code;
        const reason = timeout.signal.aborted ? 'Request timed out' : cause ? `Network error (${cause})` : 'Network error';
        if (!idempotent) throw new DrimeError('UNCERTAIN', reason);
        if (last) throw new DrimeError('SERVER_ERROR', reason);
        wait = backoff(attempt);
      } finally {
        clearTimeout(timer);
      }
      await sleep(wait, req.signal);
    }
  }

  return {
    /** JSON call; the result never contains secrets. Empty answers give null. */
    request: (req: DrimeRequest): Promise<unknown> =>
      send(req, 'application/json', async (res, secret) => {
        const text = await res.text();
        if (!text) return null;
        const json = parseJson(text);
        // The web app answers unknown routes with an HTML page and status 200.
        if (json === undefined) throw new DrimeError('HTTP_ERROR', 'Drime answered with something other than JSON', res.status);
        return redact(json, secret);
      }),
    /** File content as an unread Response. */
    download: (req: DrimeRequest): Promise<Response> => send(req, undefined, async (res) => res),
  };
}

export type DrimeClient = ReturnType<typeof createClient>;

/**
 * Sends one part of a big file straight to the storage and returns its ETag. The address is signed, so it works like a password:
 * it gets no token, and it never appears in an error.
 */
export async function putPart(address: string, data: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<string> {
  const url = new URL(address);
  if (url.protocol !== 'https:' && url.hostname !== '127.0.0.1') throw new DrimeError('HTTP_ERROR', 'Drime gave an unsafe upload address');
  let res: Response;
  try {
    const timeout = AbortSignal.timeout(300_000);
    res = await fetch(url, { method: 'PUT', body: data, signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
    await res.arrayBuffer();
  } catch {
    signal?.throwIfAborted();
    throw new DrimeError('SERVER_ERROR', 'Sending a part of the file failed');
  }
  const etag = res.headers.get('etag');
  if (!res.ok || !etag) throw new DrimeError('SERVER_ERROR', 'The storage refused a part of the file', res.status);
  return etag;
}

function parseJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
