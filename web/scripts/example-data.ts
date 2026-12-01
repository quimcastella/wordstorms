// Reads a built-in example's documents in Node: its text files, or its table
// with the table's categories and colors. `root` is the examples folder. Also
// lays an example out as the site shows it, for the layouts the site ships.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { docsFromCsv } from '../src/core/data.ts';
import { generateStorm, type Doc, type Storm, type StormOptions } from '../src/core/storm.ts';
import { createCanvasMeasurer, fontWeight } from '../src/measure/canvas.ts';
import { exampleOptions, type Example } from '../src/app/example-list.ts';
import { FONT_LIST } from '../src/app/font-list.ts';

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

let fontsRegistered = false;

/** Registers every cloud font's regular and light weights with @napi-rs/canvas, under its @font-face name. */
export function registerFonts(): void {
  if (fontsRegistered) return;
  fontsRegistered = true;
  const modules = join(dirname(fileURLToPath(import.meta.url)), '..', 'node_modules', '@fontsource');
  for (const f of FONT_LIST.filter((f) => f.package)) {
    for (const weight of new Set([fontWeight(f.spec), fontWeight(f.spec, true)])) {
      GlobalFonts.registerFromPath(join(modules, f.package, 'files', `${f.package}-latin-${weight}-normal.woff2`), f.face);
    }
  }
}

/**
 * An example laid out with its own look. The site shows this very layout (public/layouts/), rather
 * than laying the example out again: browsers measure text a little differently from each other
 * and from Node, and the smallest difference sends a layout somewhere else.
 */
export function exampleStorm(ex: Example, root: string): Storm {
  registerFonts();
  const data = readExample(ex, root);
  const font = FONT_LIST.find((f) => f.id === ex.look.font)!.spec;
  return generateStorm(data.docs, exampleStormOptions(ex, data), createCanvasMeasurer((w, h) => createCanvas(w, h), font));
}

/**
 * The Node.js major version, recorded in layout files: on another one the same example can lay out
 * a little differently (its floating-point maths differs in the last bits, and a layout magnifies
 * that), so layouts only compare exactly on the version that made them.
 */
export const NODE_MAJOR = process.versions.node.split('.')[0];

/** A storm as a layout file for the site: JSON, with fractions to 0.001 and the Node version that made it. */
export const layoutJson = (storm: Storm): string =>
  JSON.stringify({ ...storm, madeWith: { node: NODE_MAJOR } }, (_, v) =>
    typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 1000) / 1000 : v,
  );

/** A layout file's content, to compare: all but how long it took. */
export function layoutContent(json: string): Storm & { madeWith?: { node: string } } {
  const s = JSON.parse(json);
  delete s.stats.millis;
  return s;
}
