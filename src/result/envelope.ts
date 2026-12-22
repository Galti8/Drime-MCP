import type { CallToolResult } from '@modelcontextprotocol/server';
import { DrimeError } from '../http/errors.ts';
import type { Check } from '../registry/types.ts';

/** The same answer shape for every action (ADR-0009 pt 1), so the model sees at once whether it worked. */
export interface Envelope {
  status: 'done' | 'preview' | 'failed' | 'uncertain' | 'partial' | 'skipped';
  action: string;
  verified?: { passed: boolean | null; checks?: Check[]; note?: string };
  workspace?: unknown;
  result?: unknown;
  error?: unknown;
  warnings?: string[];
  next?: string;
}

export function toResult(envelope: Envelope): CallToolResult {
  const isError = ['failed', 'uncertain', 'partial'].includes(envelope.status);
  return { ...(isError ? { isError } : {}), content: [{ type: 'text', text: JSON.stringify({ ok: envelope.status === 'done', ...envelope }) }] };
}

/** A DrimeError becomes an answer the model can act on; anything else is a bug and is passed on. */
export function failure(action: string, error: unknown): CallToolResult {
  if (!(error instanceof DrimeError)) throw error;
  const status = error.code === 'UNCERTAIN' ? 'uncertain' : error.code === 'DECLINED' ? 'skipped' : 'failed';
  return toResult({ status, action, error });
}
