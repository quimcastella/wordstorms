import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import '@fontsource/bricolage-grotesque/700.css';
import { strToU8, zipSync, type Zippable } from 'fflate';
import { LANGUAGES, type Language } from '../core/language.ts';
import { PALETTES, resolvePalette, type CustomPalette, type PaletteName } from '../core/palettes.ts';
import type { Doc, Storm, StormOptions } from '../core/storm.ts';
import { cloudFileNames, cropStorm, stormToJson } from '../render/export.ts';
import { cloudToSvg } from '../render/svg.ts';
import { setupComparison } from './compare.ts';
import { computeStorm, pageFont, type Job } from './compute.ts';
import { docsFromCsv } from '../core/data.ts';
import { createCanvasMeasurer } from '../measure/canvas.ts';
import { drawPoster, layoutPoster, posterToSvg, type PosterContext } from '../render/poster.ts';
import { docSize, docWords, mergeDocs, weightsDoc } from './documents.ts';
import { EXAMPLES, exampleById, loadExample, loadLayout, type Example, type ExampleData, type ExampleLook } from './examples.ts';
import { embeddedFontCss, fontById, FONTS, type CloudFont } from './fonts.ts';
import { documentsBucket, secondsBucket, track, wordsBucket } from './track.ts';
import './style.css';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const ui = {
  createPane: $('createPane'),
  backExamples: $<HTMLAnchorElement>('backExamples'),
  explain: $('explain'),
  aboutExample: $<HTMLDetailsElement>('aboutExample'),
  tweak: $<HTMLAnchorElement>('tweak'),
  dlMenu: $<HTMLDetailsElement>('dlMenu'),
  dlCsv: $<HTMLButtonElement>('dlCsv'),
  source: $('source'),
  sampleCsv: $<HTMLButtonElement>('sampleCsv'),
  gallery: $('gallery'),
  galleryGrid: $('galleryGrid'),
  workspace: $('workspace'),
  posterDialog: $<HTMLDialogElement>('posterDialog'),
  posterForm: $<HTMLFormElement>('posterForm'),
  posterTitle: $<HTMLInputElement>('posterTitle'),
  posterSubtitle: $<HTMLTextAreaElement>('posterSubtitle'),
  posterFootnote: $<HTMLTextAreaElement>('posterFootnote'),
  drop: $<HTMLLabelElement>('drop'),
  files: $<HTMLInputElement>('files'),
  browse: $<HTMLButtonElement>('browse'),
  clear: $<HTMLButtonElement>('clear'),
  paste: $<HTMLDetailsElement>('paste'),
  pasteName: $<HTMLInputElement>('pasteName'),
  pasteText: $<HTMLTextAreaElement>('pasteText'),
  pasteAdd: $<HTMLButtonElement>('pasteAdd'),
  pasteOpen: $<HTMLButtonElement>('pasteOpen'),
  language: $<HTMLSelectElement>('language'),
  languageHint: $('languageHint'),
  doclist: $<HTMLUListElement>('doclist'),
  words: $<HTMLInputElement>('words'),
  wordsOut: $<HTMLOutputElement>('wordsOut'),
  distinct: $<HTMLInputElement>('distinct'),
  distinctOut: $<HTMLOutputElement>('distinctOut'),
  contrast: $<HTMLInputElement>('contrast'),
  contrastOut: $<HTMLOutputElement>('contrastOut'),
  markhint: $('markhint'),
  vertical: $<HTMLInputElement>('vertical'),
  verticalOut: $<HTMLOutputElement>('verticalOut'),
  fade: $<HTMLInputElement>('fade'),
  fadeRow: $('fadeRow'),
  fonts: $<HTMLFieldSetElement>('fonts'),
  palettes: $<HTMLFieldSetElement>('palettes'),
  stop: $<HTMLInputElement>('stop'),
  aspect: $<HTMLSelectElement>('aspect'),
  seed: $<HTMLInputElement>('seed'),
  regen: $<HTMLButtonElement>('regen'),
  toolbar: $('toolbar'),
  title: $('title'),
  blurb: $('blurb'),
  findings: $('findings'),
  status: $('status'),
  focus: $('focus'),
  unpin: $<HTMLButtonElement>('unpin'),
  grid: $('grid'),
  legend: $('legend'),
  colorhint: $('colorhint'),
  dlPoster: $<HTMLButtonElement>('dlPoster'),
  showSwitch: $('showSwitch'),
  modehint: $('modehint'),
  posterView: $('posterView'),
  empty: $('empty'),
  dlSvg: $<HTMLButtonElement>('dlSvg'),
  dlPng: $<HTMLButtonElement>('dlPng'),
  dlJson: $<HTMLButtonElement>('dlJson'),
  copyCite: $<HTMLButtonElement>('copyCite'),
};

const COLOR_HINTS = {
  random: 'Each word gets a color from the palette.',
  category: 'Words take their category’s color, from the category column of your .csv file.',
  peak: 'Words take the color of the cloud they are most prominent in, from the first cloud to the last. Suits clouds in an order, like years.',
};

const MODE_HINTS = {
  coordinated: 'Shared words have the same place, color and angle in every cloud.',
  independent: 'Each cloud is made on its own, like a regular word cloud.',
};
/** In fourteenths, so the original's 2 in 7 is a stop. */
const VERTICAL_STEPS = 14;
const MARK_LABELS = { none: 'None', weight: 'Weight', warmth: 'Warm/cool' };
const MARK_HINTS = {
  none: 'Each word gets a random color from the palette, like in the original.',
  weight: 'Words in only one cloud are drawn thin, and words in several stay bold.',
  warmth: 'Shared words get warm colors and the rest get cool ones.',
};
const LANGUAGE_HINTS: Record<Language, string> = {
  english: 'Leaves out common English words like “the”, “and” and “said”.',
  spanish: 'Leaves out common Spanish words like “de”, “que” and “los”.',
  catalan: 'Leaves out common Catalan words, and splits l’, d’ and pronouns like -ho off the words they’re attached to.',
  none: 'Every word counts, including “the” and single letters. List words to leave out below.',
};
const FOCUS_HINT = 'Hover over a word to find it in the other clouds, or click to pin it.';
const LEGEND_HINT = ' Pick a color in the legend to see its words.';
const focusHint = () =>
  (selected('mode') === 'independent' ? `${MODE_HINTS.independent} ${FOCUS_HINT}` : FOCUS_HINT) + (storm?.legend.length ? LEGEND_HINT : '');
/** On an example with poster text: its clouds, or its poster, drawn from the same storm. */
const showingPoster = () => view === 'examples' && !ui.showSwitch.hidden && selected('show') === 'poster';
/** Word storm or separate clouds, under Make your own (Look). */
const stormMode = () => selected('mode') as StormOptions['mode'];
const DEFAULT_EXAMPLE = EXAMPLES[0];

type View = 'examples' | 'create';

