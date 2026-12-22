const last = new Map<string, Promise<unknown>>();

/**
 * Work with the same key runs one after another: agents call tools in parallel, and "is the name free" or "read, then change"
 * is only true until somebody else writes.
 * shortcut: it only knows this process; two sessions at the same moment can still collide, because Drime offers no lock.
 */
export async function inTurn<T>(key: string, work: () => Promise<T>): Promise<T> {
  const mine = (last.get(key) ?? Promise.resolve()).then(work, work);
  last.set(key, mine);
  try {
    return await mine;
  } finally {
    if (last.get(key) === mine) last.delete(key);
  }
}
