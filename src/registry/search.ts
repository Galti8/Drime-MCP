import { OPERATIONS } from './ops.ts';
import type { Operation } from './types.ts';

/** Lower case without accents, so "udostępnij" and "udostepnij" are the same. */
export const fold = (text: string): string => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase().replaceAll('ł', 'l');

const wordsOf = (text: string) => fold(text).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length > 1);
const INDEX = OPERATIONS.map((op) => ({ op, words: new Set(wordsOf(`${op.id.replace(/([A-Z])/g, ' $1')} ${op.title} ${op.keywords}`)) }));

/** 3 = same word, 2 = same beginning (Polish endings: "folderu", "folderem"), 0 = unrelated */
function similarity(a: string, b: string): number {
  if (a === b) return 3;
  const shorter = Math.min(a.length, b.length);
  if (shorter < 4) return 0;
  let common = 0;
  while (common < shorter && a[common] === b[common]) common++;
  return common >= 4 && common >= Math.max(a.length, b.length) * 0.6 ? 2 : 0;
}

/** Operations that fit the words best, in English or Polish. */
export function findOperations(query: string, limit = 8): Operation[] {
  const wanted = wordsOf(query);
  return INDEX.map(({ op, words }) => ({ op, score: wanted.reduce((sum, word) => sum + Math.max(0, ...[...words].map((known) => similarity(word, known))), 0) }))
    .filter(({ score }) => score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ op }) => op);
}

export const getOperation = (id: string): Operation | undefined => OPERATIONS.find((op) => op.id === id);