let view: View = 'examples';
/** The example shown on its page (named on <html data-example>). */
let example: Example = exampleById(document.documentElement.dataset.example ?? null) ?? DEFAULT_EXAMPLE;
/** The documents being laid out: the example's, or yours under Make your own. */
let docs: Doc[] = [];
/** Word → category and category → color from a table's columns, for coloring by category. */
let categories: Record<string, string> = {};
let categoryColors: Record<string, string> = {};
/** The example shown, as loaded (with its table, for downloading). */
let exampleData: ExampleData | null = null;
/** A look's own palette, offered as the "custom" choice among the palettes. */
let customPalette: CustomPalette | null = null;
/** Room around words, from a look; the panel has no control for it. */
let wordPadding = 0;
/** A look's exact share of vertical words, kept until the slider moves (it goes in fourteenths). */
let exactVertical: { shown: string; share: number } | null = null;
/** The example Make your own started from (its documents and hidden ignore list), until you add your own files. */
let createFrom: Example | null = null;
let storm: Storm | null = null;
let stormFont: CloudFont = FONTS[0];
let current: Job | null = null;
let job = 0;
let rerunTimer = 0;
let pinned: Focus | null = null;
/** The documents of the last storm tracked as made, so changing a setting doesn't count as a new one. */
let trackedDocs: Doc[] | null = null;
/**
 * The example's own layout (loadLayout), shown instead of laying it out again while its documents,
 * font and options are as it came: New layout, any setting or your own files lay it out live.
 */
let stored: { docs: Doc[]; font: string; options: string; storm: Storm } | null = null;
const optionsKey = () => JSON.stringify(readOptions());

// ---------- Pickers ----------

function buildPickers() {
  for (const f of FONTS) {
    pageFont(f, false).catch(() => {});
  }
  ui.fonts.append(
    ...FONTS.map((f, i) => {
      const label = document.createElement('label');
      label.className = 'font-option';
      label.innerHTML =
        `<input type="radio" name="font" value="${f.id}"${i === 0 ? ' checked' : ''} />` +
        `<span class="sample">Storm</span><span class="name"></span>`;
      label.title = f.note;
      const sample = label.querySelector<HTMLElement>('.sample')!;
      sample.style.fontFamily = f.spec.family;
      sample.style.fontWeight = String(f.spec.weight ?? 400);
      label.querySelector('.name')!.textContent = f.label;
      return label;
    }),
  );
  ui.palettes.append(
    ...(Object.entries(PALETTES) as [PaletteName, (typeof PALETTES)[PaletteName]][]).map(([id, p], i) => {
      const label = document.createElement('label');
      label.className = 'palette-option';
      const colors = p.colors.length ? p.colors.slice(0, 6) : ['#3a7bd5', '#d53a9d', '#3ad57b', '#d5a03a', '#7b3ad5', '#d5553a'];
      label.innerHTML =
        `<input type="radio" name="palette" value="${id}"${i === 0 ? ' checked' : ''} />` +
        `<span class="swatch" style="background:${p.background}">` +
        colors.map((c) => `<i style="background:${c}"></i>`).join('') +
        `</span><span class="name">${p.label}</span>`;
      return label;
    }),
  );
  const custom = document.createElement('label');
  custom.className = 'palette-option';
  custom.id = 'customPalette';
  custom.hidden = true;
  custom.innerHTML = '<input type="radio" name="palette" value="custom" /><span class="swatch"></span><span class="name"></span>';
  // Before the others, so a look's own colors show without expanding the list.
  ui.palettes.querySelector('legend')!.after(custom);
  expandable(ui.palettes, 'palette-option', 'colors');
  expandable(ui.fonts, 'font-option', 'fonts');
}

/** How many choices a picker shows until it's expanded: two rows. */
const PICKER_ROWS = 6;

/** Shows a picker's first choices (and the one chosen), with a button for the rest. */
function expandable(fieldset: HTMLFieldSetElement, optionClass: string, what: string) {
  const options = [...fieldset.querySelectorAll<HTMLElement>(`.${optionClass}:not(#customPalette)`)];
  const extra = options.slice(PICKER_ROWS);
  if (!extra.length) return;
  for (const o of extra) o.classList.add('extra');
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'linkish muted show-more';
  const set = (open: boolean) => {
    fieldset.classList.toggle('open', open);
    button.setAttribute('aria-expanded', String(open));
    button.textContent = open ? `Fewer ${what}` : `${extra.length} more ${what}`;
  };
  button.addEventListener('click', () => set(!fieldset.classList.contains('open')));
  set(false);
  fieldset.append(button);
}

/** Offers a look's own palette among the palettes (or hides it, for null). */
function setCustomPalette(p: CustomPalette | null) {
  customPalette = p;
  const label = $('customPalette');
  label.hidden = !p;
  if (!p) {
    if (selected('palette') === 'custom') document.querySelector<HTMLInputElement>('input[name=palette]:not([value=custom])')!.checked = true;
    return;
  }
  const swatch = label.querySelector<HTMLElement>('.swatch')!;
  swatch.style.background = p.background;
  swatch.replaceChildren(
    ...p.colors.slice(0, 6).map((c) => {
      const i = document.createElement('i');
      i.style.background = c;
      return i;
    }),
  );
  label.querySelector('.name')!.textContent = p.label ?? 'Custom';
}

const paletteLabel = (p: PaletteName | CustomPalette) => (typeof p === 'string' ? PALETTES[p].label : (p.label ?? 'Custom'));

const selected = (name: string) => (document.querySelector(`input[name=${name}]:checked`) as HTMLInputElement).value;

// ---------- Views ----------

/** The settings controls under Make your own (not the file input). */
const controlEls = () =>
  [...ui.createPane.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input, select')].filter(
    (el) => el !== ui.files && !ui.paste.contains(el),
  );

/** Which page this is: the front page, an example's page or Make your own (marked on <html> by the build and the dev server). */
type Page = 'home' | 'example' | 'create';
const page = (document.documentElement.dataset.page ?? 'home') as Page;
/** The site's root, from this page: example pages are two folders down, Make your own one. */
const siteRoot = new URL(document.documentElement.dataset.root ?? './', location.href);
const exampleUrl = (ex: Example) => new URL(`examples/${ex.id}/`, siteRoot).href;
function createUrl(from?: Example | null): string {
  const url = new URL('create/', siteRoot);
  if (from) url.searchParams.set('from', from.id);
  return url.href;
}

/** Sets the page up for looking at an example, or for making your own. */
function setView(next: View) {
  view = next;
  // The settings panel only shows under Make your own (see style.css).
  document.body.dataset.view = next;
  ui.backExamples.hidden = next !== 'create';
  ui.tweak.hidden = next !== 'examples';
  ui.aboutExample.hidden = next !== 'examples';
}

