#!/usr/bin/env node
// Makes a word storm from text files on the command line: one SVG and/or PNG
// per cloud, all in the same frame, an index.html showing them side by side,
// and optionally the layout as JSON.
//
//   wordstorms [options] <files or folders...>       (installed, or with npx)
//   npm run storm -- [options] <files or folders...> (from web/ in a clone)
//
// Run with --help for the options. `npm run build:cli` bundles this file into
// dist-cli/wordstorms.js, which is what the published package runs.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { LANGUAGES, type Language } from '../src/core/language.ts';
import { bestStorm } from '../src/core/best.ts';
import { isHexColor } from '../src/core/color.ts';
import { docsFromCsv } from '../src/core/data.ts';
import { PALETTES, resolvePalette, type CustomPalette, type PaletteName } from '../src/core/palettes.ts';
import { DEFAULT_OPTIONS, generateStorm, MAX_SIZE, type Doc, type Storm, type StormOptions } from '../src/core/storm.ts';
import { createCanvasMeasurer, fontWeight, type FontSpec } from '../src/measure/canvas.ts';
import { cloudToPng, posterToPng } from '../src/node.ts';
import { layoutPoster, posterToSvg } from '../src/render/poster.ts';
import { cloudFileNames, cropStorm, stormToJson } from '../src/render/export.ts';
import { VERSION } from '../src/core/version.ts';
import { stormToHtml } from '../src/render/html.ts';
import { cloudToSvg } from '../src/render/svg.ts';
import { EXAMPLES, exampleOptions } from '../src/app/example-list.ts';
import { readExample } from './example-data.ts';
import { FONT_LIST, LATIN, LATIN_EXT, type FontInfo } from '../src/app/font-list.ts';

const here = dirname(fileURLToPath(import.meta.url));
// `npm run` starts scripts in web/; INIT_CWD is where the user ran it from.
const cwd = process.env.INIT_CWD ?? process.cwd();
const MARKS = ['none', 'weight', 'warmth'] as const;
const COLOR_BY = ['random', 'category', 'peak'] as const;
const TIE_BREAKS = ['keyness', 'alphabetical'] as const;

