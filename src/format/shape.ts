const SECRET_KEY = /^(.*tokens?|secret|authorization)$/i;

/** Drops secret fields, turns a password into the fact that there is one, and blanks out `token` wherever it appears in text (ADR-0007 pt 4). */
export function redact(value: unknown, token = ''): unknown {
  if (typeof value === 'string') return token ? value.replaceAll(token, '[redacted]') : value;
  if (Array.isArray(value)) return value.map((item) => redact(item, token));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([key]) => !SECRET_KEY.test(key))
        .map(([key, item]) => (/^password$/i.test(key) ? ['hasPassword', Boolean(item)] : [key, redact(item, token)])),
    );
  }
  return value;
}

/** A file or folder in the few fields a model needs (ADR-0005 pt 3). */
export function compactEntry(entry: Record<string, any>): Record<string, unknown> {
  return {
    id: entry.id,
    hash: entry.hash,
    name: entry.name,
    type: entry.type,
    size: entry.file_size,
    parentId: entry.parent_id ?? null,
    workspaceId: entry.workspace_id,
    updatedAt: entry.updated_at,
    ...(entry.mime ? { mime: entry.mime } : {}),
    ...(entry.tags?.length ? { tags: entry.tags.map((tag: { name: string }) => tag.name) } : {}),
    ...(entry.deleted_at ? { deletedAt: entry.deleted_at } : {}),
    ...(entry.shareable_link || entry.shareable_link_count ? { hasLink: true } : {}),
  };
}

/** Shortens every Drime entry found anywhere in an answer. */
export function compact(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(compact);
  if (value === null || typeof value !== 'object') return value;
  if ('content_json' in value && 'plain_text' in value) {
    const note = value as Record<string, unknown>;
    return { id: note.id, title: note.title, text: note.plain_text, workspaceId: note.workspace_id, updatedAt: note.updated_at, ...(note.deleted_at ? { deletedAt: note.deleted_at } : {}) };
  }
  // The same text again as blocks.
  if ('note' in value && 'content' in value) return { note: compact(value.note) };
  if ('file_name' in value && 'hash' in value && 'type' in value) return compactEntry(value);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, compact(item)]));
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

/** Any answer, cut to `max` characters: the longest list loses items first, otherwise the text is cut. */
export function fit(value: unknown, max = MAX_CHARS): { value: unknown; truncated: boolean } {
  const json = JSON.stringify(value) ?? 'null';
  if (json.length <= max) return { value, truncated: false };
  if (Array.isArray(value)) return { value: fitItems(value, max).items, truncated: true };
  if (value !== null && typeof value === 'object') {
    const lists = Object.entries(value).filter((pair): pair is [string, unknown[]] => Array.isArray(pair[1]));
    const [key, list] = lists.sort((a, b) => JSON.stringify(b[1]).length - JSON.stringify(a[1]).length)[0] ?? [];
    if (key !== undefined && list) {
      const room = max - (json.length - JSON.stringify(list).length);
      if (room > 2) return { value: { ...value, [key]: fitItems(list, room).items }, truncated: true };
    }
  }
  return { value: json.slice(0, max), truncated: true };
}