async function showExample(ex: Example) {
  example = ex;
  ui.tweak.href = createUrl(ex);
  applyLook(ex.look);
  explainLook(ex.look);
  showSource(ex);
  storm = null;
  docs = [];
  exampleData = null;
  categories = categoryColors = {};
  renderSkeleton(ex.docs.length);
  showHeading();
  setStatus('Loading example…', 'busy');
  try {
    const [loaded, layout] = await Promise.all([loadExample(ex), loadLayout(ex)]);
    exampleData = loaded;
    ({ docs, categories, categoryColors } = loaded);
    stored = layout && { docs, font: ex.look.font, options: optionsKey(), storm: layout };
    docsChanged();
  } catch (err) {
    track('Error', { kind: 'example' });
    setStatus(`Couldn’t load the example: ${err instanceof Error ? err.message : String(err)}`, 'error');
  }
}

/** Make your own, started from an example (create/?from=<id>): its documents and look, to change or replace. */
async function startFromExample(ex: Example) {
  createFrom = ex;
  ui.backExamples.href = exampleUrl(ex);
  ui.backExamples.textContent = `← ${ex.title}`;
  applyLook(ex.look);
  showHeading();
  renderSkeleton(ex.docs.length);
  setStatus('Loading example…', 'busy');
  try {
    const [loaded, layout] = await Promise.all([loadExample(ex), loadLayout(ex)]);
    ({ docs, categories, categoryColors } = loaded);
    stored = layout && { docs, font: ex.look.font, options: optionsKey(), storm: layout };
    syncControls();
    docsChanged();
  } catch (err) {
    track('Error', { kind: 'example' });
    setStatus(`Couldn’t load the example: ${err instanceof Error ? err.message : String(err)}`, 'error');
  }
}

/** Sets the panel's controls to an example's look. */
function applyLook({ font, language, options: o }: ExampleLook) {
  const check = (name: string, value: string) => {
    const input = document.querySelector<HTMLInputElement>(`input[name=${name}][value="${value}"]`);
    if (input) input.checked = true;
  };
  check('font', font);
  if (typeof o.palette === 'string') {
    setCustomPalette(null);
    check('palette', o.palette);
  } else {
    setCustomPalette(o.palette);
    check('palette', 'custom');
  }
  check('markShared', o.markShared);
  check('colorBy', o.colorBy ?? 'random');
  ui.words.value = String(o.maxWords);
  ui.distinct.value = String(Math.round(o.distinctiveness * 100));
  ui.contrast.value = String(Math.round(o.sizeExponent * 100));
  ui.vertical.value = String(Math.round(o.verticalShare * VERTICAL_STEPS));
  exactVertical = { shown: ui.vertical.value, share: o.verticalShare };
  // A cloud size the menu doesn't have is added to it, for this look.
  ui.aspect.querySelectorAll('option[data-look]').forEach((op) => op.remove());
  const size = `${o.width}x${o.height}`;
  if (![...ui.aspect.options].some((op) => op.value === size)) {
    const op = new Option(`This example’s (${o.width}×${o.height})`, size);
    op.dataset.look = '';
    ui.aspect.add(op);
  }
  ui.aspect.value = size;
  ui.seed.value = String(o.seed);
  ui.stop.value = '';
  ui.language.value = language ?? 'english';
  ui.fade.checked = false;
  wordPadding = o.wordPadding ?? 0;
  syncControls();
}

const sizeLabel = (c: number) => (c < 100 ? 'Gentle' : c === 100 ? 'Original' : 'Dramatic');
const verticalLabel = (v: number) => (v === 0 ? 'None' : v === VERTICAL_STEPS ? 'All' : `${Math.round((100 * v) / VERTICAL_STEPS)}%`);
const shareLabel = (share: number) => (share === 0 ? 'None' : share === 1 ? 'All' : `${Math.round(100 * share)}%`);
const COLOR_LABELS = { random: 'Palette', category: 'Category', peak: 'Peak cloud' };

/** Spells out an example's settings and what each one does. */
function explainLook({ font, options: o }: ExampleLook) {
  const d = Math.round(o.distinctiveness * 100);
  const f = fontById(font);
  const shape = [...ui.aspect.options].find((op) => op.value === `${o.width}x${o.height}`)?.text ?? `${o.width}×${o.height}`;
  const colorBy = o.colorBy ?? 'random';
  const rows: [string, string, string][] = [
    ['Words per cloud', String(o.maxWords), 'How many words to draw from each document. Common words like “the” are left out.'],
    [
      'Favor distinctive words',
      d === 0 ? 'Off' : `${d}%`,
      d === 0
        ? 'Words are sized by how often they appear.'
        : 'Gives a boost to words a document uses more than the others do. Turn it up to see names and topics, down to see the vocabulary they share.',
    ],
    ['Shared words', MARK_LABELS[o.markShared], MARK_HINTS[o.markShared]],
    ['Color words by', COLOR_LABELS[colorBy], colorBy === 'category' ? 'Each word takes its category’s color, from the table’s category and color columns.' : COLOR_HINTS[colorBy]],
    ['Colors', paletteLabel(o.palette), typeof o.palette === 'string' ? 'A shared word has the same color in every cloud.' : 'This example’s own background and colors.'],
    ['Font', f.label, f.note + '.'],
    ['Size differences', sizeLabel(Math.round(o.sizeExponent * 100)), 'How much bigger the most frequent words get.'],
    ['Vertical words', shareLabel(o.verticalShare), 'How many words are turned sideways. A few help the clouds pack tighter.'],
    ['Cloud shape', shape, ''],
    ['Layout number (seed)', String(o.seed), 'Picks one of many possible layouts. The same number always gives the same one.'],
  ];
  ui.explain.replaceChildren(
    ...rows.map(([term, value, note]) => {
      const dt = document.createElement('dt');
      dt.textContent = term;
      const dd = document.createElement('dd');
      const strong = document.createElement('strong');
      strong.textContent = value;
      dd.append(strong);
      if (note) {
        const span = document.createElement('span');
        span.textContent = note;
        dd.append(span);
      }
      const row = document.createElement('div');
      row.append(dt, dd);
      return row;
    }),
  );
}

/** Where the example comes from, and the table to download if it has one. */
function showSource(ex: Example) {
  ui.dlCsv.hidden = ex.kind !== 'table';
  const a = document.createElement('a');
  a.href = ex.source.url;
  a.rel = 'noopener';
  a.textContent = ex.source.text;
  ui.source.replaceChildren(ex.kind === 'table' ? 'Data: ' : 'Texts: ', a, ` (${ex.source.license})`);
}