const HELP = `Make a word storm from text files: one cloud per file.

Usage:
  wordstorms [options] <files or folders...>
  wordstorms --example <${EXAMPLES.map((e) => e.id).join('|')}> [options]

Examples:
  wordstorms speeches/                 One cloud per .txt or .md file in a folder
  wordstorms a.txt b.txt -w 50 -p ocean
  wordstorms results.csv -f poster --title "What we found"
  wordstorms --example shakespeare     A built-in example, in its own look

Options:
  -o, --out <dir>        Where to write the files (default: ./wordstorm)
  -f, --format <list>    Any of svg, png, html, json and poster (one picture of the whole storm,
                         as poster.svg and poster.png), comma-separated (default: svg,png,html)
      --separate         Lay out each cloud on its own instead of as a storm
      --no-crop          Keep the full --size frame instead of cropping to the words
      --scale <n>        PNG pixels per layout pixel, 0.25–8 (default: 2)
  -w, --words <n>        Words per cloud (default: ${DEFAULT_OPTIONS.maxWords})
  -d, --distinct <n>     Favor words a document uses more than the others, 0–100 (default: ${DEFAULT_OPTIONS.distinctiveness * 100})
      --tie-break <how>  Which of two equally used words to keep: keyness (the one this file uses more
                         than the others, then the first to appear) or alphabetical (default: ${DEFAULT_OPTIONS.tieBreak})
      --contrast <n>     Size differences, 0.1–3: 1 is the original scale, higher is more dramatic (default: 1)
      --vertical <0-1>   Share of vertical words (default: 0.29)
      --mark <how>       Set shared words apart: ${MARKS.join(', ')} (default: none)
  -p, --palette <name>   ${Object.keys(PALETTES).join(', ')} (default: ${DEFAULT_OPTIONS.palette})
      --colors <list>    Your own word colors instead of the palette's, like "#b3361b,#3f6e2a,#5e3a1c"
      --background <c>   Your own background color, like "#f3e8d0"
      --color <how>      How words get colors: random, category (from a CSV's category column; the
                         default when there is one) or peak (the cloud a word is most prominent in,
                         as a ramp of colors from the first cloud to the last) (default: random)
      --font <id>        ${FONT_LIST.map((f) => f.id).join(', ')} (default: ${FONT_LIST[0].id})
      --font-file <file> Use a font file (.ttf, .otf, .woff, .woff2) instead of --font. Give one per
                         weight as file:weight, like Bold.ttf:700 --font-file Light.ttf:300; words
                         use the heaviest and, with --mark weight, the lightest for unshared words
      --padding <em>     Room around every word, 0–1 of its size, so neighbors don't touch (default: 0)
      --tries <n>        Try n layout numbers from --seed on and keep the best laid out (default: 1)
      --size <WxH>       Cloud size in pixels (default: ${DEFAULT_OPTIONS.width}x${DEFAULT_OPTIONS.height})
      --language <name>  ${Object.keys(LANGUAGES).join(', ')}: which common words to leave out and how
                         to clean up word forms; none keeps every word as written (default: english)
      --ignore <words>   Extra words to leave out, comma-separated
  -s, --seed <n>         Layout number; the same number gives the same layout (default: ${DEFAULT_OPTIONS.seed})
      --title <text>     Poster title
      --subtitle <text>  Poster subtitle
      --footnote <text>  Poster small print, like the data source
      --shape <s>        Poster for phones (tall, the default) or screens and slides (wide)
      --columns <n>      Clouds per row on the poster (default: from --shape)
      --label-size <px>  Size of the poster's cloud names; titles, margins and gaps scale with it,
                         so a smaller size leaves more of the poster to the clouds (default: from the width)
      --sections <sep>   Split cloud names at <sep> into a poster section and a name: with " · ",
                         "Girls · 1910s" goes in a row under "Girls", labeled "1910s"
      --signature <text> Poster credit line ("" for none; default: Made with Word Storms · wordstorms.org)
      --example <id>     Use a built-in example's documents and look instead of files; other options override it
  -v, --version          Show the version
  -h, --help             Show this help

Folders are read for .txt and .md files. Each file name becomes its cloud's title.
A .json file given by name holds word counts made elsewhere, like {"economy": 45, "health": 18},
used as they are instead of counting words in a text.
A .csv file given by name holds a whole storm, one row per word and cloud, with a header row:
cloud,word,weight,category,color. Weight is optional (each row then counts 1, so a row per survey
answer works), and so are category (for --color category) and color (the category's, like #b3361b).
Columns can also be called document/group, term/item, count/value and kind/type, in any order.`;

function fail(message: string): never {
  console.error(`Error: ${message}\nRun with --help for the options.`);
  process.exit(1);
}

/** Runs `f`, turning any error it throws into a short message instead of a stack trace. */
function attempt<T>(f: () => T, context = ''): T {
  try {
    return f();
  } catch (err) {
    fail(`${context}${err instanceof Error ? err.message : String(err)}`);
  }
}

const { values: args, positionals } = attempt(() => parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', short: 'o' },
    format: { type: 'string', short: 'f' },
    separate: { type: 'boolean' },
    'no-crop': { type: 'boolean' },
    scale: { type: 'string' },
    words: { type: 'string', short: 'w' },
    distinct: { type: 'string', short: 'd' },
    'tie-break': { type: 'string' },
    contrast: { type: 'string' },
    vertical: { type: 'string' },
    mark: { type: 'string' },
    palette: { type: 'string', short: 'p' },
    font: { type: 'string' },
    'font-file': { type: 'string', multiple: true },
    colors: { type: 'string' },
    background: { type: 'string' },
    color: { type: 'string' },
    padding: { type: 'string' },
    tries: { type: 'string' },
    title: { type: 'string' },
    sections: { type: 'string' },
    subtitle: { type: 'string' },
    footnote: { type: 'string' },
    columns: { type: 'string' },
    'label-size': { type: 'string' },
    shape: { type: 'string' },
    signature: { type: 'string' },
    size: { type: 'string' },
    language: { type: 'string' },
    ignore: { type: 'string' },
    seed: { type: 'string', short: 's' },
    example: { type: 'string' },
    version: { type: 'boolean', short: 'v' },
    help: { type: 'boolean', short: 'h' },
  },
}));

