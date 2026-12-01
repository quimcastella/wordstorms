// Loads the built-in examples; each one's texts or table is only downloaded when picked.
import { docsFromCsv } from '../core/data.ts';
import type { Doc, Storm } from '../core/storm.ts';
import { EXAMPLES, exampleOptions, type Example, type ExampleLook } from './example-list.ts';

export { EXAMPLES, exampleOptions, type Example, type ExampleLook };

const texts = import.meta.glob<string>('../../../examples/*/*.txt', { query: '?raw', import: 'default' });
const tables = import.meta.glob<string>('../../../examples/data/*.csv', { query: '?raw', import: 'default' });

export const exampleById = (id: string | null) => EXAMPLES.find((e) => e.id === id);

export interface ExampleData {
  docs: Doc[];
  /** Word → category and category → color, from a table's columns. */
  categories: Record<string, string>;
  categoryColors: Record<string, string>;
  /** The table as it is, for downloading. */
  csv?: string;
}

export async function loadExample(example: Example): Promise<ExampleData> {
  if (example.kind === 'table') {
    const load = tables[`../../../examples/data/${example.csv}`];
    if (!load) throw new Error(`Missing example file data/${example.csv}`);
    const csv = await load();
    return { ...docsFromCsv(csv), csv };
  }
  const docs = await Promise.all(
    example.docs.map(async (name) => {
      const load = texts[`../../../examples/${example.folder}/${name}.txt`];
      if (!load) throw new Error(`Missing example file ${example.folder}/${name}.txt`);
      return { name, text: await load() };
    }),
  );
  return { docs, categories: {}, categoryColors: {} };
}

/**
 * An example's layout as scripts/render-examples.ts made it (public/layouts/<id>.json), to show
 * as it is: laid out again in a browser, which measures text a little differently, the same
 * seed comes out another way. Null if it can't be loaded, to lay the example out instead.
 */
export async function loadLayout(example: Example): Promise<Storm | null> {
  try {
    const root = new URL(document.documentElement.dataset.root ?? './', location.href);
    const res = await fetch(new URL(`layouts/${example.id}.json`, root));
    return res.ok ? ((await res.json()) as Storm) : null;
  } catch {
    return null;
  }
}