/** A gallery card: a picture of the storm, how many clouds, and what it shows off. A link to the example's page. */
function galleryCard(ex: Example): HTMLAnchorElement {
  const b = document.createElement('a');
  b.className = 'gcard';
  b.href = exampleUrl(ex);
  b.dataset.kind = ex.kind;
  if (page === 'example' && ex === example) b.setAttribute('aria-current', 'page');
  const background = resolvePalette(ex.look.options.palette).background;
  b.innerHTML =
    `<span class="thumb"><img alt="" loading="lazy" decoding="async" width="960" height="480" /></span>` +
    `<span class="gcard-body"><span class="tag"></span><strong></strong><span class="tagline"></span></span>`;
  b.querySelector<HTMLElement>('.thumb')!.style.background = background;
  // Drawn at the sizes cards show them, so the browser doesn't shrink the text (see render-examples.ts).
  const img = b.querySelector<HTMLImageElement>('img')!;
  img.sizes = '(max-width: 860px) min(72vw, 280px), (max-width: 1100px) 33vw, min(25vw, 420px)';
  img.srcset = `${new URL(`gallery/${ex.id}-480.webp`, siteRoot).href} 480w, ${new URL(`gallery/${ex.id}.webp`, siteRoot).href} 960w`;
  img.src = new URL(`gallery/${ex.id}.webp`, siteRoot).href;
  b.querySelector('.tag')!.textContent = `${ex.docs.length} clouds`;
  b.querySelector('strong')!.textContent = ex.title;
  b.querySelector('.tagline')!.textContent = ex.tagline;
  return b;
}

/** The card that opens Make your own, at the end of the texts. */
function createCard(): HTMLAnchorElement {
  const b = document.createElement('a');
  b.className = 'gcard gcard-create';
  b.href = createUrl();
  b.innerHTML =
    `<span class="thumb"><span class="plus" aria-hidden="true">+</span><span>Your text files or a .csv</span></span>` +
    `<span class="gcard-body"><span class="tag">Make your own</span><strong>Your own documents</strong>` +
    `<span class="tagline">Runs in your browser; nothing is uploaded</span></span>`;
  return b;
}

/** The gallery in two groups: texts (and making your own), and tables of results. */
function buildExampleLists() {
  const group = (kind: Example['kind'], title: string, ...extra: HTMLElement[]) => {
    const g = document.createElement('div');
    g.className = 'gallery-group';
    const h = document.createElement('h3');
    h.textContent = title;
    g.append(h, ...EXAMPLES.filter((e) => e.kind === kind).map(galleryCard), ...extra);
    return g;
  };
  ui.galleryGrid.replaceChildren(group('text', 'Texts side by side', ...(page === 'home' ? [createCard()] : [])), group('table', 'Surveys and data'));
}

// ---------- Documents ----------

const isCsv = (f: File) => /\.(csv|tsv)$/i.test(f.name) || f.type === 'text/csv';
const isJson = (f: File) => /\.json$/i.test(f.name) || f.type === 'application/json';
const isText = (f: File) => /\.(txt|md|text)$/i.test(f.name) || f.type.startsWith('text/');
const baseName = (f: File) => f.name.replace(/\.[^.]+$/, '');

async function addFiles(list: FileList | File[], source: 'files' | 'drop') {
  const files = [...list].filter((f) => isCsv(f) || isJson(f) || isText(f));
  if (!files.length) {
    track('Error', { kind: 'not-text' });
    setStatus('Those don’t look like text files. Use .txt files, one per document, or one .csv with a row per word.', 'error');
    return;
  }
  try {
    const csv = files.filter(isCsv);
    if (csv.length) {
      // A table is a whole storm, in its own order: it replaces the documents.
      if (files.length > 1) throw new Error('Add a .csv file on its own: it holds every cloud.');
      const table = docsFromCsv(await csv[0].text());
      track('Documents Add', { source, documents: documentsBucket(table.docs.length) });
      addDocs(table.docs, table);
      return;
    }
    track('Documents Add', { source, documents: documentsBucket(files.length) });
    addDocs(
      await Promise.all(
        files.map(async (f): Promise<Doc> => (isJson(f) ? weightsDoc(baseName(f), await f.text()) : { name: baseName(f), text: await f.text() })),
      ),
    );
  } catch (err) {
    track('Error', { kind: 'not-text' });
    setStatus(err instanceof Error ? err.message : String(err), 'error');
  }
}

/** Adds pasted text as a document, named by the user or "Text n". */
function addPasted() {
  const text = ui.pasteText.value;
  if (!text.trim()) {
    setStatus('Paste some text first.', 'error');
    ui.pasteText.focus();
    return;
  }
  const taken = new Set((createFrom ? [] : docs).map((d) => d.name));
  let name = ui.pasteName.value.trim();
  if (!name) for (let n = taken.size + 1; !name || taken.has(name); n++) name = `Text ${n}`;
  track('Documents Add', { source: 'paste', documents: '1' });
  addDocs([{ name, text }]);
  ui.pasteName.value = '';
  ui.pasteText.value = '';
  ui.pasteText.focus();
}

/**
 * Adds documents under Make your own; see mergeDocs for documents that share a name. A table's
 * documents replace the others instead, keep the table's order and bring its categories.
 */
function addDocs(added: Doc[], table?: { categories: Record<string, string>; categoryColors: Record<string, string> }) {
  // Your own files replace an example's documents rather than mixing with them.
  docs = table ? added : mergeDocs(createFrom ? [] : docs, added);
  if (table) {
    categories = table.categories;
    categoryColors = table.categoryColors;
  } else if (createFrom) {
    // Your files replace the example's, and its categories with them.
    categories = categoryColors = {};
  }
  // A table with categories is colored by them, and words without categories by the palette.
  const by = Object.keys(categories).length ? (table ? 'category' : selected('colorBy')) : selected('colorBy') === 'category' ? 'random' : selected('colorBy');
  document.querySelector<HTMLInputElement>(`input[name=colorBy][value="${by}"]`)!.checked = true;
  createFrom = null;
  syncControls();
  docsChanged();
}

function showHeading() {
  if (view === 'examples') {
    ui.title.textContent = example.title;
    ui.blurb.textContent = example.blurb;
    ui.findings.textContent = example.findings ?? '';
  } else {
    ui.title.textContent = docs.length === 0 ? '' : createFrom ? createFrom.title : 'Your documents';
    ui.blurb.textContent = createFrom && docs.length ? 'Change any setting you like, or drop in your own files to replace these.' : '';
    ui.findings.textContent = '';
  }
}

function docsChanged() {
  ui.doclist.replaceChildren(
    ...docs.map((d) => {
      const li = document.createElement('li');
      const name = document.createElement('span');
      name.textContent = d.name;
      const size = document.createElement('small');
      size.textContent = docSize(d);
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.innerHTML = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 4l8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>';
      remove.title = `Remove ${d.name}`;
      remove.setAttribute('aria-label', `Remove ${d.name}`);
      remove.onclick = () => {
        docs = docs.filter((x) => x !== d);
        docsChanged();
      };
      li.append(name, size, remove);
      return li;
    }),
  );
  ui.clear.hidden = docs.length < 2;
  if (!docs.length) categories = categoryColors = {};
  showHeading();
  run();
}