if (args.help) {
  console.log(HELP);
  process.exit(0);
}
if (args.version) {
  console.log(VERSION);
  process.exit(0);
}

const number = (name: string, value: string | undefined, min: number, max: number, integer = false): number | undefined => {
  if (value === undefined) return undefined;
  const n = value.trim() === '' ? NaN : Number(value);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) {
    fail(`--${name} must be ${integer ? 'a whole number' : 'a number'} from ${min} to ${max}, not "${value}".`);
  }
  return n;
};

// ---------- Documents ----------

/** Word → category and category → color from .csv files, for --color category. */
const categories: Record<string, string> = {};
const categoryColors: Record<string, string> = {};

function readDocs(paths: string[]): Doc[] {
  const files = paths.flatMap((given) => {
    const p = resolve(cwd, given);
    if (!existsSync(p)) fail(`No such file or folder: ${given}`);
    if (!statSync(p).isDirectory()) return [p];
    return readdirSync(p)
      .filter((f) => /\.(txt|md)$/i.test(f))
      .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }))
      .map((f) => join(p, f));
  });
  return files.flatMap((f): Doc[] => {
    const name = basename(f, extname(f));
    if (extname(f).toLowerCase() === '.csv') {
      const table = attempt(() => docsFromCsv(readFileSync(f, 'utf8')), `${basename(f)}: `);
      for (const [w, c] of Object.entries(table.categories)) categories[w] ??= c;
      for (const [c, color] of Object.entries(table.categoryColors)) categoryColors[c] ??= color;
      return table.docs;
    }
    if (extname(f).toLowerCase() !== '.json') return [{ name, text: readFileSync(f, 'utf8') }];
    // Word counts made elsewhere: {"word": count, …}.
    const words: unknown = JSON.parse(readFileSync(f, 'utf8'));
    if (!words || typeof words !== 'object' || Array.isArray(words)) {
      throw new Error(`${basename(f)} should hold an object of word counts, like {"economy": 45, "health": 18}.`);
    }
    return [{ name, words: words as Record<string, number> }];
  });
}

const example = args.example ? EXAMPLES.find((e) => e.id === args.example) : undefined;
if (args.example && !example) fail(`Unknown example "${args.example}". Pick one of: ${EXAMPLES.map((e) => e.id).join(', ')}.`);
if (example && positionals.length) {
  fail(`--example uses its own documents, so it can't be combined with files or folders (${positionals.join(', ')}).`);
}

if (!example && positionals.length === 0) {
  console.error(HELP);
  process.exit(1);
}

// The examples sit next to the bundled CLI, or at the repository root when run from source.
const examplesDir = [join(here, 'examples'), join(here, '..', '..', 'examples')].find((d) => existsSync(d));
function exampleDocs(ex: NonNullable<typeof example>): Doc[] {
  const data = readExample(ex, examplesDir ?? '');
  Object.assign(categories, data.categories);
  Object.assign(categoryColors, data.categoryColors);
  return data.docs;
}
const docs = example ? exampleDocs(example) : attempt(() => readDocs(positionals), "Couldn't read the documents: ");
if (docs.length === 0) fail('No .txt or .md files found. Give some text files or a folder, one document per file.');

// ---------- Options ----------

const FORMATS = ['svg', 'png', 'html', 'json', 'poster'];
const formats = (args.format ?? 'svg,png,html').split(',').map((f) => f.trim().toLowerCase());
for (const f of formats) if (!FORMATS.includes(f)) fail(`Unknown format "${f}". Use any of ${FORMATS.join(', ')}.`);

