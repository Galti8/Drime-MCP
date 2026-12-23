/** Column widths in pixels, for a page of the default width in the Drime app (measured in its styles, research/12). */
const PAGE = 730;
const GRID = 680;
const MAIN = 280;
const LONGEST = 560;
/** Cells this short hold a number or a tick; their column is only as wide as its name. */
const SHORT = 4;

/** About as wide as the app draws it at 14 px (compared with a screenshot of it), a little more rather than less, so that nothing is cut. */
export function textWidth(text: string): number {
  let width = 0;
  for (const char of text) width += /[\p{Extended_Pictographic}]/u.test(char) ? 20 : /[MWmw@%—]/.test(char) ? 13 : /[\p{Lu}\p{N}]/u.test(char) ? 10 : /[ilIjtfr.,:;'|!() ]/.test(char) ? 5.5 : 8.3;
  return Math.ceil(width * 0.93);
}

/** Rows of plain text, the first one with the names when there is a header. The column with the longest texts gets the room that is left. */
export function pageWidths(rows: string[][], header: boolean): number[] {
  const cell = (text = '') => textWidth(text) + 28;
  const body = header ? rows.slice(1) : rows;
  const columns = (rows[0] ?? []).map((_, index) => {
    const texts = body.map((row) => (row[index] ?? '').trim());
    // Middle length, so that one long remark does not turn a column of ticks into the main one.
    const sorted = texts.map(cell).sort((a, b) => a - b);
    const name = header ? cell(rows[0]![index]) : 0;
    return { name, short: texts.every((text) => [...text].length <= SHORT), typical: sorted[sorted.length >> 1] ?? 0, longest: sorted.at(-1) ?? 0 };
  });
  const widths = columns.map(({ name, longest }) => Math.max(name, Math.min(longest, 200), 34));
  const long = columns.filter(({ short }) => !short);
  if (long.length === 0) return widths;
  const main = columns.indexOf(long.reduce((best, one) => (one.typical > best.typical ? one : best)));
  const others = widths.reduce((sum, width, index) => (index === main ? sum : sum + width), 0);
  widths[main] = Math.max(PAGE - others, Math.min(MAIN, Math.max(columns[main]!.longest, columns[main]!.name)));
  return widths;
}

interface Field {
  id: string;
  name: string;
  type: string;
  is_primary?: boolean;
  config?: { options?: Array<{ name: string }> } | null;
}

/**
 * For a table with rows (database). Columns of free text keep the width of the app, which is 200.
 * The app cuts long names off instead of wrapping them, so their column fits the longest one, even if the table then has to be scrolled.
 */
export function gridWidths(fields: Field[], names: string[] = []): Record<string, number> {
  const main = fields.find(({ is_primary }) => is_primary) ?? fields[0];
  const widths: Record<string, number> = {};
  let others = 0;
  for (const field of fields) {
    if (field === main) continue;
    // The name stands behind an icon. The app takes nothing below 80.
    const name = Math.max(80, textWidth(field.name) + 48);
    const options = field.config?.options?.map((option) => textWidth(option.name) + 36) ?? [];
    const width = field.type === 'checkbox' || field.type === 'number' ? name : field.type === 'date' ? Math.max(name, 120) : field.type === 'select' ? Math.max(name, Math.min(200, Math.max(0, ...options))) : undefined;
    if (width) widths[field.id] = width;
    others += width ?? 200;
  }
  if (main) widths[main.id] = Math.max(MAIN, GRID - others, Math.min(LONGEST, Math.max(0, ...names.map(textWidth)) + 24));
  return widths;
}