// ---------- Options ----------

function readOptions(): Partial<StormOptions> {
  const mode = stormMode();
  const [width, height] = ui.aspect.value.split('x').map(Number);
  const hidden = view === 'examples' ? example.look.ignore : (createFrom?.look.ignore ?? []);
  const colorBy = selected('colorBy') as StormOptions['colorBy'];
  const palette = selected('palette');
  return {
    mode,
    maxWords: Number(ui.words.value),
    distinctiveness: Number(ui.distinct.value) / 100,
    sizeExponent: Number(ui.contrast.value) / 100,
    verticalShare: exactVertical?.shown === ui.vertical.value ? exactVertical.share : Number(ui.vertical.value) / VERTICAL_STEPS,
    // Warm/cool picks colors itself, so it gives way to coloring by category or peak.
    markShared: colorBy !== 'random' && selected('markShared') === 'warmth' ? 'none' : (selected('markShared') as StormOptions['markShared']),
    fadeCommonWords: ui.fade.checked,
    palette: palette === 'custom' && customPalette ? customPalette : (palette as PaletteName),
    colorBy,
    ...(colorBy === 'category' ? { categories, categoryColors } : {}),
    wordPadding,
    // An example's own ignore list applies too, without filling the field.
    extraStopwords: [...ui.stop.value.split(/[\s,;]+/).filter(Boolean), ...hidden],
    width,
    height,
    seed: Number(ui.seed.value) || 0,
    ...LANGUAGES[ui.language.value as Language],
  };
}

function syncControls() {
  const mode = stormMode();
  ui.fadeRow.hidden = mode !== 'coordinated';
  ui.wordsOut.textContent = ui.words.value;
  ui.modehint.textContent = MODE_HINTS[mode];
  const mark = selected('markShared') as StormOptions['markShared'];
  const font = fontById(selected('font'));
  ui.markhint.textContent =
    mark === 'weight' && !font.spec.lightWeight
      ? `${font.label} only has one weight, so this won’t change anything. Try another font.`
      : MARK_HINTS[mark];
  const d = Number(ui.distinct.value);
  ui.distinctOut.textContent = d === 0 ? 'Off' : `${d}%`;
  ui.contrastOut.textContent = sizeLabel(Number(ui.contrast.value));
  ui.verticalOut.textContent =
    exactVertical?.shown === ui.vertical.value ? shareLabel(exactVertical.share) : verticalLabel(Number(ui.vertical.value));
  ui.languageHint.textContent = LANGUAGE_HINTS[ui.language.value as Language];
  const colorBy = selected('colorBy') as StormOptions['colorBy'];
  const hasCategories = Object.keys(categories).length > 0;
  ui.colorhint.textContent =
    colorBy === 'category' && !hasCategories
      ? 'Add a .csv file with a category column to color words by category.'
      : colorBy !== 'random' && mark === 'warmth'
        ? `${COLOR_HINTS[colorBy]} Warm/cool is off while words are colored this way.`
        : COLOR_HINTS[colorBy];
  if (!ui.focus.classList.contains('active')) ui.focus.textContent = focusHint();
}

function optionsChanged() {
  syncControls();
  clearTimeout(rerunTimer);
  rerunTimer = window.setTimeout(run, 150);
}

// ---------- Running ----------

function run() {
  current?.cancel();
  current = null;
  const id = ++job;
  if (docs.length === 0) {
    storm = null;
    render();
    setStatus('');
    return;
  }
  const font = fontById(selected('font'));
  if (stored && docs === stored.docs && font.id === stored.font && optionsKey() === stored.options) {
    const s = stored.storm;
    setStatus('Drawing…', 'busy');
    Promise.all([pageFont(font, false), pageFont(font, true)])
      .catch(() => {})
      .then(() => {
        if (id !== job) return;
        storm = s;
        stormFont = font;
        ui.grid.removeAttribute('aria-busy');
        render();
        setStatus(summary(s, s.stats.millis));
      });
    return;
  }
  const started = performance.now();
  setStatus(`Building ${docs.length} cloud${docs.length === 1 ? '' : 's'}…`, 'busy');
  if (!storm) renderSkeleton(docs.length);
  ui.grid.setAttribute('aria-busy', 'true');
  current = computeStorm(docs, readOptions(), font, (message) => {
    if (id === job) setStatus(`${message}…`, 'busy');
  });
  current.promise.then(
    (s) => {
      if (id !== job) return;
      storm = s;
      stormFont = font;
      ui.grid.removeAttribute('aria-busy');
      render();
      const ms = performance.now() - started;
      setStatus(summary(s, ms));
      if (view === 'create' && docs !== trackedDocs) {
        trackedDocs = docs;
        track('Storm Made', {
          from: createFrom?.id ?? 'own',
          documents: documentsBucket(docs.length),
          words: wordsBucket(docs.reduce((n, d) => n + docWords(d), 0)),
          language: ui.language.value,
          mode: stormMode(),
          seconds: secondsBucket(ms),
        });
      }
    },
    (err) => {
      if (id !== job) return;
      ui.grid.removeAttribute('aria-busy');
      track('Error', { kind: 'storm' });
      setStatus(`Something went wrong: ${err instanceof Error ? err.message : String(err)}`, 'error');
    },
  );
}

function summary(s: Storm, ms: number): string {
  const shared = new Set(s.clouds.flatMap((c) => c.words.filter((w) => w.cloudCount > 1).map((w) => w.text))).size;
  const skipped = s.clouds.reduce((n, c) => n + c.skipped.length, 0);
  const parts = [
    `${s.clouds.length} cloud${s.clouds.length === 1 ? '' : 's'}`,
    `${shared} shared word${shared === 1 ? '' : 's'}`,
    `built in ${(ms / 1000).toFixed(1)} s`,
  ];
  if (skipped) parts.push(`${skipped} word${skipped === 1 ? '' : 's'} didn’t fit`);
  if (!s.stats.forceConverged) parts.push('the layout didn’t settle, so shared words line up less well: try another layout number');
  if (s.clouds.length === 1) parts.push('add more documents to compare them');
  return parts.join(' · ');
}

function setStatus(text: string, kind: 'info' | 'busy' | 'error' = 'info') {
  ui.status.textContent = text;
  ui.status.dataset.kind = kind;
}

// ---------- Rendering ----------

/**
 * Most clouds per row: four make a 2×2 square, up to six go three to a row, and more go in two
 * rows of up to six (the baby names: girls above, boys below), so they fit on a screen. The CSS
 * drops columns on narrow screens.
 */
function setColumns(n: number) {
  const cols = n === 4 ? 2 : n <= 6 ? Math.max(1, Math.min(n, 3)) : Math.min(6, Math.ceil(n / 2));
  ui.grid.style.setProperty('--cols', String(cols));
  // Six to a row need narrower clouds to fit a laptop's width.
  ui.grid.style.setProperty('--min-col', cols >= 6 ? '200px' : '260px');
  // For fitting every row on the screen (see .grid on example pages).
  ui.grid.style.setProperty('--rows', String(Math.ceil(n / cols)));
}

