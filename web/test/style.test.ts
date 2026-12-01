// Colors, padding, the fill measure, trying several layouts, posters and fonts.
import { createCanvas } from '@napi-rs/canvas';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { bestStorm } from '../src/core/best.ts';
import { colorRamp } from '../src/core/color.ts';
import { generateStorm, type CountsDoc, type Storm } from '../src/core/storm.ts';
import { createCanvasMeasurer } from '../src/measure/canvas.ts';
import { createNodeMeasurer, posterToPng, registerFont } from '../src/node.ts';
import { layoutPoster, posterToSvg } from '../src/render/poster.ts';

const measurer = createCanvasMeasurer((w, h) => createCanvas(w, h), 'Helvetica');

// Four decades of names: some last, some come and go.
const docs: CountsDoc[] = [
  { name: '1950s', note: 'n = 4', words: { Mary: 90, Linda: 80, James: 70, Susan: 40, Robert: 60, Ann: 20 } },
  { name: '1970s', words: { Jennifer: 90, Mary: 30, James: 50, Amy: 40, Robert: 30, Lisa: 50 } },
  { name: '1990s', words: { Jessica: 80, Ashley: 70, James: 30, Emily: 40, Amy: 10, Lisa: 5 } },
  { name: '2010s', words: { Emma: 80, Olivia: 70, James: 40, Mary: 5, Ava: 60, Liam: 50 } },
];
const categories = { Mary: 'classic', James: 'classic', Robert: 'classic', Emma: 'new', Olivia: 'new', Ava: 'new', Liam: 'new' };
const colorOf = (s: Storm) => {
  const seen = new Map<string, Set<string>>();
  for (const w of s.clouds.flatMap((c) => c.words)) {
    if (!seen.has(w.text)) seen.set(w.text, new Set());
    seen.get(w.text)!.add(w.color);
  }
  return seen;
};

describe('colorBy', () => {
  it('category: a category has one color, given or from the palette, and the legend lists the used ones', () => {
    const s = generateStorm(docs, { colorBy: 'category', categories, categoryColors: { new: '#123456' } }, measurer);
    const colors = colorOf(s);
    for (const set of colors.values()) expect(set.size).toBe(1);
    const color = (w: string) => [...colors.get(w)!][0];
    expect(color('Emma')).toBe('#123456');
    expect(color('Mary')).toBe(color('James'));
    expect(color('Mary')).not.toBe(color('Emma'));
    expect(color('Linda')).not.toBe(color('Mary')); // uncategorized words are "other"
    expect(s.legend.map((e) => e.label)).toEqual(['new', 'classic', 'other']);
    expect(s.legend[0].color).toBe('#123456');
    const emma = s.clouds[3].words.find((w) => w.text === 'Emma')!;
    expect(emma.category).toBe('new');
  });

  it('peak: a word takes the color of the cloud it is most prominent in', () => {
    const palette = { background: '#ffffff', colors: ['#6b4529', '#5a3f98'] };
    const s = generateStorm(docs, { colorBy: 'peak', palette }, measurer);
    const ramp = colorRamp(palette.colors, 4);
    expect(s.legend).toEqual(docs.map((d, i) => ({ label: d.name, color: ramp[i] })));
    const color = (w: string) => [...colorOf(s).get(w)!][0];
    expect(color('Mary')).toBe(ramp[0]); // 90 of 360 in the 1950s
    expect(color('Amy')).toBe(ramp[1]);
    expect(color('Emma')).toBe(ramp[3]);
  });

  it('random: shared words keep one color, and there is no legend', () => {
    const s = generateStorm(docs, {}, measurer);
    for (const set of colorOf(s).values()) expect(set.size).toBe(1);
    expect(s.legend).toEqual([]);
  });

  it('checks the options', () => {
    expect(() => generateStorm(docs, { colorBy: 'category', markShared: 'warmth' }, measurer)).toThrow(/warmth/);
    expect(() => generateStorm(docs, { categoryColors: { a: 'red' } }, measurer)).toThrow(/categoryColors/);
    expect(() => generateStorm(docs, { colorBy: 'mood' as never }, measurer)).toThrow(/colorBy/);
  });
});

