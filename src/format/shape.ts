const SECRET_KEY = /^(.*_tokens?|accessToken|tokens?|password|secret|authorization)$/i;

/** Drops secret fields and blanks out `token` wherever it appears in text (ADR-0007 pt 4). */
export function redact(value: unknown, token = ''): unknown {
  if (typeof value === 'string') return token ? value.replaceAll(token, '[redacted]') : value;
  if (Array.isArray(value)) return value.map((item) => redact(item, token));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SECRET_KEY.test(key))
        .map(([key, item]) => [key, redact(item, token)]),
    );
  }
  return value;
}

export const MAX_CHARS = 20_000;

/** Keeps the leading items whose JSON fits in `max` characters, so a cut list is still valid JSON. */
export function fitItems<T>(items: T[], max = MAX_CHARS): { items: T[]; truncated: boolean } {
  let used = 2;
  for (const [index, item] of items.entries()) {
    used += JSON.stringify(item).length + 1;
    if (used > max) return { items: items.slice(0, index), truncated: true };
  }
  return { items, truncated: false };
}
