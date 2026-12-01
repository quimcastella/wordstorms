import { describe, expect, it } from 'vitest';
import { aboveAverage, docsFromCsv, parseCsv, shares, tableToDocs } from '../src/core/data.ts';

describe('parseCsv', () => {
  it('reads quoted cells with separators, quotes and line breaks', () => {
    expect(parseCsv('a,b\n"x, y","say ""hi""\nthere"\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nthere'],
    ]);
  });

  it('finds the separator, and skips a byte-order mark, CRLF and blank lines', () => {
    expect(parseCsv('﻿a;b\r\n1;2\r\n\r\n3;4')).toEqual([['a', 'b'], ['1', '2'], ['3', '4']]);
    expect(parseCsv('a\tb\n1\t2')).toEqual([['a', 'b'], ['1', '2']]);
  });
});

describe('tableToDocs', () => {
  it('makes one document per cloud, in the order they appear, with categories and colors', () => {
    const { docs, categories, categoryColors } = docsFromCsv(
      'cloud,word,weight,category,color\nB,soy sauce,5,sauce,#5e3a1c\nA,basil,3,herb,#3f6e2a\nB,basil,1,herb,\nA,basil,2,herb,',
    );
    expect(docs).toEqual([
      { name: 'B', words: { 'soy sauce': 5, basil: 1 } },
      { name: 'A', words: { basil: 5 } },
    ]);
    expect(categories).toEqual({ 'soy sauce': 'sauce', basil: 'herb' });
    expect(categoryColors).toEqual({ sauce: '#5e3a1c', herb: '#3f6e2a' });
  });

  it('counts rows when there is no weight, so a row per answer becomes counts', () => {
    const { docs } = docsFromCsv('group,answer\nMen,blue\nMen,blue\nWomen,teal');
    expect(docs).toEqual([
      { name: 'Men', words: { blue: 2 } },
      { name: 'Women', words: { teal: 1 } },
    ]);
  });

  it('finds columns by other names, in any order, or by position without known names', () => {
    expect(docsFromCsv('Count,Term,Document\n4,x,D').docs).toEqual([{ name: 'D', words: { x: 4 } }]);
    expect(docsFromCsv('region,ingredient,share\nR,salt,0.5').docs).toEqual([{ name: 'R', words: { salt: 0.5 } }]);
    expect(tableToDocs([['p', 'q', 'r'], ['D', 'x', '2']], { cloud: 'p', word: 1, weight: 'r' }).docs).toEqual([
      { name: 'D', words: { x: 2 } },
    ]);
  });

  it('explains bad tables', () => {
    expect(() => docsFromCsv('cloud,word,weight\nA,x,lots')).toThrow(/Row 2.*"x".*"lots"/);
    expect(() => docsFromCsv('cloud,word')).toThrow(/header row and at least one row/);
    expect(() => docsFromCsv('cloud,word,color\nA,x,#fff000')).toThrow(/needs a category column/);
    expect(() => docsFromCsv('cloud,word,category,color\nA,x,c,red')).toThrow(/#b3361b/);
    expect(() => tableToDocs([['a', 'b'], ['1', '2']], { word: 'nope' })).toThrow(/no column called "nope"/);
  });
});

describe('shares and aboveAverage', () => {
  it('turns weights into shares of the total', () => {
    expect(shares({ a: 1, b: 3 })).toEqual({ a: 0.25, b: 0.75 });
    expect(shares(new Map([['a', 0]]))).toEqual({ a: 0 });
  });

  it('keeps how far each word is above its average across documents', () => {
    const out = aboveAverage([
      { name: 'milk', words: { sweet: 8, bitter: 2 } },
      { name: 'dark', words: { sweet: 4, bitter: 8, cocoa: 3 } },
    ]);
    expect(out).toEqual([
      { name: 'milk', words: { sweet: 2 } },
      { name: 'dark', words: { bitter: 3, cocoa: 1.5 } },
    ]);
  });
});
