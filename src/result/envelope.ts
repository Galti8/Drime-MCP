import type { CallToolResult, InputRequiredResult } from '@modelcontextprotocol/server';
import { DrimeError } from '../http/errors.ts';
import { leftOpen } from '../recipes/workflows.ts';
import type { Check } from '../registry/types.ts';

/** The same answer shape for every action (ADR-0009 pt 1), so the model sees at once whether it worked. */
export interface Envelope {
  status: 'done' | 'preview' | 'failed' | 'uncertain' | 'partial' | 'skipped';
  action: string;
  verified?: { passed: boolean | null; checks?: Check[]; note?: string };
  workspace?: unknown;
  result?: unknown;
  error?: unknown;
  /** JPEG pictures, base64; they go out as images next to the text. */
  pictures?: string[];
  warnings?: string[];
  /** Workflows of the user that this work started or that are open. */
  workflows?: unknown[];
  next?: string;
}

export function toResult({ pictures = [], ...envelope }: Envelope): CallToolResult {
  const isError = ['failed', 'uncertain', 'partial'].includes(envelope.status);
  return { ...(isError ? { isError } : {}), content: [{ type: 'text', text: JSON.stringify({ ok: envelope.status === 'done', ...envelope }) }, ...pictures.map((data) => ({ type: 'image' as const, data, mimeType: 'image/jpeg' }))] };
}

/** A DrimeError becomes an answer the model can act on; anything else is a bug and is passed on. */
export function failure(action: string, error: unknown): CallToolResult {
  if (!(error instanceof DrimeError)) throw error;
  const status = error.code === 'UNCERTAIN' ? 'uncertain' : error.code === 'DECLINED' ? 'skipped' : 'failed';
  return toResult({ status, action, error, next: error.next });
}

function withLeftOpen(reply: Envelope): Envelope {
  const open = reply.action === 'drime_workflow' ? undefined : leftOpen();
  return open ? { ...reply, next: [reply.next, open].filter(Boolean).join(' ') } : reply;
}

/** Runs a tool and turns its outcome, or its DrimeError, into the common answer. */
export async function respond(action: string, work: () => Promise<Envelope | InputRequiredResult>): Promise<CallToolResult | InputRequiredResult> {
  try {
    const reply = await work();
    return 'action' in reply && 'status' in reply ? toResult(withLeftOpen(reply as Envelope)) : (reply as InputRequiredResult);
  } catch (error) {
    if (error instanceof DrimeError) error.next = withLeftOpen({ status: 'failed', action, next: error.next }).next;
    return failure(action, error);
  }
}
