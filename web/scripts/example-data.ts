// Reads a built-in example's documents in Node: its text files, or its table
// with the table's categories and colors. `root` is the examples folder.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { docsFromCsv } from '../src/core/data.ts';
import type { Doc, StormOptions } from '../src/core/storm.ts';
import { exampleOptions, type Example } from '../src/app/example-list.ts';

export interface ExampleData {
  docs: Doc[];
  categories: Record<string, string>;
  categoryColors: Record<string, string>;
}

export function readExample(ex: Example, root: string): ExampleData {
  if (ex.kind === 'table') return docsFromCsv(readFileSync(join(root, 'data', ex.csv), 'utf8'));
  const docs = ex.docs.map((name) => ({ name, text: readFileSync(join(root, ex.folder, `${name}.txt`), 'utf8') }));
  return { docs, categories: {}, categoryColors: {} };
}

/** The options an example is shown with on the site. */
export function exampleStormOptions(ex: Example, data: ExampleData): Partial<StormOptions> {
  return { ...exampleOptions(ex), categories: data.categories, categoryColors: data.categoryColors };
}
