import { describe, expect, it } from 'vitest';
import { docSize, mergeDocs, weightsDoc } from '../src/app/documents.ts';

const doc = (name: string, text = name) => ({ name, text });

describe('mergeDocs', () => {
  it('keeps documents that share a name, numbering the later ones', () => {
    const docs = mergeDocs([doc('README', 'one')], [doc('README', 'two'), doc('README', 'three')]);
    expect(docs).toEqual([doc('README', 'one'), doc('README (2)', 'two'), doc('README (3)', 'three')]);
  });

  it('numbers duplicates within one batch', () => {
    expect(mergeDocs([], [doc('README', 'a'), doc('README', 'b')]).map((d) => d.name)).toEqual(['README', 'README (2)']);
  });

  it('does not add the same document twice', () => {
    expect(mergeDocs([doc('README', 'a')], [doc('README', 'a')])).toEqual([doc('README', 'a')]);
  });

  it('skips numbers already used by other documents', () => {
    const docs = mergeDocs([doc('README', 'a'), doc('README (2)', 'b')], [doc('README', 'c')]);
    expect(docs.map((d) => d.name)).toEqual(['README', 'README (2)', 'README (3)']);
  });

  it('sorts by name with numbers in order', () => {
    expect(mergeDocs([doc('Text 10')], [doc('Text 2'), doc('Alpha')]).map((d) => d.name)).toEqual(['Alpha', 'Text 2', 'Text 10']);
  });
});

describe('word-weight documents', () => {
  it('treats the same weights under the same name as one document', () => {
    const a = { name: 'A', words: { x: 1, y: 2 } };
    expect(mergeDocs([a], [{ name: 'A', words: { x: 1, y: 2 } }])).toEqual([a]);
    expect(mergeDocs([a], [{ name: 'A', words: { x: 3 } }]).map((d) => d.name)).toEqual(['A', 'A (2)']);
    expect(mergeDocs([a], [{ name: 'A', text: 'x y' }]).map((d) => d.name)).toEqual(['A', 'A (2)']);
  });

  it('reads .json word weights and sizes them for the list', () => {
    const d = weightsDoc('survey', '{"economy": 45, "health": 18}');
    expect(d).toEqual({ name: 'survey', words: { economy: 45, health: 18 } });
    expect(docSize(d)).toBe('2 weighted words');
    expect(docSize({ name: 't', text: 'one two three' })).toBe('3 words');
    expect(() => weightsDoc('bad', '[1, 2]')).toThrow(/word weights/);
    expect(() => weightsDoc('bad', '{oops')).toThrow(/valid JSON/);
  });
});
