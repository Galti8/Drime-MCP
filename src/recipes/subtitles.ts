import { fold } from '../registry/search.ts';

export interface Cue {
  start: number;
  end: number;
  text: string;
}

const TIME = /(?:(\d+):)?(\d{1,2}):(\d{2})[.,](\d{1,3})/;
const LINE = new RegExp(`^\\s*${TIME.source}\\s*-->\\s*${TIME.source}`);
const seconds = (parts: Array<string | undefined>) => Number(parts[0] ?? 0) * 3600 + Number(parts[1]) * 60 + Number(parts[2]) + Number(parts[3]!.padEnd(3, '0')) / 1000;

/** SRT or VTT. Damaged cues are left out and counted. */
export function parseCues(source: string): { cues: Cue[]; broken: number } {
  const cues: Cue[] = [];
  let broken = 0;
  for (const block of source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n{2,}/)) {
    const lines = block.split('\n').filter((line) => line.trim());
    const at = lines.findIndex((line) => line.includes('-->'));
    if (at === -1) continue;
    const found = lines[at]!.match(LINE);
    if (!found) {
      broken++;
      continue;
    }
    cues.push({ start: seconds(found.slice(1, 5)), end: seconds(found.slice(5, 9)), text: lines.slice(at + 1).join(' ').replace(/<[^>]*>/g, '').trim() });
  }
  return { cues, broken };
}

export const spoken = (cues: Cue[]): string => cues.map(({ text }) => text).join(' ').replace(/\s+/g, ' ').trim();
/** Drime turns SRT into VTT, so only times and words are compared. */
export const sameCues = (a: Cue[], b: Cue[]): boolean => {
  const plain = (cues: Cue[]) => cues.map(({ start, end, text }) => `${Math.round(start * 100)} ${Math.round(end * 100)} ${text.replace(/[<>‹›]|&\w+;/g, '').replace(/\s+/g, ' ')}`).join('\n');
  return plain(a) === plain(b);
};

/** 65.2 → "1:05" */
export const clock = (value: number): string => {
  const all = Math.round(value);
  const [hours, minutes, rest] = [Math.floor(all / 3600), Math.floor(all / 60) % 60, String(all % 60).padStart(2, '0')];
  return hours ? `${hours}:${String(minutes).padStart(2, '0')}:${rest}` : `${minutes}:${rest}`;
};

const WORDS: Record<string, string[]> = { pl: ['pl', 'pol', 'polski', 'polskie', 'polish'], en: ['en', 'eng', 'angielski', 'angielskie', 'english'] };
/** Two letters that are also ordinary words, so they count only next to a dot, a dash or an underscore. */
const OTHERS = ['de', 'fr', 'es', 'it', 'uk', 'cs', 'sk', 'pt', 'nl', 'ru', 'sv', 'da', 'no', 'fi', 'hu', 'ro', 'tr', 'ja', 'ko', 'zh', 'ar'];

/** The language a file name begins or ends with, and the name without it. */
export function splitLanguage(stem: string): { language?: string; rest: string } {
  const lower = fold(stem.normalize('NFC')).trim();
  for (const [language, words] of [...Object.entries(WORDS), ...OTHERS.map((code) => [code, [code]] as [string, string[]])]) {
    const gap = language in WORDS ? '[\\s._\\-()\\[\\]]' : '[._\\-()\\[\\]]';
    const found = lower.match(new RegExp(`^[(\\[]?(?:${words.join('|')})${gap}+(.+)$`))?.[1] ?? lower.match(new RegExp(`^(.+?)${gap}+(?:${words.join('|')})[)\\]]?$`))?.[1];
    if (found) return { language, rest: found };
  }
  return { rest: lower };
}

/** Polish or English by the look of the text; undefined when it is not clear. */
export function guessLanguage(text: string): string | undefined {
  const polish = text.match(/[ąćęłńśźż]/gi)?.length ?? 0;
  const english = text.match(/\b(the|and|you|is|are|of|to|with)\b/gi)?.length ?? 0;
  if (polish >= 3 && polish > english) return 'pl';
  return english >= 3 && polish < 3 ? 'en' : undefined;
}

/** "(01 (Intro_1) Wstęp" → number 1, name "intro1wstep" */
export interface NameKey {
  name: string;
  number?: number;
}
export function keyOf(stem: string): NameKey {
  const letters = (text: string) => fold(text).replace(/[^\p{L}\p{N}]+/gu, '');
  const [front, number] = stem.match(/^[^\p{L}\p{N}]*(\d{1,3})(?!\d)(?=.*\p{L})/u) ?? [];
  return front === undefined ? { name: letters(stem) } : { name: letters(stem.slice(front.length)), number: Number(number) };
}
/** A number in front may be missing on one side, but two different numbers are two different films. */
export const sameName = (a: NameKey, b: NameKey): boolean => a.name !== '' && a.name === b.name && (a.number === b.number || a.number === undefined || b.number === undefined);

/** What is wrong with these subtitles, in words for the user. */
export function problemsOf(cues: Cue[], broken: number, language: string | undefined, duration: number | undefined): string[] {
  const problems: string[] = [];
  if (broken) problems.push(`${broken} entries with a damaged time`);
  if (cues.length === 0) return [...problems, 'no readable subtitles in the file'];
  const where = (wrong: Cue[]) => `${wrong.length} (first at ${clock(wrong[0]!.start)})`;
  const reversed = cues.filter(({ start, end }) => end <= start);
  if (reversed.length) problems.push(`entries that end before they start: ${where(reversed)}`);
  const overlap = cues.filter(({ start }, index) => index > 0 && start < cues[index - 1]!.end - 0.05);
  if (overlap.length) problems.push(`entries that start before the one before them ends: ${where(overlap)}`);
  const empty = cues.filter(({ text }) => !text);
  if (empty.length) problems.push(`entries without text: ${where(empty)}`);
  const last = Math.max(...cues.map(({ end }) => end));
  if (duration && last > duration + 2) problems.push(`run until ${clock(last)}, but the film ends at ${clock(duration)}: probably for another cut`);
  const looks = guessLanguage(spoken(cues));
  if (language && looks && looks !== language) problems.push(`marked "${language}", but the text looks like "${looks}"`);
  return problems;
}
