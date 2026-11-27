// A storm as one finished picture: a title, every cloud in a grid with its name
// and note, a legend for the colors, and a footnote, all in the clouds' font.
// The layout is worked out once (`layoutPoster`), then drawn as SVG or on a canvas.
import { contrastRatio } from '../core/color.ts';
import type { GlyphMeasurer } from '../core/glyph.ts';
import type { Cloud, Storm } from '../core/storm.ts';
import { cssFont, DEFAULT_FONT, fontWeight, type FontSpec } from '../measure/canvas.ts';
import type { DrawContext } from './canvas.ts';
import { drawCloud } from './canvas.ts';
import { cropStorm } from './export.ts';
import { cloudToSvg, escapeXml } from './svg.ts';

export interface PosterOptions {
  /** The font the storm was measured with; labels use it too. */
  font?: FontSpec;
  /** Heading; `\n` starts a new line. */
  title?: string;
  /** A line or two under the title, e.g. what the sizes mean; `\n` starts a new line. */
  subtitle?: string;
  /** Small print at the bottom, e.g. the data source; `\n` starts a new line. */
  footnote?: string;
  /** Clouds per row (default: about as many rows as columns). */
  columns?: number;
  /** Background; `null` for transparent. Default: the storm's. */
  background?: string | null;
  /** Color of titles and cloud names (default: near-black or near-white, whichever reads on the background). */
  ink?: string;
  /** Color of subtitles, notes and the footnote. */
  muted?: string;
  /** Show the storm's legend (default: when it has one). */
  legend?: boolean;
  /** Words before the legend's swatches, e.g. "Color shows the decade a name peaked:". */
  legendTitle?: string;
  /** Cut clouds to the words, as `cropStorm` does (default: true). */
  crop?: boolean;
  /** Size of cloud names in px; titles and small print scale with it (default: from the cloud width). */
  labelSize?: number;
}

export type PosterItem =
  | { type: 'text'; x: number; y: number; text: string; size: number; light: boolean; color: string; anchor: 'start' | 'middle' }
  | { type: 'cloud'; x: number; y: number; cloud: Cloud }
  | { type: 'swatch'; x: number; y: number; size: number; color: string };

/** Where everything on a poster goes, in px; `y` of text is its baseline. */
export interface Poster {
  width: number;
  height: number;
  background: string | null;
  /** Size of each cloud's frame. */
  cloudWidth: number;
  cloudHeight: number;
  items: PosterItem[];
}

const DARK_INK = '#1f2328';
const LIGHT_INK = '#eef0f2';

/** Lays out a poster; `measurer` measures labels in the poster's font. */
export function layoutPoster(storm: Storm, measurer: GlyphMeasurer, opts: PosterOptions = {}): Poster {
  const frame = opts.crop === false ? storm : cropStorm(storm);
  const background = opts.background === undefined ? storm.background : opts.background;
  const darkBg = background ? contrastRatio(background, LIGHT_INK) > contrastRatio(background, DARK_INK) : false;
  const ink = opts.ink ?? (darkBg ? LIGHT_INK : DARK_INK);
  const muted = opts.muted ?? (darkBg ? '#a3a9b1' : '#5d646d');
  const L = opts.labelSize ?? Math.min(28, Math.max(12, Math.round(frame.width * 0.035)));
  const n = frame.clouds.length;
  const columns = Math.max(1, Math.min(n, opts.columns ?? Math.ceil(Math.sqrt(n))));
  const gap = 1.5 * L;
  const margin = 2 * L;
  const contentWidth = columns * frame.width + (columns - 1) * gap;
  const width = Math.ceil(contentWidth + 2 * margin);
  const textWidth = (text: string, size: number, light: boolean) => (text ? measurer.measure(text, size, 0, light).width : 0);
  const items: PosterItem[] = [];
  let y = margin;

  const lines = (text: string | undefined, size: number, light: boolean, color: string) => {
    for (const line of (text ?? '').split('\n').filter((l) => l.trim() !== '')) {
      y += size;
      items.push({ type: 'text', x: margin, y, text: line, size, light, color, anchor: 'start' });
      y += size * 0.35;
    }
  };
  lines(opts.title, 2 * L, false, ink);
  lines(opts.subtitle, 0.95 * L, true, muted);
  if (opts.title || opts.subtitle) y += L;

  const rows = Math.ceil(n / columns);
  const noteSize = 0.85 * L;
  for (let r = 0; r < rows; r++) {
    const inRow = frame.clouds.slice(r * columns, (r + 1) * columns);
    // A short last row is centered.
    const x0 = margin + ((columns - inRow.length) * (frame.width + gap)) / 2;
    inRow.forEach((cloud, i) => {
      const x = x0 + i * (frame.width + gap);
      const nameW = textWidth(cloud.name, L, false);
      const noteW = cloud.note ? textWidth(cloud.note, noteSize, true) : 0;
      const space = cloud.note ? 0.6 * L : 0;
      let lx = x + (frame.width - (nameW + space + noteW)) / 2;
      items.push({ type: 'text', x: lx, y: y + L, text: cloud.name, size: L, light: false, color: ink, anchor: 'start' });
      lx += nameW + space;
      if (cloud.note) items.push({ type: 'text', x: lx, y: y + L, text: cloud.note, size: noteSize, light: true, color: muted, anchor: 'start' });
      items.push({ type: 'cloud', x, y: y + 1.6 * L, cloud });
    });
    y += 1.6 * L + frame.height + (r < rows - 1 ? gap : 0);
  }

  const legend = opts.legend ?? storm.legend.length > 0;
  if (legend && storm.legend.length) {
    y += 1.5 * L;
    const size = 0.85 * L;
    const swatch = 0.7 * L;
    type Piece = { width: number; draw: (x: number, baseline: number) => PosterItem[] };
    const pieces: Piece[] = [];
    if (opts.legendTitle) {
      const w = textWidth(opts.legendTitle, size, true);
      pieces.push({ width: w, draw: (x, b) => [{ type: 'text', x, y: b, text: opts.legendTitle!, size, light: true, color: muted, anchor: 'start' }] });
    }
    for (const e of storm.legend) {
      const w = textWidth(e.label, size, false);
      pieces.push({
        width: swatch + 0.4 * L + w,
        draw: (x, b) => [
          { type: 'swatch', x, y: b - swatch * 0.95, size: swatch, color: e.color },
          { type: 'text', x: x + swatch + 0.4 * L, y: b, text: e.label, size, light: false, color: e.color, anchor: 'start' },
        ],
      });
    }
    // Lines of pieces, each centered, wrapping at the content width.
    const sep = 1.2 * L;
    let line: Piece[] = [];
    let lineW = 0;
    const flush = () => {
      if (!line.length) return;
      y += size;
      let x = margin + (contentWidth - lineW) / 2;
      for (const p of line) {
        items.push(...p.draw(x, y));
        x += p.width + sep;
      }
      y += size * 0.6;
      line = [];
      lineW = 0;
    };
    for (const p of pieces) {
      const add = (line.length ? sep : 0) + p.width;
      if (line.length && lineW + add > contentWidth) flush();
      lineW += line.length ? sep + p.width : p.width;
      line.push(p);
    }
    flush();
  }
  if (opts.footnote) {
    y += L;
    lines(opts.footnote, 0.7 * L, true, muted);
  }
  return { width, height: Math.ceil(y + margin), background, cloudWidth: frame.width, cloudHeight: frame.height, items };
}

