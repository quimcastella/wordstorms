import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DEFAULT_OPTIONS, type Cloud, type PlacedWord, type Storm } from '../src/core/storm.ts';
import { VERSION } from '../src/core/version.ts';
import { cloudFileNames, cropStorm, stormToJson } from '../src/render/export.ts';
import { layoutPoster, posterToSvg } from '../src/render/poster.ts';

const word = (text: string, x: number, y: number, width = 40, height = 20): PlacedWord => ({
  text,
  x,
  y,
  width,
  height,
  originX: 0,
  originY: height,
  fontSize: 20,
  angle: 0,
  color: '#000000',
  opacity: 1,
  light: false,
  weight: 1,
  cloudCount: 1,
});

const storm = (clouds: Cloud[]): Storm => ({
  width: 640,
  height: 480,
  background: '#ffffff',
  clouds,
  legend: [],
  stats: {
    passes: 1,
    forceIterations: 0,
    forceConverged: true,
    shrink: 1,
    selectedWords: 0,
    placedWords: 0,
    sharedOffset: { mean: 0, max: 0 },
    orderFlips: 0,
    overlap: { pairs: 0, maxDepth: 0 },
    fill: { mean: 0, min: 0 },
    millis: 0,
  },
  options: DEFAULT_OPTIONS,
});

describe('cropStorm', () => {
  const s = storm([
    { name: 'a', skipped: [], words: [word('one', 100, 100), word('two', 300, 200)] },
    { name: 'b', skipped: [], words: [word('three', 200, 150)] },
  ]);
  const { clouds, width, height } = cropStorm(s);

  it('cuts every cloud to one frame around all the words, with a small margin', () => {
    // Words span x 100–340 and y 100–220: 240 × 120, plus 2% of 240 (5 px) on each side.
    expect(width).toBe(250);
    expect(height).toBe(130);
  });

  it('moves every cloud by the same amount, so shared positions still line up', () => {
    expect(clouds[0].words[0]).toMatchObject({ x: 5, y: 5 });
    expect(clouds[1].words[0]).toMatchObject({ x: 105, y: 55 });
  });
});

describe('cloudFileNames', () => {
  it('makes names safe for any file system and unique', () => {
    const s = storm(['Hamlet', 'hamlet', 'What? / Why: "Not"', ''].map((name) => ({ name, skipped: [], words: [] })));
    expect(cloudFileNames(s, 'svg')).toEqual(['Hamlet.svg', 'hamlet (2).svg', 'What Why Not.svg', 'cloud 4.svg']);
  });
});

describe('stormToJson', () => {
  const s = storm([{ name: 'a', skipped: [], words: [word('one', 100, 100), word('two', 300, 200)] }]);

  it('uses the same cropped frame as the image files, and records how the storm was made', () => {
    const json = JSON.parse(stormToJson(s, { font: { id: 'oswald' } }));
    const cropped = cropStorm(s);
    expect(json).toMatchObject({ version: VERSION, font: { id: 'oswald' }, cropped: true, options: DEFAULT_OPTIONS });
    expect([json.width, json.height]).toEqual([cropped.width, cropped.height]);
    expect(json.clouds).toEqual(cropped.clouds);
  });

  it('keeps the layout frame with crop: false', () => {
    const json = JSON.parse(stormToJson(s, { crop: false }));
    expect([json.width, json.height, json.cropped]).toEqual([640, 480, false]);
    expect(json.clouds).toEqual(s.clouds);
  });
});

describe('VERSION', () => {
  it('matches package.json', () => {
    const pkg = JSON.parse(readFileSync(join(__dirname, '..', 'package.json'), 'utf8'));
    expect(VERSION).toBe(pkg.version);
  });
});