function renderSkeleton(n: number) {
  ui.empty.hidden = true;
  ui.toolbar.hidden = false;
  ui.dlMenu.hidden = true;
  const [w, h] = ui.aspect.value.split('x');
  ui.grid.style.setProperty('--aspect', `${w} / ${h}`);
  setColumns(n);
  ui.grid.innerHTML = Array.from(
    { length: n },
    () => '<figure class="cloud skeleton"><div class="art"></div><figcaption><span></span></figcaption></figure>',
  ).join('');
}

function render() {
  const nothing = view === 'create' && docs.length === 0;
  const poster = showingPoster();
  ui.empty.hidden = !nothing;
  ui.toolbar.hidden = nothing;
  ui.dlMenu.hidden = !storm;
  ui.regen.hidden = false;
  document.getElementById('focusbar')!.hidden = nothing;
  ui.grid.hidden = poster;
  ui.posterView.hidden = !poster;
  if (poster) ui.legend.hidden = true;
  if (storm && poster) {
    renderPoster(storm);
    return;
  }
  if (!storm) {
    if (nothing) ui.grid.replaceChildren();
    ui.legend.hidden = true;
    return;
  }
  const s = storm;
  ui.grid.style.setProperty('--aspect', `${s.width} / ${s.height}`);
  ui.grid.style.setProperty('--ratio', String(s.width / s.height));
  ui.grid.style.setProperty('--cloud-bg', s.background);
  setColumns(s.clouds.length);
  ui.grid.innerHTML = s.clouds
    .map((cloud) => {
      const shared = cloud.words.filter((w) => w.cloudCount > 1).length;
      const own = cloud.words.length - shared;
      return (
        `<figure class="cloud"><div class="art">${cloudToSvg(cloud, s.width, s.height, { font: stormFont.spec })}</div>` +
        `<figcaption title="${shared} shared with other clouds, ${own} only here"><span class="cname"></span></figcaption></figure>`
      );
    })
    .join('');
  ui.grid.querySelectorAll('.cname').forEach((el, i) => (el.textContent = s.clouds[i].name));
  ui.legend.hidden = s.legend.length === 0;
  ui.legend.replaceChildren(
    ...s.legend.map((e) => {
      const item = document.createElement('button');
      item.type = 'button';
      item.dataset.legend = e.color;
      item.setAttribute('aria-pressed', 'false');
      const swatch = document.createElement('i');
      swatch.style.background = e.color;
      item.append(swatch, e.label);
      return item;
    }),
  );
  showFocus(keptFocus(s));
}

/** Poster shape for this screen: tall for phones held upright, wide otherwise. */
const tallScreen = matchMedia('(max-width: 720px)');
const posterShape = (): 'tall' | 'wide' => (tallScreen.matches ? 'tall' : 'wide');

/** The example's poster, drawn live from the storm on show (so it always matches it), as an SVG that fits the column. */
function renderPoster(s: Storm) {
  const font = stormFont.spec;
  const shape = posterShape();
  const measurer = createCanvasMeasurer((w, h) => Object.assign(document.createElement('canvas'), { width: w, height: h }), font);
  const poster = layoutPoster(s, measurer, {
    font,
    shape,
    columns: example.poster?.columns?.[shape],
    sections: example.poster?.sections,
    title: example.poster?.title ?? example.title,
    subtitle: example.poster?.subtitle,
    footnote: example.poster?.footnote,
  });
  ui.posterView.innerHTML = posterToSvg(poster, { font });
  const svg = ui.posterView.querySelector('svg')!;
  svg.setAttribute('role', 'img');
  svg.setAttribute('aria-label', `Poster: ${example.poster?.title ?? example.title}`);
  ui.posterView.dataset.shape = shape;
  ui.posterView.style.setProperty('--ratio', String(poster.width / poster.height));
  showFocus(keptFocus(s));
}
tallScreen.addEventListener('change', () => storm && showingPoster() && renderPoster(storm));

// ---------- Highlighting ----------

/** What's highlighted: a word in every cloud, or every word of a legend's color (a category, or the cloud words peak in). */
type Focus = { word: string } | { color: string };
const sameFocus = (a: Focus | null, b: Focus | null) =>
  !!a && !!b && ('word' in a ? 'word' in b && a.word === b.word : 'color' in b && a.color === b.color);

/** Where words and legends are drawn: the clouds, the poster and the legend under the clouds. */
const focusAreas = () => [ui.grid, ui.posterView, ui.legend];

const highlight = document.createElement('style');
document.head.append(highlight);

/** The pinned focus, if the storm on show still has it. */
function keptFocus(s: Storm): Focus | null {
  const p = pinned;
  if (!p) return null;
  if ('word' in p) return s.clouds.some((c) => c.words.some((w) => w.text === p.word)) ? p : null;
  return s.legend.some((e) => e.color === p.color) ? p : null;
}

function showFocus(focus: Focus | null) {
  ui.unpin.hidden = !pinned;
  const s = storm;
  if (!focus || !s) {
    highlight.textContent = '';
    for (const el of focusAreas()) el.classList.remove('focusing');
    for (const b of ui.legend.querySelectorAll('[aria-pressed]')) b.setAttribute('aria-pressed', 'false');
    ui.focus.textContent = focusHint();
    ui.focus.classList.remove('active');
    return;
  }
  for (const el of focusAreas()) el.classList.add('focusing');
  const isPinned = sameFocus(focus, pinned);
  const chip = document.createElement('strong');
  const clouds = (n: number) => (n === s.clouds.length ? 'every cloud' : n === 1 ? 'only one cloud' : `${n} of ${s.clouds.length} clouds`);
  if ('word' in focus) {
    highlight.textContent = `:is(#grid, #posterView).focusing text[data-word="${CSS.escape(focus.word)}"] { opacity: 1; }`;
    chip.textContent = focus.word;
    const n = s.clouds.filter((c) => c.words.some((w) => w.text === focus.word)).length;
    ui.focus.replaceChildren(chip, ` appears in ${clouds(n)}${isPinned ? ' · pinned' : ''}`);
  } else {
    const color = CSS.escape(focus.color);
    // The color's words, and its legend entry; the other entries fade.
    highlight.textContent =
      `:is(#grid, #posterView).focusing text[data-word][fill="${color}"] { opacity: 1; }` +
      `:is(#posterView, #legend).focusing [data-legend]:not([data-legend="${color}"]) { opacity: 0.35; }`;
    for (const b of ui.legend.querySelectorAll('[data-legend]')) b.setAttribute('aria-pressed', String(isPinned && b.getAttribute('data-legend') === focus.color));
    const entry = s.legend.find((e) => e.color === focus.color);
    const words = new Set(s.clouds.flatMap((c) => c.words.filter((w) => w.color === focus.color).map((w) => w.text)));
    const n = s.clouds.filter((c) => c.words.some((w) => w.color === focus.color)).length;
    chip.textContent = entry?.label ?? '';
    const what = s.options.colorBy === 'peak' ? ` ${words.size === 1 ? 'word is' : 'words are'} biggest in ` : '';
    ui.focus.replaceChildren(
      ...(what ? [`${words.size}${what}`, chip, isPinned ? ' · pinned' : ''] : [chip, ` has ${words.size} ${words.size === 1 ? 'word' : 'words'}, in ${clouds(n)}${isPinned ? ' · pinned' : ''}`]),
    );
  }
  ui.focus.classList.add('active');
}

