// Trying several layouts and keeping the best one.
import type { GlyphMeasurer } from './glyph.ts';
import { DEFAULT_OPTIONS, generateStorm, type Doc, type Progress, type Storm, type StormOptions } from './storm.ts';

export interface BestOptions {
  /** How many seeds to try: `options.seed`, the next one, and so on (default 20). */
  tries?: number;
  /** Higher is better. Default: `defaultScore`. */
  score?: (storm: Storm) => number;
  /** Called after each try with its seed and score. */
  onTry?: (seed: number, score: number) => void;
}

/**
 * How good a layout looks, for `bestStorm`: how much of the frame its words fill, on average and in
 * its emptiest cloud (compact clouds with little white space), minus how far shared words stray
 * from lining up (straying 10% of the frame's width on average costs 0.1), minus how often shared
 * words swap places between clouds (3 × `orderFlips`, so 5% of pairs flipping costs 0.15), and minus heavy
 * penalties for words left out and for a layout that didn't settle.
 */
export function defaultScore(s: Storm): number {
  const skipped = s.stats.selectedWords ? 1 - s.stats.placedWords / s.stats.selectedWords : 0;
  return (
    s.stats.fill.mean +
    s.stats.fill.min -
    s.stats.sharedOffset.mean / Math.max(1, s.width) -
    3 * s.stats.orderFlips -
    2 * skipped -
    (s.stats.forceConverged ? 0 : 1)
  );
}

/**
 * Makes the storm with `tries` seeds in a row and returns the best by `score`. Its `options.seed`
 * is the winning seed, so the same call with that seed and `tries: 1` makes it again.
 */
export function bestStorm(
  docs: Doc[],
  options: Partial<StormOptions>,
  measurer: GlyphMeasurer,
  best: BestOptions = {},
  onProgress?: Progress,
): Storm {
  const tries = best.tries ?? 20;
  if (!Number.isInteger(tries) || tries < 1) throw new RangeError(`tries must be a whole number ≥ 1, not ${tries}.`);
  const score = best.score ?? defaultScore;
  const first = options.seed ?? DEFAULT_OPTIONS.seed;
  let winner: Storm | undefined;
  let top = -Infinity;
  for (let k = 0; k < tries; k++) {
    const seed = first + k;
    onProgress?.(`Trying layout ${k + 1} of ${tries}`);
    const storm = generateStorm(docs, { ...options, seed }, measurer);
    const s = score(storm);
    best.onTry?.(seed, s);
    if (!winner || s > top) [winner, top] = [storm, s];
  }
  return winner!;
}
