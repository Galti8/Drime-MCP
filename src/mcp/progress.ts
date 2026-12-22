import type { ServerContext } from '@modelcontextprotocol/server';

/** Reports progress at most every 500 ms, when the client asked for it. A client that stopped listening is no reason to fail. */
export function progressReporter({ mcpReq }: ServerContext): (done: number, total?: number) => void {
  const progressToken = mcpReq._meta?.progressToken;
  if (progressToken === undefined) return () => {};
  let last = 0;
  let highest = -1;
  return (done, total) => {
    if (done <= highest || (Date.now() - last < 500 && done !== total)) return;
    last = Date.now();
    highest = done;
    void mcpReq.notify({ method: 'notifications/progress', params: { progressToken, progress: done, total } }).catch(() => {});
  };
}