/** The word or legend entry under the pointer. */
function focusAt(e: Event): Focus | null {
  const el = (e.target as Element).closest('[data-word], [data-legend]');
  if (!el) return null;
  const word = el.getAttribute('data-word');
  return word !== null ? { word } : { color: el.getAttribute('data-legend')! };
}

for (const area of focusAreas()) {
  area.addEventListener('pointerover', (e) => {
    if (!pinned) showFocus(focusAt(e));
  });
  area.addEventListener('pointerleave', () => {
    if (!pinned) showFocus(null);
  });
  area.addEventListener('click', (e) => {
    const focus = focusAt(e);
    pinned = focus && !sameFocus(focus, pinned) ? focus : null;
    if (pinned) track('word' in pinned ? 'Word Pin' : 'Legend Pin');
    showFocus(pinned ?? focus);
  });
}
ui.unpin.onclick = () => {
  pinned = null;
  showFocus(null);
};
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && pinned) ui.unpin.click();
  // R for a new layout, unless typing somewhere.
  const typing = (e.target as Element).closest('input:not([type=range]):not([type=radio]):not([type=checkbox]), select, textarea');
  if (e.key.toLowerCase() === 'r' && !typing && !e.metaKey && !e.ctrlKey && !e.altKey && !ui.toolbar.hidden) ui.regen.click();
});

// ---------- Downloads ----------

function download(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/** Downloads are named after the example they come from, if any. */
const fileBase = () => (view === 'examples' ? example.id : (createFrom?.id ?? 'wordstorm'));
const zipName = (kind: string) => `${fileBase()}-${kind}.zip`;

/** Each cloud as a standalone SVG in the shared, cropped frame, with its background and the font embedded. */
async function cloudSvgs(s: Storm): Promise<string[]> {
  const css = await embeddedFontCss(stormFont);
  const { clouds, width, height } = cropStorm(s);
  return clouds.map((c) => cloudToSvg(c, width, height, { font: stormFont.spec, css, background: s.background }));
}

async function svgToPng(svg: string, scale = 2): Promise<Uint8Array> {
  const img = new Image();
  img.src = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = img.naturalWidth * scale;
  canvas.height = img.naturalHeight * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.drawImage(img, 0, 0);
  URL.revokeObjectURL(img.src);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('Could not draw the PNG');
  return new Uint8Array(await blob.arrayBuffer());
}

function trackDownload(format: 'svg' | 'png' | 'json' | 'poster' | 'csv', s: Storm | null) {
  const from = view === 'examples' ? example.id : (createFrom?.id ?? 'own');
  track('Download', { format, from, documents: documentsBucket(s?.clouds.length ?? docs.length) });
}

async function withBusy(button: HTMLButtonElement, task: () => Promise<void>) {
  button.disabled = true;
  try {
    await task();
  } catch (err) {
    track('Error', { kind: 'download' });
    setStatus(`Download failed: ${err instanceof Error ? err.message : String(err)}`, 'error');
  } finally {
    button.disabled = false;
  }
}

ui.dlSvg.onclick = () =>
  withBusy(ui.dlSvg, async () => {
    if (!storm) return;
    const s = storm;
    const svgs = await cloudSvgs(s);
    const names = cloudFileNames(s, 'svg');
    const files: Zippable = Object.fromEntries(svgs.map((svg, i) => [names[i], strToU8(svg)]));
    download(new Blob([zipSync(files, { level: 6 })], { type: 'application/zip' }), zipName('svg'));
    trackDownload('svg', s);
  });
ui.dlPng.onclick = () =>
  withBusy(ui.dlPng, async () => {
    if (!storm) return;
    const s = storm;
    const svgs = await cloudSvgs(s);
    const names = cloudFileNames(s, 'png');
    const pngs = await Promise.all(svgs.map((svg) => svgToPng(svg)));
    // PNGs are already compressed; store them as they are.
    const files: Zippable = Object.fromEntries(pngs.map((png, i) => [names[i], [png, { level: 0 }]]));
    download(new Blob([zipSync(files)], { type: 'application/zip' }), zipName('png'));
    trackDownload('png', s);
  });
/** The example whose poster text to start from: the one on show, or the one Make your own started from. */
const posterExample = () => (view === 'examples' ? example : createFrom);

ui.dlPoster.onclick = () => {
  if (!storm) return;
  const ex = posterExample();
  ui.posterTitle.value = ex?.poster?.title ?? ui.title.textContent ?? '';
  ui.posterSubtitle.value = ex?.poster?.subtitle ?? '';
  ui.posterFootnote.value = ex?.poster?.footnote ?? '';
  // Tall for phones, wide for screens, to start with.
  const shape = matchMedia('(max-width: 720px)').matches ? 'tall' : 'wide';
  document.querySelector<HTMLInputElement>(`input[name=posterShape][value=${shape}]`)!.checked = true;
  ui.posterDialog.showModal();
};
ui.posterForm.addEventListener('submit', (e) => {
  if ((e.submitter as HTMLButtonElement | null)?.value !== 'download') return;
  withBusy(ui.dlPoster, async () => {
    if (!storm) return;
    const s = storm;
    const font = stormFont.spec;
    const shape = selected('posterShape') as 'tall' | 'wide';
    const canvas = () => document.createElement('canvas');
    const measurer = createCanvasMeasurer((w, h) => Object.assign(canvas(), { width: w, height: h }), font);
    const text = (v: string) => v.trim() || undefined;
    const poster = layoutPoster(s, measurer, {
      font,
      shape,
      columns: posterExample()?.poster?.columns?.[shape],
      sections: posterExample()?.poster?.sections,
      title: text(ui.posterTitle.value),
      subtitle: text(ui.posterSubtitle.value),
      footnote: text(ui.posterFootnote.value),
    });
    const scale = 2;
    const c = Object.assign(canvas(), { width: Math.round(poster.width * scale), height: Math.round(poster.height * scale) });
    drawPoster(c.getContext('2d') as unknown as PosterContext, poster, font, { scale });
    const blob = await new Promise<Blob | null>((resolve) => c.toBlob(resolve, 'image/png'));
    if (!blob) throw new Error('Could not draw the poster');
    download(blob, `${fileBase()}-poster-${shape}.png`);
    trackDownload('poster', s);
  });
});
ui.dlJson.onclick = () => {
  if (!storm) return;
  download(
    new Blob([stormToJson(storm, { font: { id: stormFont.id, ...stormFont.spec } })], { type: 'application/json' }),
    `${fileBase()}.json`,
  );
  trackDownload('json', storm);
};

// ---------- Wiring ----------

ui.tweak.addEventListener('click', () => track('Example Tweak', { example: example.id }));
// The download menu closes once you pick something, or click elsewhere.
ui.dlMenu.addEventListener('click', (e) => {
  if ((e.target as Element).closest('.menu-list button')) ui.dlMenu.open = false;
});
document.addEventListener('click', (e) => {
  if (ui.dlMenu.open && !ui.dlMenu.contains(e.target as Node)) ui.dlMenu.open = false;
});
ui.dlCsv.onclick = () => {
  if (example.kind !== 'table' || !exampleData?.csv) return;
  download(new Blob([exampleData.csv], { type: 'text/csv' }), example.csv);
  trackDownload('csv', storm);
};
ui.sampleCsv.onclick = async () => {
  const sample = EXAMPLES.find((e) => e.kind === 'table' && e.id === 'cuisines')!;
  const { csv } = await loadExample(sample);
  if (csv && sample.kind === 'table') download(new Blob([csv], { type: 'text/csv' }), sample.csv);
};
ui.vertical.addEventListener('input', () => (exactVertical = null));
ui.browse.onclick = () => ui.files.click();
ui.pasteAdd.onclick = addPasted;
ui.pasteText.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) addPasted();
});
ui.pasteOpen.onclick = () => {
  ui.paste.open = true;
  ui.paste.scrollIntoView({ block: 'nearest' });
  ui.pasteText.focus();
};
ui.files.addEventListener('change', () => {
  if (ui.files.files) addFiles(ui.files.files, 'files');
  ui.files.value = '';
});
for (const target of [ui.drop, $('bigdrop')]) {
  for (const type of ['dragenter', 'dragover']) {
    target.addEventListener(type, (e) => {
      e.preventDefault();
      target.classList.add('over');
    });
  }
  for (const type of ['dragleave', 'drop']) {
    target.addEventListener(type, () => target.classList.remove('over'));
  }
}
// Under Make your own, dropping anywhere on the page works too.
document.addEventListener('dragover', (e) => e.preventDefault());
document.addEventListener('drop', (e) => {
  e.preventDefault();
  if (page === 'create' && e.dataTransfer?.files.length) addFiles(e.dataTransfer.files, 'drop');
});
// Your own files only live in this page, so ask before leaving it with them.
window.addEventListener('beforeunload', (e) => {
  if (page === 'create' && docs.length && !createFrom) e.preventDefault();
});

