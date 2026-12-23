import type { z } from 'zod';
import type { DrimeClient } from '../http/client.ts';

export type Risk = 'read' | 'write' | 'destructive';
export type Params = Record<string, unknown>;

export interface Check {
  check: string;
  ok: boolean;
}

export interface OpContext {
  client: DrimeClient;
  params: Params;
  signal?: AbortSignal;
  /** Workspaces that a change touches. */
  into?: number[];
}

/**
 * Reads the state back after a write (ADR-0009 pt 2). `result` is Drime's answer; it is missing when the outcome is unclear,
 * and a verify that cannot work without it returns undefined.
 */
export type Verify = (ctx: OpContext, result: Record<string, any> | undefined) => Promise<Check[] | undefined>;

/** One thing Drime can do. The registry is the only place that knows routes and parameter names. */
export interface Operation {
  /** area.verb, stable */
  id: string;
  title: string;
  /** For the model: what it does and what is easy to get wrong. */
  description: string;
  /** English and Polish words people use for it. */
  keywords: string;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  override?: 'header' | 'query';
  /** Parameters by where they travel; the names are Drime's own. */
  inPath?: z.ZodRawShape;
  inQuery?: z.ZodRawShape;
  inBody?: z.ZodRawShape;
  /** Body fields that make this operation what it is, for example deleteForever. */
  fixed?: Params;
  scope: string;
  risk: Risk;
  /** Safe to send twice. Reads always are. */
  idempotent?: boolean;
  /** Needed for every write: how to check it, or why that is impossible. */
  verify?: Verify | { none: string };
  /** How long Drime may need until reads show the change. */
  settleMs?: number;
  /** Makes the user approve the operation first. Needed for destructive ones: what would be lost, one line each. Throws when the operation makes no sense. */
  preview?: (ctx: OpContext) => Promise<string[]>;
  /** The answer is a page of items. */
  page?: boolean;
  /** Return entries as Drime sends them instead of the short form. */
  full?: boolean;
  example: Params;
  traps?: string[];
}
