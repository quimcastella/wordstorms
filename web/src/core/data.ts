// Turning tables of results (surveys, experiments, counts made elsewhere) into
// documents of word weights, and small transforms that make such data read well
// as a storm.
import { isHexColor } from './color.ts';
import type { CountsDoc } from './storm.ts';

type Weights = Record<string, number> | Map<string, number>;

const entriesOf = (w: Weights): [string, number][] => (w instanceof Map ? [...w] : Object.entries(w));

/**
 * Reads CSV (or TSV, or semicolon-separated) text into rows of cells. Quoted cells may hold the
 * separator, line breaks and doubled quotes. The separator is whichever of comma, tab and
 * semicolon the first line uses most, unless given. Blank lines are skipped.
 */
export function parseCsv(text: string, separator?: ',' | '\t' | ';'): string[][] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.search(/\r?\n|$/));
  const sep =
    separator ??
    ([',', '\t', ';'] as const).reduce((best, s) => (firstLine.split(s).length > firstLine.split(best).length ? s : best), ',');
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (quoted) {
      if (ch !== '"') cell += ch;
      else if (src[i + 1] === '"') {
        cell += '"';
        i++;
      } else quoted = false;
    } else if (ch === '"' && cell === '') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== '')) rows.push(row);
  return rows;
}

/** Which column holds what: a header name or a 0-based index. */
export interface TableColumns {
  /** The cloud (document) a row belongs to. */
  cloud?: string | number;
  word?: string | number;
  /** The row's weight; without this column every row counts 1, so rows of answers become counts. */
  weight?: string | number;
  /** The word's category, for `colorBy: 'category'`. */
  category?: string | number;
  /** The category's #rrggbb color (found by name only: color or colour). */
  color?: string | number;
}

export interface TableDocs {
  /** One document per cloud, in the order clouds first appear in the table. */
  docs: CountsDoc[];
  /** Word → category, from the category column (empty without one); pass it as the `categories` option. */
  categories: Record<string, string>;
  /** Category → color, from the color column (empty without one); pass it as the `categoryColors` option. */
  categoryColors: Record<string, string>;
}

const HEADER_NAMES: Record<keyof TableColumns, string[]> = {
  cloud: ['cloud', 'document', 'doc', 'group'],
  word: ['word', 'term', 'item', 'label', 'answer', 'response'],
  weight: ['weight', 'count', 'value', 'score', 'n', 'frequency'],
  category: ['category', 'kind', 'type', 'class'],
  color: ['color', 'colour'],
};

/**
 * Builds documents from a table whose first row names the columns, one row per (cloud, word):
 * `cloud,word,weight,category,color`. Columns are found by `columns`, else by name
 * (cloud/document/group, word/term/item, weight/count/value, category/kind/type, color/colour,
 * ignoring case), else by position: cloud, word, then weight and category if there are that many
 * columns. Weights of the same word in the same cloud add up. A word in several categories keeps
 * the first, and a category with several colors the first.
 */
export function tableToDocs(rows: string[][], columns: TableColumns = {}): TableDocs {
  if (rows.length < 2) throw new Error('The table needs a header row and at least one row of data.');
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const named = (key: keyof TableColumns) => HEADER_NAMES[key].map((n) => header.indexOf(n)).find((i) => i >= 0);
  const anyNamed = (Object.keys(HEADER_NAMES) as (keyof TableColumns)[]).some((k) => named(k) !== undefined);
  const index = (key: keyof TableColumns, position: number): number | undefined => {
    const given = columns[key];
    if (typeof given === 'number') {
      if (!Number.isInteger(given) || given < 0 || given >= header.length) throw new Error(`There is no column ${given} for ${key}.`);
      return given;
    }
    if (typeof given === 'string') {
      const i = header.indexOf(given.trim().toLowerCase());
      if (i < 0) throw new Error(`There is no column called "${given}" for ${key}. The columns are: ${rows[0].join(', ')}.`);
      return i;
    }
    if (anyNamed) return named(key);
    return position >= 0 && position < header.length ? position : undefined;
  };
  const cloudCol = index('cloud', 0);
  const wordCol = index('word', 1);
  const weightCol = index('weight', 2);
  const categoryCol = index('category', 3);
  const colorCol = index('color', -1);
  if (colorCol !== undefined && categoryCol === undefined) throw new Error('A color column needs a category column: colors are per category.');
  if (cloudCol === undefined || wordCol === undefined) {
    throw new Error(`The table needs a cloud column and a word column. The columns are: ${rows[0].join(', ')}.`);
  }

  const docs = new Map<string, Map<string, number>>();
  const categories: Record<string, string> = {};
  const categoryColors: Record<string, string> = {};
  rows.slice(1).forEach((r, i) => {
    const line = i + 2;
    const cloud = (r[cloudCol] ?? '').trim();
    const word = (r[wordCol] ?? '').trim();
    if (!cloud || !word) return;
    let weight = 1;
    if (weightCol !== undefined && (r[weightCol] ?? '').trim() !== '') {
      weight = Number(r[weightCol].trim());
      if (!Number.isFinite(weight) || weight < 0) {
        throw new Error(`Row ${line}: the weight of "${word}" should be a number ≥ 0, not "${r[weightCol]}".`);
      }
    }
    let words = docs.get(cloud);
    if (!words) docs.set(cloud, (words = new Map()));
    words.set(word, (words.get(word) ?? 0) + weight);
    const category = categoryCol === undefined ? '' : (r[categoryCol] ?? '').trim();
    if (category && !(word in categories)) categories[word] = category;
    const color = colorCol === undefined ? '' : (r[colorCol] ?? '').trim();
    if (category && color) {
      if (!isHexColor(color)) throw new Error(`Row ${line}: colors look like #b3361b, not "${color}".`);
      categoryColors[category] ??= color;
    }
  });
  return { docs: [...docs].map(([name, words]) => ({ name, words: Object.fromEntries(words) })), categories, categoryColors };
}

/** `tableToDocs` on CSV text; see `parseCsv`. */
export function docsFromCsv(text: string, columns: TableColumns = {}): TableDocs {
  return tableToDocs(parseCsv(text), columns);
}

/**
 * Each weight as a share of the total (they add up to 1), e.g. counts of answers to the share of
 * respondents. Storms size words within each cloud anyway; shares matter when you compare or
 * transform weights across clouds, as `aboveAverage` does.
 */
export function shares(words: Weights): Record<string, number> {
  const entries = entriesOf(words);
  const total = entries.reduce((s, [, n]) => s + n, 0);
  return Object.fromEntries(entries.map(([w, n]) => [w, total > 0 ? n / total : 0]));
}

/**
 * Keeps, for each document, how far each word's weight is above that word's average across the
 * documents (a document without the word counts as 0); words at or below average are left out.
 * For ratings and check-all-that-apply data, where every product is scored on every quality:
 * without it every cloud shows the same words, with it each shows what sets that product apart.
 */
export function aboveAverage(docs: CountsDoc[]): (CountsDoc & { words: Record<string, number> })[] {
  const sums = new Map<string, number>();
  for (const d of docs) for (const [w, n] of entriesOf(d.words)) sums.set(w, (sums.get(w) ?? 0) + n);
  return docs.map((d) => {
    const own = new Map(entriesOf(d.words));
    const words: Record<string, number> = {};
    for (const [w, sum] of sums) {
      const excess = (own.get(w) ?? 0) - sum / docs.length;
      if (excess > 1e-12) words[w] = excess;
    }
    return { ...d, words };
  });
}
