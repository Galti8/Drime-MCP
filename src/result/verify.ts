import { setTimeout as delay } from 'node:timers/promises';
import type { Check, OpContext, Verify } from '../registry/types.ts';

/** Repeats the read-back until it agrees or the time is up: Drime shows some changes with a delay (ADR-0009 pt 2). */
export async function settle(verify: Verify, ctx: OpContext, result: Record<string, any> | undefined, maxMs = 5000): Promise<Check[] | undefined> {
  const end = Date.now() + maxMs;
  for (let wait = 100; ; wait = Math.min(wait * 2, 2000)) {
    const checks = await verify(ctx, result);
    if (!checks || checks.every(({ ok }) => ok) || Date.now() + wait > end) return checks;
    await delay(wait, undefined, { signal: ctx.signal });
  }
}