if (args.palette && !(args.palette in PALETTES)) fail(`Unknown palette "${args.palette}". Pick one of: ${Object.keys(PALETTES).join(', ')}.`);
if (args['tie-break'] && !(TIE_BREAKS as readonly string[]).includes(args['tie-break'])) {
  fail(`--tie-break must be one of: ${TIE_BREAKS.join(', ')}.`);
}
if (args.mark && !(MARKS as readonly string[]).includes(args.mark)) fail(`--mark must be one of: ${MARKS.join(', ')}.`);
if (args.color && !(COLOR_BY as readonly string[]).includes(args.color)) fail(`--color must be one of: ${COLOR_BY.join(', ')}.`);
const colorBy = (args.color ?? (Object.keys(categories).length ? 'category' : undefined)) as StormOptions['colorBy'] | undefined;
if (colorBy === 'category' && !Object.keys(categories).length) fail('--color category needs a .csv file with a category column.');

/** --colors and --background make a palette of your own, starting from --palette's. */
let palette: PaletteName | CustomPalette | undefined = args.palette as PaletteName | undefined;
if (args.colors !== undefined || args.background !== undefined) {
  const base = resolvePalette((args.palette as PaletteName | undefined) ?? example?.look.options.palette ?? DEFAULT_OPTIONS.palette);
  const colors = args.colors === undefined ? base.colors : args.colors.split(/[\s,;]+/).filter(Boolean);
  for (const c of colors) if (!isHexColor(c)) fail(`--colors takes colors like #b3361b, not "${c}".`);
  if (args.background !== undefined && !isHexColor(args.background)) fail(`--background takes a color like #f3e8d0, not "${args.background}".`);
  palette = { label: 'Custom', background: args.background ?? base.background, colors };
}
if (args.language && !(args.language in LANGUAGES)) {
  fail(`Unknown language "${args.language}". Pick one of: ${Object.keys(LANGUAGES).join(', ')}.`);
}
/** A font given as files: --font-file path:weight, one per weight. */
interface FileFont {
  id: 'file';
  face: string;
  spec: FontSpec;
  files: { path: string; weight: number }[];
}
function fileFont(given: string[]): FileFont {
  const files = given.map((g) => {
    const m = /^(.*):(\d{3})$/.exec(g);
    const path = resolve(cwd, m ? m[1] : g);
    if (!existsSync(path)) fail(`No such font file: ${m ? m[1] : g}`);
    if (!/\.(ttf|otf|woff2?)$/i.test(path)) fail(`--font-file takes .ttf, .otf, .woff or .woff2 files, not ${basename(path)}.`);
    return { path, weight: m ? Number(m[2]) : 400 };
  });
  const face = 'Wordstorms Custom';
  const heaviest = Math.max(...files.map((f) => f.weight));
  const lightest = Math.min(...files.map((f) => f.weight));
  return { id: 'file', face, files, spec: { family: `"${face}"`, weight: heaviest, ...(lightest < heaviest ? { lightWeight: lightest } : {}) } };
}
if (args['font-file'] && args.font) fail('Give either --font or --font-file, not both.');
const font: FontInfo | FileFont = args['font-file']
  ? fileFont(args['font-file'])
  : (FONT_LIST.find((f) => f.id === (args.font ?? example?.look.font ?? FONT_LIST[0].id)) ??
    fail(`Unknown font "${args.font}". Pick one of: ${FONT_LIST.map((f) => f.id).join(', ')}.`));

let size: { width: number; height: number } | undefined;
if (args.size) {
  const m = /^(\d+)x(\d+)$/i.exec(args.size.trim());
  if (!m) fail(`--size must look like 640x480, not "${args.size}".`);
  size = { width: Number(m[1]), height: Number(m[2]) };
  if (Math.min(size.width, size.height) < 16 || Math.max(size.width, size.height) > MAX_SIZE) {
    fail(`--size must be from 16x16 to ${MAX_SIZE}x${MAX_SIZE}, not "${args.size}".`);
  }
}

