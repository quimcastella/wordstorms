import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EXAMPLES, exampleOptions } from '../src/app/example-list.ts';
import { FONT_LIST } from '../src/app/font-list.ts';
import { isHexColor } from '../src/core/color.ts';
import { PALETTES } from '../src/core/palettes.ts';
import { exampleStorm, layoutContent, layoutJson, NODE_MAJOR, readExample } from '../scripts/example-data.ts';
import type { Storm } from '../src/core/storm.ts';

const root = join(__dirname, '..', '..', 'examples');
const onStep = (v: number, steps: number) => Math.abs(v * steps - Math.round(v * steps)) < 1e-9;

describe('example looks', () => {
  it('only use values the panel controls can show', () => {
    for (const { id, look } of EXAMPLES) {
      const o = look.options;
      expect(FONT_LIST.map((f) => f.id), id).toContain(look.font);
      if (typeof o.palette === 'string') expect(Object.keys(PALETTES), id).toContain(o.palette);
      else expect([o.palette.background, ...o.palette.colors].every(isHexColor), `${id} palette`).toBe(true);
      expect(Number.isInteger(o.maxWords) && o.maxWords >= 10 && o.maxWords <= 80, `${id} words`).toBe(true);
      expect(onStep(o.distinctiveness, 10) && o.distinctiveness <= 1, `${id} distinctiveness`).toBe(true);
      expect(onStep(o.sizeExponent, 10) && o.sizeExponent >= 0.5 && o.sizeExponent <= 1.5, `${id} size`).toBe(true);
      // Any share: the panel keeps it until the slider moves.
      expect(o.verticalShare >= 0 && o.verticalShare <= 1, `${id} vertical`).toBe(true);
    }
  });

  it('have unique ids, a tagline, a source, poster text and their pictures', () => {
    expect(new Set(EXAMPLES.map((e) => e.id)).size).toBe(EXAMPLES.length);
    for (const ex of EXAMPLES) {
      expect(ex.tagline, ex.id).toBeTruthy();
      expect(ex.source.url, ex.id).toMatch(/^https:\/\//);
      // Example pages open on the poster.
      expect(ex.poster?.subtitle, ex.id).toBeTruthy();
      expect(ex.poster?.footnote, ex.id).toBeTruthy();
      for (const file of [`${ex.id}.webp`, `${ex.id}-480.webp`, `${ex.id}-card.jpg`]) {
        expect(existsSync(join(__dirname, '..', 'public', 'gallery', file)), file).toBe(true);
      }
    }
  });
});

describe('example data', () => {
  it('gives each example its clouds in the listed order', () => {
    for (const ex of EXAMPLES) {
      const data = readExample(ex, root);
      expect(data.docs.map((d) => d.name), ex.id).toEqual(ex.docs);
    }
  });

  it('colors every word of a table example by category, with a color for each category', () => {
    for (const ex of EXAMPLES.filter((e) => e.kind === 'table')) {
      const data = readExample(ex, root);
      expect(exampleOptions(ex).colorBy, ex.id).toBe('category');
      for (const d of data.docs) {
        const words = 'words' in d && d.words ? (d.words instanceof Map ? [...d.words.keys()] : Object.keys(d.words)) : [];
        expect(words.length, ex.id).toBeGreaterThan(0);
        for (const word of words) expect(data.categories[word], `${ex.id}: ${word}`).toBeTruthy();
      }
      for (const c of new Set(Object.values(data.categories))) expect(isHexColor(data.categoryColors[c] ?? ''), `${ex.id}: ${c}`).toBe(true);
    }
  });

  it('keeps the tables small enough to ship with the site', () => {
    for (const ex of EXAMPLES.filter((e) => e.kind === 'table')) {
      if (ex.kind !== 'table') continue;
      expect(readFileSync(join(root, 'data', ex.csv)).length, ex.id).toBeLessThan(200_000);
    }
  });
});

describe('example layouts', () => {
  // The site shows public/layouts/ as they are; after changing an example or the layout code, run
  // `npm run render-examples` to lay them out again (and redraw the gallery and README pictures).
  const words = (s: Storm) => s.clouds.map((c) => ({ name: c.name, words: [...c.words.map((w) => w.text), ...c.skipped].sort() }));

  it('are of the examples as they are now: their look, layout number and words', () => {
    for (const ex of EXAMPLES) {
      const file = join(__dirname, '..', 'public', 'layouts', `${ex.id}.json`);
      expect(existsSync(file), `${ex.id}: no layout; run npm run render-examples`).toBe(true);
      const stored = layoutContent(readFileSync(file, 'utf8'));
      const fresh = layoutContent(layoutJson(exampleStorm(ex, root)));
      expect(stored.options, `${ex.id}: layout out of date; run npm run render-examples`).toEqual(fresh.options);
      expect(words(stored), `${ex.id}: layout out of date; run npm run render-examples`).toEqual(words(fresh));
      // Word positions depend on the Node version's floating-point maths: compare them only on the one that made the file.
      if (stored.madeWith?.node === NODE_MAJOR) {
        expect(stored, `${ex.id}: layout out of date; run npm run render-examples`).toEqual(fresh);
      }
    }
  }, 60_000);
});
