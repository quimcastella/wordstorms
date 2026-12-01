// Word Storms for Node.js: everything in the main entry point, plus measuring
// and drawing text with @napi-rs/canvas, so storms need no setup.
//
//   import { generateStorm, stormToSvg } from 'wordstorms/node';
//   const svg = stormToSvg(generateStorm([{ name: 'A', text: a }, { name: 'B', text: b }]));
//
// The font must be installed, or registered with GlobalFonts from @napi-rs/canvas.
import { createCanvas, GlobalFonts } from '@napi-rs/canvas';
import { bestStorm as tryLayouts, type BestOptions } from './core/best.ts';
import type { GlyphMeasurer } from './core/glyph.ts';
import { generateStorm as layOut, type Cloud, type Doc, type Progress, type Storm, type StormOptions } from './core/storm.ts';
import { createCanvasMeasurer, DEFAULT_FONT, type FontSpec } from './measure/canvas.ts';
import { drawCloud } from './render/canvas.ts';
import { drawPoster, layoutPoster, type PosterContext, type PosterOptions } from './render/poster.ts';

export * from './index.ts';

/** Measures text with @napi-rs/canvas in `font` (a CSS font-family list, or a family and weights). */
export function createNodeMeasurer(font: FontSpec | string = DEFAULT_FONT): GlyphMeasurer {
  return createCanvasMeasurer((w, h) => createCanvas(w, h), font);
}

/** Like `generateStorm` from `wordstorms`, measuring text with @napi-rs/canvas in the default font unless given a measurer. */
export function generateStorm(
  docs: Doc[],
  options: Partial<StormOptions> = {},
  measurer: GlyphMeasurer = createNodeMeasurer(),
  onProgress?: Progress,
): Storm {
  return layOut(docs, options, measurer, onProgress);
}

/**
 * Makes font files (.ttf, .otf, .woff, .woff2) available under `family`, for measuring and drawing.
 * Give each weight's file, then use `{ family: '"My Font"', weight, lightWeight }` as the font.
 */
export function registerFont(files: string | string[], family: string): void {
  for (const file of typeof files === 'string' ? [files] : files) {
    if (!GlobalFonts.registerFromPath(file, family)) throw new Error(`Couldn't load the font file ${file}.`);
  }
}

/** Like `bestStorm` from `wordstorms`, measuring text with @napi-rs/canvas in the default font unless given a measurer. */
export function bestStorm(
  docs: Doc[],
  options: Partial<StormOptions> = {},
  best: BestOptions = {},
  measurer: GlyphMeasurer = createNodeMeasurer(),
  onProgress?: Progress,
): Storm {
  return tryLayouts(docs, options, measurer, best, onProgress);
}

export interface PngOptions {
  /** The font the storm was measured with (default: the default font). */
  font?: FontSpec | string;
  /** Fill color; transparent if not given. Use `storm.background` for the palette's. */
  background?: string;
  /** Pixels per layout pixel (default 2). */
  scale?: number;
}

/** One cloud as PNG bytes (a Buffer), `width` × `height` layout px: a storm's size or `cropStorm`'s frame. */
export function cloudToPng(cloud: Cloud, width: number, height: number, opts: PngOptions = {}): Uint8Array {
  const { font = DEFAULT_FONT, background, scale = 2 } = opts;
  const canvas = createCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  const ctx = canvas.getContext('2d');
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  drawCloud(ctx, cloud, typeof font === 'string' ? { family: font } : font, { scale });
  return canvas.toBuffer('image/png');
}

/** A storm's poster (see `layoutPoster`) as PNG bytes; `scale` is pixels per layout pixel (default 2). */
export function posterToPng(storm: Storm, opts: PosterOptions & { scale?: number } = {}): Uint8Array {
  const font = opts.font ?? { family: DEFAULT_FONT };
  const scale = opts.scale ?? 2;
  const poster = layoutPoster(storm, createNodeMeasurer(font), opts);
  const canvas = createCanvas(Math.max(1, Math.round(poster.width * scale)), Math.max(1, Math.round(poster.height * scale)));
  drawPoster(canvas.getContext('2d') as unknown as PosterContext, poster, font, { scale });
  return canvas.toBuffer('image/png');
}