ui.clear.onclick = () => {
  docs = [];
  createFrom = null;
  docsChanged();
};
ui.regen.onclick = () => {
  track('Setting Change', { setting: 'new-layout' });
  ui.seed.value = String(Math.floor(Math.random() * 1e6));
  clearTimeout(rerunTimer);
  run();
};
for (const el of [ui.words, ui.distinct, ui.contrast, ui.vertical, ui.fade, ui.stop, ui.language, ui.aspect, ui.seed]) {
  el.addEventListener(el === ui.stop ? 'change' : 'input', optionsChanged);
}
const BIBTEX = `@inproceedings{castella2014wordstorms,
  title     = {Word Storms: Multiples of Word Clouds for Visual Comparison of Documents},
  author    = {Castella, Quim and Sutton, Charles},
  booktitle = {Proceedings of the 23rd International Conference on World Wide Web (WWW)},
  year      = {2014},
  note      = {arXiv:1301.0503}
}`;

ui.copyCite.onclick = async () => {
  await navigator.clipboard.writeText(BIBTEX);
  track('Copy BibTeX');
  ui.copyCite.textContent = 'Copied';
  setTimeout(() => (ui.copyCite.textContent = 'Copy BibTeX'), 1500);
};

buildPickers();
buildExampleLists();
document
  .querySelectorAll('input[name=font], input[name=palette], input[name=markShared], input[name=colorBy]')
  .forEach((r) => r.addEventListener('change', optionsChanged));
document.querySelectorAll('input[name=mode]').forEach((r) => r.addEventListener('change', optionsChanged));
// Poster or clouds: the same storm, drawn another way. The poster comes first; #clouds links to the clouds.
document.querySelectorAll('input[name=show]').forEach((r) =>
  r.addEventListener('change', () => {
    history.replaceState(null, '', showingPoster() ? location.pathname + location.search : '#clouds');
    render();
  }),
);
// Which settings people change, on release for sliders. The ignore list and layout number send only their name.
const NAMED_CHOICES = new Set(['mode', 'font', 'palette', 'markShared', 'colorBy', 'language', 'aspect']);
for (const el of controlEls()) {
  el.addEventListener('change', () => {
    const setting = el.name || el.id;
    track('Setting Change', NAMED_CHOICES.has(setting) ? { setting, value: el.value } : { setting });
  });
}
// Links off the site (GitHub, the paper, npm), by middle click too.
for (const type of ['click', 'auxclick']) {
  document.addEventListener(type, (e) => {
    const a = (e.target as Element).closest?.('a[href]') as HTMLAnchorElement | null;
    if (a && a.host !== location.host && (e as MouseEvent).button <= 1) track('Outbound Link: Click', { url: a.href });
  });
}

// Links between pages are written relative to the site's root; make them so from this page too.
for (const a of document.querySelectorAll<HTMLAnchorElement>('a[href^="./"]')) a.href = new URL(a.getAttribute('href')!, siteRoot).href;

syncControls();
if (page === 'home') {
  // Older links: ?example=<id> and #create have their own pages now.
  const old = exampleById(new URLSearchParams(location.search).get('example'));
  if (old) location.replace(exampleUrl(old));
  else if (location.hash === '#create') location.replace(createUrl());
  window.addEventListener('hashchange', () => location.hash === '#create' && location.replace(createUrl()));
  setupComparison($('cmpStorm'), $('cmpSeparate'), $('cmpStatus'), $('cmpBenefits'));
} else if (page === 'example') {
  setView('examples');
  // An example opens on its poster (#clouds on its clouds); one without poster text shows only clouds.
  ui.showSwitch.hidden = !example.poster;
  if (location.hash === '#clouds') $<HTMLInputElement>('show-c').checked = true;
  // More examples to look at, under this one.
  ui.workspace.after(ui.gallery);
  ui.gallery.querySelector('h2')!.textContent = 'More examples';
  showExample(example);
  track('Example View', { example: example.id, how: 'landed' });
} else {
  setView('create');
  const from = exampleById(new URLSearchParams(location.search).get('from'));
  if (from) startFromExample(from);
  else docsChanged();
}