export interface PosterSvgOptions {
  font?: FontSpec;
  /** CSS for the file, e.g. @font-face rules with the font embedded. */
  css?: string;
}

/** A laid-out poster as a standalone SVG. */
export function posterToSvg(poster: Poster, opts: PosterSvgOptions = {}): string {
  const font = opts.font ?? { family: DEFAULT_FONT };
  const num = (v: number) => String(Math.round(v * 100) / 100);
  const body = poster.items
    .map((it) => {
      if (it.type === 'swatch') {
        return `<rect x="${num(it.x)}" y="${num(it.y)}" width="${num(it.size)}" height="${num(it.size)}" rx="${num(it.size / 5)}" fill="${it.color}"/>`;
      }
      if (it.type === 'text') {
        const anchor = it.anchor === 'middle' ? ' text-anchor="middle"' : '';
        return (
          `<text x="${num(it.x)}" y="${num(it.y)}" font-size="${num(it.size)}" font-weight="${fontWeight(font, it.light)}" ` +
          `fill="${it.color}"${anchor}>${escapeXml(it.text)}</text>`
        );
      }
      const svg = cloudToSvg(it.cloud, poster.cloudWidth, poster.cloudHeight, { font, background: null, standalone: false });
      return `<g transform="translate(${num(it.x)} ${num(it.y)})">${svg}</g>`;
    })
    .join('');
  const css = opts.css ? `<style>${opts.css.replace(/<\//g, '<\\/')}</style>` : '';
  const bg = poster.background ? `<rect width="100%" height="100%" fill="${poster.background}"/>` : '';
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${poster.width} ${poster.height}" width="${poster.width}" height="${poster.height}" ` +
    `font-family="${escapeXml(font.family)}">${css}${bg}${body}</svg>`
  );
}

/** The canvas calls `drawPoster` needs, on top of `drawCloud`'s. */
export interface PosterContext extends DrawContext {
  textAlign: unknown;
  fillRect(x: number, y: number, w: number, h: number): void;
}

/** Draws a laid-out poster on a canvas, everything multiplied by `scale`, background included. */
export function drawPoster(ctx: PosterContext, poster: Poster, font: FontSpec, { scale = 1 } = {}): void {
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  if (poster.background) {
    ctx.fillStyle = poster.background;
    ctx.fillRect(0, 0, poster.width, poster.height);
  }
  for (const it of poster.items) {
    if (it.type === 'cloud') {
      drawCloud(ctx, it.cloud, font, { x: it.x * scale, y: it.y * scale, scale });
      continue;
    }
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.fillStyle = it.color;
    if (it.type === 'swatch') {
      ctx.fillRect(it.x, it.y, it.size, it.size);
    } else {
      ctx.font = cssFont(font, it.size, it.light);
      ctx.textAlign = it.anchor === 'middle' ? 'center' : 'left';
      ctx.fillText(it.text, it.x, it.y);
    }
  }
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textAlign = 'left';
}

/** A storm as a poster SVG in one step; see `layoutPoster`. */
export function stormToPoster(storm: Storm, measurer: GlyphMeasurer, opts: PosterOptions & PosterSvgOptions = {}): string {
  return posterToSvg(layoutPoster(storm, measurer, opts), opts);
}