describe('custom palettes', () => {
  it('uses your background and colors', () => {
    const s = generateStorm(docs, { palette: { background: '#1a1b26', colors: ['#bb9af7', '#9ece6a'] } }, measurer);
    expect(s.background).toBe('#1a1b26');
    for (const w of s.clouds.flatMap((c) => c.words)) expect(['#bb9af7', '#9ece6a']).toContain(w.color);
  });

  it('rejects colors that are not #rrggbb', () => {
    expect(() => generateStorm(docs, { palette: { background: 'white', colors: [] } }, measurer)).toThrow(/palette/);
    expect(() => generateStorm(docs, { palette: 'neon' as never }, measurer)).toThrow(/palette/);
  });
});

describe('colorRamp', () => {
  it('runs from the first stop to the last', () => {
    expect(colorRamp(['#000000', '#ffffff'], 3)).toEqual(['#000000', expect.stringMatching(/^#[0-9a-f]{6}$/), '#ffffff']);
    expect(colorRamp(['#112233', '#445566', '#778899'], 3)).toEqual(['#112233', '#445566', '#778899']);
    expect(colorRamp(['#112233'], 2)).toEqual(['#112233', '#112233']);
  });
});

describe('wordPadding', () => {
  it('spreads words apart, so they fill less of the frame, and keeps ink boxes apart', () => {
    const tight = generateStorm(docs, { verticalShare: 0 }, measurer);
    const padded = generateStorm(docs, { verticalShare: 0, wordPadding: 0.2 }, measurer);
    expect(padded.stats.placedWords).toBe(padded.stats.selectedWords);
    expect(padded.stats.fill.mean).toBeLessThan(tight.stats.fill.mean);
    // Shared words are placed by their boxes, so with padding their ink boxes don't touch.
    for (const c of padded.clouds) {
      const shared = c.words.filter((w) => w.cloudCount > 1);
      for (const a of shared) {
        for (const b of shared) {
          if (a === b) continue;
          const gapX = Math.max(b.x - (a.x + a.width), a.x - (b.x + b.width));
          const gapY = Math.max(b.y - (a.y + a.height), a.y - (b.y + b.height));
          expect(Math.max(gapX, gapY)).toBeGreaterThan(0);
        }
      }
    }
  });
});

describe('stats.fill', () => {
  it('is a share of the frame', () => {
    const { fill } = generateStorm(docs, {}, measurer).stats;
    expect(fill.mean).toBeGreaterThan(0);
    expect(fill.mean).toBeLessThan(1);
    expect(fill.min).toBeLessThanOrEqual(fill.mean);
  });
});

describe('bestStorm', () => {
  it('tries seeds in a row and keeps the best score', () => {
    const tried: [number, number][] = [];
    const s = bestStorm(docs, { seed: 10 }, measurer, { tries: 4, onTry: (seed, score) => tried.push([seed, score]) });
    expect(tried.map(([seed]) => seed)).toEqual([10, 11, 12, 13]);
    const best = tried.reduce((a, b) => (b[1] > a[1] ? b : a));
    expect(s.options.seed).toBe(best[0]);
    expect(() => bestStorm(docs, {}, measurer, { tries: 0 })).toThrow(/tries/);
  });

  it('can use your own score', () => {
    const s = bestStorm(docs, { seed: 1 }, measurer, { tries: 3, score: (st) => -st.options.seed });
    expect(s.options.seed).toBe(1);
  });
});

describe('posters', () => {
  const storm = generateStorm(docs, { colorBy: 'category', categories }, measurer);
  const poster = layoutPoster(storm, measurer, { title: 'Names', subtitle: 'Line one\nLine two', footnote: 'Source: SSA', columns: 2 });

  it('places a title, every cloud with its name and note, the legend and the footnote', () => {
    const texts = poster.items.flatMap((i) => (i.type === 'text' ? [i.text] : []));
    expect(texts).toEqual(expect.arrayContaining(['Names', 'Line one', 'Line two', 'Source: SSA', 'n = 4', ...docs.map((d) => d.name)]));
    expect(texts).toEqual(expect.arrayContaining(storm.legend.map((e) => e.label)));
    expect(poster.items.filter((i) => i.type === 'cloud')).toHaveLength(4);
    expect(poster.items.filter((i) => i.type === 'swatch')).toHaveLength(storm.legend.length);
    for (const i of poster.items) {
      expect(i.x).toBeGreaterThanOrEqual(0);
      expect(i.y).toBeLessThanOrEqual(poster.height);
    }
    // Two columns: the clouds sit side by side in pairs.
    const clouds = poster.items.filter((i) => i.type === 'cloud');
    expect(clouds[0].y).toBe(clouds[1].y);
    expect(clouds[2].y).toBeGreaterThan(clouds[0].y);
  });

  it('sizes text by the poster width, for phones, and wraps long lines into even ones', () => {
    const long = 'A subtitle long enough that it cannot possibly fit on one line of this poster, not even close';
    const p = layoutPoster(storm, measurer, { title: 'Names', subtitle: long, footnote: 'Source: SSA' });
    const texts = p.items.flatMap((i) => (i.type === 'text' ? [i] : []));
    const name = texts.find((t) => t.text === docs[0].name)!;
    expect(name.size / p.width).toBeGreaterThan(1 / 30); // about 14 px with the poster 360 px wide
    expect(p.items.filter((i) => i.type === 'cloud' && i.y === p.items.find((c) => c.type === 'cloud')!.y)).toHaveLength(2);
    const sub = texts.filter((t) => long.includes(t.text));
    expect(sub.length).toBeGreaterThan(1);
    expect(sub.map((t) => t.text).join(' ')).toBe(long);
    const widths = sub.map((t) => measurer.measure(t.text, t.size, 0, true).width);
    for (const w of widths) expect(sub[0].x + w).toBeLessThanOrEqual(p.width - sub[0].x);
    expect(Math.min(...widths) / Math.max(...widths)).toBeGreaterThan(0.6);
  });

  it('wide: more columns than rows, and text for a bigger screen', () => {
    const tall = layoutPoster(storm, measurer, {});
    const wide = layoutPoster(storm, measurer, { shape: 'wide' });
    const clouds = wide.items.filter((i) => i.type === 'cloud');
    expect(new Set(clouds.map((c) => c.y)).size).toBe(1); // four clouds in one row
    expect(wide.width / wide.height).toBeGreaterThan(1);
    expect(tall.width / tall.height).toBeLessThan(1);
    const nameShare = (p: typeof wide) => p.items.find((i) => i.type === 'text' && i.text === docs[0].name)!;
    const share = (p: typeof wide) => (nameShare(p) as { size: number }).size / p.width;
    expect(share(wide)).toBeLessThan(share(tall));
    expect(() => layoutPoster(storm, measurer, { shape: 'round' as never })).toThrow(/shape/);
  });

  it('signs the poster at the bottom right, unless told not to', () => {
    const last = poster.items[poster.items.length - 1];
    expect(last).toMatchObject({ type: 'text', text: 'Made with Word Storms · wordstorms.org' });
    const texts = (p: typeof poster) => p.items.flatMap((i) => (i.type === 'text' ? [i.text] : []));
    expect(texts(layoutPoster(storm, measurer, { signature: 'by me' }))).toContain('by me');
    expect(texts(layoutPoster(storm, measurer, { signature: '' })).join()).not.toMatch(/wordstorms\.org/);
  });

  it('draws as SVG and PNG', () => {
    const svg = posterToSvg(poster);
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
    expect(svg).toContain('>Names</text>');
    const png = posterToPng(storm, { title: 'Names', scale: 1 });
    expect([...png.slice(1, 4)].map((c) => String.fromCharCode(c)).join('')).toBe('PNG');
  });
});

describe('registerFont', () => {
  it('loads font files under a family name, and says which file it could not load', () => {
    const file = (w: number) =>
      fileURLToPath(import.meta.resolve(`@fontsource/fraunces/files/fraunces-latin-${w}-normal.woff2`));
    registerFont([file(800), file(400)], 'Test Fraunces');
    const fraunces = createNodeMeasurer({ family: '"Test Fraunces"', weight: 800 }).measure('Storm', 40, 0);
    const helvetica = measurer.measure('Storm', 40, 0);
    expect(fraunces.width).not.toBeCloseTo(helvetica.width, 0);
    expect(() => registerFont('/no/such/font.ttf', 'Nope')).toThrow(/font\.ttf/);
  });
});
