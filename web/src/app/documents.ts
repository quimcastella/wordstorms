import type { Doc } from '../core/storm.ts';

/** The same document: same name, and the same text or the same word weights. */
const same = (a: Doc, b: Doc) =>
  a.name === b.name &&
  (a.words === undefined || b.words === undefined
    ? a.text === b.text
    : JSON.stringify(Object.entries(a.words instanceof Map ? Object.fromEntries(a.words) : a.words)) ===
      JSON.stringify(Object.entries(b.words instanceof Map ? Object.fromEntries(b.words) : b.words)));

/**
 * Adds documents to a list, sorted by name. A document that is already there, same name and same
 * text (or word weights), is not added twice. One that only shares a name gets a number, "README (2)",
 * so several files called the same thing (the READMEs of different projects) can be compared.
 */
export function mergeDocs(existing: Doc[], added: Doc[]): Doc[] {
  const docs = [...existing];
  const taken = new Set(docs.map((d) => d.name));
  for (const d of added) {
    if (docs.some((x) => same(x, d))) continue;
    let name = d.name;
    for (let k = 2; taken.has(name); k++) name = `${d.name} (${k})`;
    taken.add(name);
    docs.push(name === d.name ? d : { ...d, name });
  }
  return docs.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
}

/** How big a document is, for the list: its words, or for word weights how many words it has. */
export function docSize(d: Doc): string {
  if (d.words === undefined) return `${(d.text.match(/\S+/g)?.length ?? 0).toLocaleString()} words`;
  const n = d.words instanceof Map ? d.words.size : Object.keys(d.words).length;
  return `${n.toLocaleString()} weighted ${n === 1 ? 'word' : 'words'}`;
}

/** Words in a document, for usage counts: its text's words, or for word weights how many words it has. */
export function docWords(d: Doc): number {
  if (d.words === undefined) return d.text.match(/\S+/g)?.length ?? 0;
  return d.words instanceof Map ? d.words.size : Object.keys(d.words).length;
}

/** A .json file of word weights, like {"economy": 45, "health": 18}, as a document. */
export function weightsDoc(name: string, json: string): Doc {
  let words: unknown;
  try {
    words = JSON.parse(json);
  } catch {
    throw new Error(`${name}.json isn't valid JSON.`);
  }
  if (!words || typeof words !== 'object' || Array.isArray(words) || !Object.values(words).every((n) => typeof n === 'number' && n >= 0)) {
    throw new Error(`${name}.json should hold word weights, like {"economy": 45, "health": 18}.`);
  }
  return { name, words: words as Record<string, number> };
}
