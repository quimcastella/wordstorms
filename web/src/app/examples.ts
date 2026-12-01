// Loads the built-in examples; each one's texts or table is only downloaded when picked.
import { docsFromCsv } from '../core/data.ts';
import type { Doc } from '../core/storm.ts';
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