/** PNG pixels per layout pixel. */
const scale = number('scale', args.scale, 0.25, 8) ?? 2;
const tries = number('tries', args.tries, 1, 1000, true) ?? 1;
const columns = number('columns', args.columns, 1, 100, true);
const labelSize = number('label-size', args['label-size'], 4, 1000);
if (args.shape !== undefined && args.shape !== 'tall' && args.shape !== 'wide') fail(`--shape should be tall or wide, not "${args.shape}".`);
const shape = args.shape as 'tall' | 'wide' | undefined;

const given: Partial<StormOptions> = {
  mode: args.separate ? 'independent' : undefined,
  maxWords: number('words', args.words, 1, 500, true),
  distinctiveness: args.distinct === undefined ? undefined : number('distinct', args.distinct, 0, 100)! / 100,
  tieBreak: args['tie-break'] as StormOptions['tieBreak'] | undefined,
  sizeExponent: number('contrast', args.contrast, 0.1, 3),
  verticalShare: number('vertical', args.vertical, 0, 1),
  markShared: args.mark as StormOptions['markShared'] | undefined,
  palette,
  colorBy,
  categories: colorBy === 'category' ? categories : undefined,
  categoryColors: colorBy === 'category' ? categoryColors : undefined,
  wordPadding: number('padding', args.padding, 0, 1),
  seed: number('seed', args.seed, 0, Number.MAX_SAFE_INTEGER, true),
  ...(args.language ? LANGUAGES[args.language as Language] : {}),
  ...size,
};
const options: Partial<StormOptions> = {
  ...(example ? exampleOptions(example) : {}),
  ...Object.fromEntries(Object.entries(given).filter(([, v]) => v !== undefined)),
  extraStopwords: [...(example?.look.ignore ?? []), ...(args.ignore ?? '').split(/[\s,;]+/).filter(Boolean)],
};

// ---------- Fonts ----------

const fontFile = (f: FontInfo, weight: number, subset: 'latin' | 'latin-ext') =>
  fileURLToPath(import.meta.resolve(`@fontsource/${f.package}/files/${f.package}-${subset}-${weight}-normal.woff2`));
const weights = (spec: FontSpec) => [...new Set([fontWeight(spec), fontWeight(spec, true)])];

// Register the font so text is measured and drawn with it.
if (font.id === 'file') {
  for (const f of font.files) {
    if (!GlobalFonts.registerFromPath(f.path, font.face)) fail(`Couldn't load the font file ${basename(f.path)}.`);
  }
} else if (font.package) {
  for (const w of weights(font.spec)) GlobalFonts.registerFromPath(fontFile(font, w, 'latin'), font.face);
}

const FONT_FORMATS: Record<string, string> = { '.ttf': 'truetype', '.otf': 'opentype', '.woff': 'woff', '.woff2': 'woff2' };

/** @font-face rules with the font inlined, so the SVGs look right anywhere. */
function embeddedCss(f: FontInfo | FileFont): string {
  if (f.id === 'file') {
    return f.files
      .map(({ path, weight }) => {
        const ext = extname(path).toLowerCase();
        const data = readFileSync(path).toString('base64');
        return `@font-face{font-family:"${f.face}";font-weight:${weight};src:url(data:font/${ext.slice(1)};base64,${data}) format("${FONT_FORMATS[ext]}")}`;
      })
      .join('');
  }
  if (!f.package) return '';
  return weights(f.spec)
    .flatMap((w) =>
      // Some fonts (Permanent Marker) have no latin-ext file.
      (['latin', 'latin-ext'] as const).filter((subset) => existsSync(fontFile(f, w, subset))).map((subset) => {
        const data = readFileSync(fontFile(f, w, subset)).toString('base64');
        const range = subset === 'latin' ? LATIN : LATIN_EXT;
        return `@font-face{font-family:"${f.face}";font-weight:${w};src:url(data:font/woff2;base64,${data}) format("woff2");unicode-range:${range}}`;
      }),
    )
    .join('');
}

