import {
  CLIENT_CAPABILITIES_META_KEY,
  CLIENT_INFO_META_KEY,
  inputRequired,
  inputResponse,
  type ClientCapabilities,
  type Implementation,
  type InputRequiredResult,
  type McpServer,
  type ServerContext,
} from '@modelcontextprotocol/server';

export interface ClientView {
  /** legacy = 2025-11-25 family (initialize handshake); modern = 2026-07-28 (per-request envelope). */
  era: 'legacy' | 'modern';
  name?: string;
  version?: string;
  /** Can the client ask the human a question (MCP elicitation)? */
  elicitation: boolean;
}

/** What the calling client is and can do. Modern requests carry it per request; legacy ones once at initialize. */
// shortcut: SDK 2.5.0 publishes RequestMetaEnvelope as `{}`; drop this type when the SDK types it.
type Envelope = { [CLIENT_INFO_META_KEY]?: Implementation; [CLIENT_CAPABILITIES_META_KEY]?: ClientCapabilities };

export function clientView(server: McpServer, ctx: ServerContext): ClientView {
  const envelope = ctx.mcpReq.envelope as Envelope | undefined;
  if (envelope) {
    const info = envelope[CLIENT_INFO_META_KEY];
    return {
      era: 'modern',
      name: info?.name,
      version: info?.version,
      elicitation: envelope[CLIENT_CAPABILITIES_META_KEY]?.elicitation !== undefined,
    };
  }
  const info = server.server.getClientVersion();
  return {
    era: 'legacy',
    name: info?.name,
    version: info?.version,
    elicitation: server.server.getClientCapabilities()?.elicitation !== undefined,
  };
}

export type Confirmation =
  | { status: 'accepted' }
  | { status: 'declined' }
  /** The client cannot ask the human: fall back to preview + confirm (ADR-0004 pt 1). */
  | { status: 'unsupported' }
  /** Modern era: return `result` from the tool handler; the client asks the human and calls the tool again. */
  | { status: 'pending'; result: InputRequiredResult };

const KEY = 'drime_confirm';
const SCHEMA = {
  type: 'object' as const,
  properties: { confirm: { type: 'boolean' as const, title: 'Confirm', description: 'Allow this operation' } },
  required: ['confirm'],
};
/** Questions that wait for an answer: a yes counts only for what the user really saw. */
const asked = new Set<string>();
const HUMAN_TIMEOUT_MS = 10 * 60_000;

/**
 * Asks the human (not the model) to approve an action, on both protocol eras.
 * Anything but an explicit "yes" (decline, cancel, timeout, error) counts as declined.
 */
export async function confirmWithUser(server: McpServer, ctx: ServerContext, message: string): Promise<Confirmation> {
  const client = clientView(server, ctx);
  if (!client.elicitation) return { status: 'unsupported' };
  if (client.era === 'modern') {
    const answer = inputResponse(ctx.mcpReq.inputResponses, KEY);
    // The list is made anew for the second round and may have changed meanwhile: then ask again.
    if (answer.kind === 'missing' || !asked.delete(message)) {
      asked.add(message);
      return {
        status: 'pending',
        result: inputRequired({ inputRequests: { [KEY]: inputRequired.elicit({ message, requestedSchema: SCHEMA }) } }),
      };
    }
    const yes = answer.kind === 'elicit' && answer.action === 'accept' && answer.content?.confirm === true;
    return { status: yes ? 'accepted' : 'declined' };
  }
  try {
    const answer = await ctx.mcpReq.elicitInput(
      { mode: 'form', message, requestedSchema: SCHEMA },
      { timeout: HUMAN_TIMEOUT_MS, signal: ctx.mcpReq.signal },
    );
    return { status: answer.action === 'accept' && answer.content?.confirm === true ? 'accepted' : 'declined' };
  } catch {
    return { status: 'declined' };
  }
}
