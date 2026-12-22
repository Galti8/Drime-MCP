import { DrimeError } from './errors.ts';

export interface Page {
  items: unknown[];
  current: number;
  last: number;
  total: number | undefined;
}

/** Reads both Laravel shapes: flat `{data, current_page}` and wrapped `{pagination: {data, current_page}}`. */
export function readPage(response: unknown): Page {
  const outer = (response ?? {}) as Record<string, unknown>;
  const page = (outer.pagination ?? outer) as Record<string, unknown>;
  const items = page.data ?? outer.data;
  if (!Array.isArray(items)) throw new DrimeError('HTTP_ERROR', 'Drime answered without a list of items');
  const current = Number(page.current_page ?? 1);
  return {
    items,
    current,
    last: Number(page.last_page ?? current),
    total: page.total == null ? undefined : Number(page.total),
  };
}

export interface Listing {
  items: unknown[];
  total: number | undefined;
  truncated: boolean;
  warning?: string;
}

/** Collects pages (callers ask for perPage ≤ 200) until the last one or `max` items. */
export async function listAll(fetchPage: (page: number) => Promise<unknown>, max = 2000): Promise<Listing> {
  const items: unknown[] = [];
  for (let number = 1; ; number++) {
    const page = readPage(await fetchPage(number));
    // Past 20,000 entries Drime keeps repeating the last page it can serve.
    if (page.current !== number) {
      return { items, total: page.total, truncated: true, warning: 'Drime lists at most 20,000 items per folder; the rest is missing here.' };
    }
    items.push(...page.items);
    const more = page.current < page.last;
    if (items.length > max || (more && items.length === max)) {
      return { items: items.slice(0, max), total: page.total, truncated: true, warning: `Stopped after ${max} items.` };
    }
    if (!more) return { items, total: page.total, truncated: false };
  }
}