// ---------- Layout and output ----------

const started = performance.now();
// Progress on one updating line, only when someone is watching.
const progress = process.stderr.isTTY ? (m: string) => process.stderr.write(`\r\x1b[K${m}…`) : undefined;
const measurer = createCanvasMeasurer((w, h) => createCanvas(w, h), font.spec);
const storm: Storm = attempt(() =>
  tries > 1 ? bestStorm(docs, options, measurer, { tries }, progress) : generateStorm(docs, options, measurer, progress),
);
if (progress) process.stderr.write('\r\x1b[K');

const out = resolve(cwd, args.out ?? 'wordstorm');
attempt(() => mkdirSync(out, { recursive: true }), `Couldn't create ${out}: `);
// Every file uses the same frame: cropped to the words, unless --no-crop.
const crop = !args['no-crop'];
const { clouds, width, height } = crop ? cropStorm(storm) : storm;
const written: string[] = [];
const write = (name: string, data: string | Uint8Array) => {
  attempt(() => writeFileSync(join(out, name), data), `Couldn't write ${name}: `);
  written.push(name);
};
const css = formats.some((f) => ['svg', 'html', 'poster'].includes(f)) ? embeddedCss(font) : '';
if (formats.includes('svg')) {
  cloudFileNames(storm, 'svg').forEach((name, i) =>
    write(name, cloudToSvg(clouds[i], width, height, { font: font.spec, css, background: storm.background })),
  );
}
if (formats.includes('png')) {
  cloudFileNames(storm, 'png').forEach((name, i) => write(name, cloudToPng(clouds[i], width, height, { font: font.spec, background: storm.background, scale })));
}
if (formats.includes('html')) {
  const title = example ? example.title : undefined;
  write('index.html', stormToHtml({ clouds, width, height, background: storm.background }, { font: font.spec, css, title }));
}
if (formats.includes('json')) write('storm.json', stormToJson(storm, { crop, font: { id: font.id, ...font.spec } }));
if (formats.includes('poster')) {
  const posterOpts = {
    font: font.spec,
    crop,
    shape,
    signature: args.signature,
    columns: columns ?? example?.poster?.columns?.[shape ?? 'tall'],
    labelSize,
    sections: args.sections ?? example?.poster?.sections,
    title: args.title ?? example?.poster?.title ?? example?.title,
    subtitle: args.subtitle ?? example?.poster?.subtitle,
    footnote: args.footnote ?? example?.poster?.footnote,
  };
  write('poster.svg', posterToSvg(layoutPoster(storm, measurer, posterOpts), { font: font.spec, css }));
  write('poster.png', posterToPng(storm, { ...posterOpts, scale }));
}

const shared = new Set(storm.clouds.flatMap((c) => c.words.filter((w) => w.cloudCount > 1).map((w) => w.text))).size;
const skipped = storm.clouds.reduce((n, c) => n + c.skipped.length, 0);
console.log(
  `${storm.clouds.length} clouds, ${shared} shared words` +
    (shared ? ` (${storm.stats.sharedOffset.mean.toFixed(0)} px from their average spot, on average)` : '') +
    `${skipped ? `, ${skipped} words didn't fit` : ''}, ` +
    `in ${((performance.now() - started) / 1000).toFixed(1)} s`,
);
if (tries > 1) console.log(`Kept layout number ${storm.options.seed} of ${tries} tried (--seed ${storm.options.seed} makes it again).`);
if (!storm.stats.forceConverged) {
  console.warn(`The layout didn't settle in ${storm.stats.forceIterations} steps, so shared words line up less well. Try another --seed.`);
}
console.log(`Wrote ${written.length} ${written.length === 1 ? 'file' : 'files'} to ${out}`);
if (written.includes('index.html')) console.log(`Open ${join(out, 'index.html')} to compare the clouds.`);