describe('layoutPoster sections', () => {
  it('puts each section on its own rows under a heading, with the rest of each name as its label', () => {
    const cloud = (name: string) => ({ name, skipped: [], words: [word('one', 100, 100)] });
    const s = storm([cloud('Girls · 1910s'), cloud('Girls · 1930s'), cloud('Girls · 1950s'), cloud('Boys · 1910s'), cloud('Boys · 1930s')]);
    const measurer = { measure: (text: string, size: number) => ({ width: text.length * size * 0.5, height: size }) } as never;
    const poster = layoutPoster(s, measurer, { shape: 'wide', columns: 3, sections: ' · ', signature: '' });
    const texts = poster.items.flatMap((i) => (i.type === 'text' ? [i.text] : []));
    expect(texts).toEqual(['Girls', '1910s', '1930s', '1950s', 'Boys', '1910s', '1930s']);
    const clouds = poster.items.flatMap((i) => (i.type === 'cloud' ? [i] : []));
    // The boys start a row of their own, below the girls.
    expect(clouds[3].y).toBeGreaterThan(clouds[2].y);
    expect(clouds[3].x).toBeGreaterThan(clouds[0].x); // a short row is centered
    expect(clouds.map((c) => c.cloud.name)).toEqual(s.clouds.map((c) => c.name));
  });

  it('names the columns once when every section is one row with the same names', () => {
    const cloud = (name: string) => ({ name, skipped: [], words: [word('one', 100, 100)] });
    const s = storm([cloud('Girls · 1910s'), cloud('Girls · 1930s'), cloud('Boys · 1910s'), cloud('Boys · 1930s')]);
    const measurer = { measure: (text: string, size: number) => ({ width: text.length * size * 0.5, height: size }) } as never;
    const poster = layoutPoster(s, measurer, { shape: 'wide', columns: 2, sections: ' · ', signature: '' });
    const texts = poster.items.flatMap((i) => (i.type === 'text' ? [i.text] : []));
    expect(texts).toEqual(['Girls', '1910s', '1930s', 'Boys']);
    const clouds = poster.items.flatMap((i) => (i.type === 'cloud' ? [i] : []));
    expect(clouds[2].x).toBe(clouds[0].x); // boys line up under the girls' names
  });
});

describe('layoutPoster footnote', () => {
  const measurer = { measure: (text: string, size: number) => ({ width: text.length * size * 0.5, height: size }) } as never;
  const baseline = (poster: ReturnType<typeof layoutPoster>, text: string) => poster.items.find((i) => i.type === 'text' && i.text === text)?.y;

  it('puts a short footnote and the signature on one line', () => {
    const poster = layoutPoster(storm([{ name: 'a', skipped: [], words: [word('one', 100, 100)] }]), measurer, { shape: 'wide', crop: false, footnote: 'Data: X', signature: 'Sig' });
    expect(baseline(poster, 'Sig')).toBe(baseline(poster, 'Data: X'));
  });

  it('puts the signature under a footnote that has no room beside it', () => {
    const poster = layoutPoster(storm([{ name: 'a', skipped: [], words: [word('one', 100, 100)] }]), measurer, { footnote: 'Data: X\nmore', signature: 'Sig' });
    expect(baseline(poster, 'Sig')).toBeGreaterThan(baseline(poster, 'more')!);
  });
});

describe('posterToSvg', () => {
  it('marks each legend entry with its color, and words with their text, so a page can highlight them', () => {
    const s = {
      ...storm([
        { name: 'a', skipped: [], words: [{ ...word('one', 100, 100), color: '#aa0000' }] },
        { name: 'b', skipped: [], words: [{ ...word('two', 200, 150), color: '#0000aa' }] },
      ]),
      legend: [
        { label: 'red things', color: '#aa0000' },
        { label: 'blue things', color: '#0000aa' },
      ],
    };
    const measurer = { measure: (text: string, size: number) => ({ width: text.length * size * 0.5, height: size }) } as never;
    const svg = posterToSvg(layoutPoster(s, measurer, { title: 'T' }));
    expect(svg.match(/data-legend="#aa0000"/g)).toHaveLength(2); // swatch and label
    expect(svg).toMatch(/<text[^>]*data-legend="#0000aa"[^>]*>blue things<\/text>/);
    expect(svg).toMatch(/fill="#aa0000"[^>]*data-word="one"/);
  });
});
