import { createServer, type IncomingHttpHeaders } from 'node:http';
import type { AddressInfo } from 'node:net';
import type { TestContext } from 'node:test';
import { text } from 'node:stream/consumers';

export interface Seen {
  method: string;
  url: string;
  headers: IncomingHttpHeaders;
  body: string;
}
export interface Reply {
  status?: number;
  headers?: Record<string, string>;
  json?: unknown;
  text?: string;
  /** Drop the connection without answering. */
  drop?: boolean;
  /** Never answer. */
  hang?: boolean;
}

/** Local stand-in for Drime: answers request n with replies[n] (the last one repeats), or asks a function. */
export async function mockDrime(t: TestContext, ...replies: [(seen: Seen) => Reply] | Reply[]) {
  const seen: Seen[] = [];
  const server = createServer(async (req, res) => {
    const next = replies[Math.min(seen.length, replies.length - 1)]!;
    seen.push({ method: req.method!, url: req.url!, headers: req.headers, body: '' });
    const index = seen.length - 1;
    try {
      seen[index]!.body = await text(req);
    } catch {
      return; // The client went away in the middle, as in the test of a cancelled upload.
    }
    const reply = typeof next === 'function' ? next(seen[index]!) : next;
    if (reply.drop) return void req.socket.destroy();
    if (reply.hang) return;
    res.writeHead(reply.status ?? 200, reply.headers);
    res.end(reply.text ?? (reply.json === undefined ? '' : JSON.stringify(reply.json)));
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(() => {
    server.closeAllConnections();
    server.close();
  });
  return { baseUrl: `http://127.0.0.1:${(server.address() as AddressInfo).port}/api/v1`, seen };
}
