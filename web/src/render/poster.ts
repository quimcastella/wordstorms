// A storm as one finished picture: a title, every cloud in a grid with its name
// and note, a legend for the colors, a footnote and a signature, all in the
// clouds' font.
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
  /**
   * `'tall'` (default) for phones held upright: about twice as many rows as
   * columns, and big text. `'wide'` for screens and slides: about twice as many
   * columns as rows, and text sized for a screen rather than a phone.
   */
  shape?: 'tall' | 'wide';
  /** Clouds per row (default: from `shape`). */
  columns?: number;
  /**
   * Splits cloud names into a section and a name at this separator, like `' · '` for "Girls · 1910s".
   * Each run of clouds in the same section starts a new row under the section's heading, and its
   * clouds are labeled with the rest of their name ("1910s").
   */
  sections?: string;
  /** Credit line at the bottom right; `''` leaves it off. Default: "Made with Word Storms · wordstorms.org". */
  signature?: string;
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
  /** Size of cloud names in px; titles and small print scale with it (default: a share of the poster's width, see `LABEL_SHARE`). */
  labelSize?: number;
}

/** `legend` on a legend entry's swatch and label: the color it explains, so a page can tell which entry was picked. */
export type PosterItem =
  | { type: 'text'; x: number; y: number; text: string; size: number; light: boolean; color: string; anchor: 'start' | 'middle'; legend?: string }
  | { type: 'cloud'; x: number; y: number; cloud: Cloud }
  | { type: 'swatch'; x: number; y: number; size: number; color: string; legend?: string };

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

// Text is sized by the whole poster's width, not one cloud's, because a poster is
// shrunk to fit a screen. A tall poster is seen on a phone 360 px wide: at 1/26
// of the width, cloud names are about 14 px and the footnote, the smallest text,
// about 11 px. A wide one is seen 800 px wide or more (a laptop, a slide, a phone
// on its side): at 1/50, names are 16 px and up.
const LABEL_SHARE = { tall: 1 / 26, wide: 1 / 50 };
const SIGNATURE = 'Made with Word Storms · wordstorms.org';
const MARGIN = 1.5; // around the poster, in label sizes
const GAP = 1.2; // between clouds, in label sizes

const DARK_INK = '#1f2328';
const LIGHT_INK = '#eef0f2';

/** Lays out a poster; `measurer` measures labels in the poster's font. */
export function layoutPoster(storm: Storm, measurer: GlyphMeasurer, opts: PosterOptions = {}): Poster {
  const frame = opts.crop === false ? storm : cropStorm(storm);
  const background = opts.background === undefined ? storm.background : opts.background;
  const darkBg = background ? contrastRatio(background, LIGHT_INK) > contrastRatio(background, DARK_INK) : false;
  const ink = opts.ink ?? (darkBg ? LIGHT_INK : DARK_INK);
  const muted = opts.muted ?? (darkBg ? '#a3a9b1' : '#5d646d');
  const n = frame.clouds.length;
  const shape = opts.shape ?? 'tall';
  if (shape !== 'tall' && shape !== 'wide') throw new Error(`shape should be 'tall' or 'wide', not ${JSON.stringify(shape)}.`);
  const auto = shape === 'tall' ? Math.ceil(Math.sqrt(n / 2)) : Math.ceil(n / Math.max(1, Math.round(Math.sqrt(n / 2))));
  const columns = Math.max(1, Math.min(n, opts.columns ?? auto));
  const share = LABEL_SHARE[shape];
  // The width is the clouds plus margins and gaps that grow with the label size,
  // which is itself a share of the width: solve for both at once.
  const spacing = 2 * MARGIN + (columns - 1) * GAP;
  const L = opts.labelSize ?? Math.max(12, Math.round((share * columns * frame.width) / Math.max(0.5, 1 - share * spacing)));
  const gap = GAP * L;
  const margin = MARGIN * L;
  const contentWidth = columns * frame.width + (columns - 1) * gap;
  const width = Math.ceil(contentWidth + 2 * margin);
  const textWidth = (text: string, size: number, light: boolean) => (text ? measurer.measure(text, size, 0, light).width : 0);
  const items: PosterItem[] = [];
  let y = margin;

  // Lines broken at `\n` and wherever the next word would run past `max`.
  const wrap = (words: string[], size: number, light: boolean, max: number) => {
    const out: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (line && textWidth(next, size, light) > max) {
        out.push(line);
        line = word;
      } else line = next;
    }
    return [...out, line];
  };
  const lines = (text: string | undefined, size: number, light: boolean, color: string) => {
    for (const para of (text ?? '').split('\n').filter((l) => l.trim() !== '')) {
      const words = para.trim().split(/\s+/);
      let broken = wrap(words, size, light, contentWidth);
      // Balanced, so a last line isn't left with a word or two: the narrowest
      // width that still needs no more lines.
      let lo = 0;
      let hi = contentWidth;
      while (broken.length > 1 && hi - lo > 1) {
        const mid = (lo + hi) / 2;
        if (wrap(words, size, light, mid).length > broken.length) lo = mid;
        else hi = mid;
      }
      if (broken.length > 1) broken = wrap(words, size, light, hi);
      for (const line of broken) {
        y += size;
        items.push({ type: 'text', x: margin, y, text: line, size, light, color, anchor: 'start' });
        y += size * 0.35;
      }
    }
  };
  lines(opts.title, 2 * L, false, ink);
  lines(opts.subtitle, 0.95 * L, true, muted);
  if (opts.title || opts.subtitle) y += L;

  // Runs of clouds by section ('' for none), each cloud with the label it shows.
  const sections: { title: string; clouds: { cloud: Cloud; label: string }[] }[] = [];
  for (const cloud of frame.clouds) {
    const at = opts.sections ? cloud.name.indexOf(opts.sections) : -1;
    const title = at > 0 ? cloud.name.slice(0, at).trim() : '';
    const label = at > 0 ? cloud.name.slice(at + opts.sections!.length).trim() : cloud.name;
    const last = sections.at(-1);
    if (last && last.title === title) last.clouds.push({ cloud, label });
    else sections.push({ title, clouds: [{ cloud, label }] });
  }
  // Cloud names (and notes) shrink together if the longest wouldn't fit over its cloud.
  const labelWidth = ({ cloud: c, label }: { cloud: Cloud; label: string }) =>
    textWidth(label, L, Boolean(opts.sections && label !== c.name)) + (c.note ? 0.6 * L + textWidth(c.note, 0.85 * L, true) : 0);
  const fit = Math.min(1, ...sections.flatMap((sec) => sec.clouds.map((c) => (0.95 * frame.width) / Math.max(1, labelWidth(c)))));
  const nameSize = L * fit;
  const noteSize = 0.85 * nameSize;
  // Sections that each fill one row with the same names, like "Girls" and "Boys" by decade,
  // name their columns once, over the first section, instead of over every row.
  const first = sections[0]?.clouds ?? [];
  const sharedNames =
    sections.length > 1 &&
    sections.every(
      (sec) => sec.clouds.length <= columns && sec.clouds.length === first.length && sec.clouds.every((c, i) => !c.cloud.note && c.label === first[i].label),
    );
  sections.forEach((section, si) => {
    if (si > 0) y += gap * 1.5;
    if (section.title) {
      const size = 1.35 * L;
      y += size;
      items.push({ type: 'text', x: margin, y, text: section.title, size, light: false, color: ink, anchor: 'start' });
      y += 0.5 * L;
    }
    const rows = Math.ceil(section.clouds.length / columns);
    const named = !sharedNames || si === 0;
    // Room above the clouds for their names, or a little air under the heading.
    const top = named ? 1.6 * L : 0.4 * L;
    for (let r = 0; r < rows; r++) {
      const inRow = section.clouds.slice(r * columns, (r + 1) * columns);
      // A short last row is centered.
      const x0 = margin + ((columns - inRow.length) * (frame.width + gap)) / 2;
      inRow.forEach(({ cloud, label }, i) => {
        const x = x0 + i * (frame.width + gap);
        items.push({ type: 'cloud', x, y: y + top, cloud });
        if (!named) return;
        const nameW = textWidth(label, nameSize, Boolean(section.title));
        const noteW = cloud.note ? textWidth(cloud.note, noteSize, true) : 0;
        const space = cloud.note ? 0.6 * nameSize : 0;
        let lx = x + (frame.width - (nameW + space + noteW)) / 2;
        // Under a section heading, names are lighter, so the heading leads.
        const sub = Boolean(section.title);
        items.push({ type: 'text', x: lx, y: y + L, text: label, size: nameSize, light: sub, color: sub ? muted : ink, anchor: 'start' });
        lx += nameW + space;
        if (cloud.note) items.push({ type: 'text', x: lx, y: y + L, text: cloud.note, size: noteSize, light: true, color: muted, anchor: 'start' });
      });
      y += top + frame.height + (r < rows - 1 ? gap : 0);
    }
  });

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
          { type: 'swatch', x, y: b - swatch * 0.95, size: swatch, color: e.color, legend: e.color },
          { type: 'text', x: x + swatch + 0.4 * L, y: b, text: e.label, size, light: false, color: e.color, anchor: 'start', legend: e.color },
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
  const signature = opts.signature ?? SIGNATURE;
  const small = 0.8 * L;
  const signatureW = signature ? textWidth(signature, small, true) : 0;
  const footnote = opts.footnote?.trim() ?? '';
  // A one-line footnote and the signature share a line when there is room for both.
  const together = Boolean(footnote && signature && !footnote.includes('\n') && textWidth(footnote, small, true) + 2 * L + signatureW <= contentWidth);
  if (footnote) {
    y += L;
    lines(footnote, small, true, muted);
  }
  if (signature) {
    // On the footnote's line, or a line under it, a little apart; `lines` already left 0.35 of a line.
    if (together) y -= small * 0.35;
    else y += footnote ? small * 1.25 : L + small;
    const x = margin + contentWidth - signatureW;
    items.push({ type: 'text', x: Math.max(margin, x), y, text: signature, size: small, light: true, color: muted, anchor: 'start' });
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
  const legend = (it: { legend?: string }) => (it.legend ? ` data-legend="${escapeXml(it.legend)}"` : '');
  const body = poster.items
    .map((it) => {
      if (it.type === 'swatch') {
        return `<rect x="${num(it.x)}" y="${num(it.y)}" width="${num(it.size)}" height="${num(it.size)}" rx="${num(it.size / 5)}" fill="${it.color}"${legend(it)}/>`;
      }
      if (it.type === 'text') {
        const anchor = it.anchor === 'middle' ? ' text-anchor="middle"' : '';
        return (
          `<text x="${num(it.x)}" y="${num(it.y)}" font-size="${num(it.size)}" font-weight="${fontWeight(font, it.light)}" ` +
          `fill="${it.color}"${anchor}${legend(it)}>${escapeXml(it.text)}</text>`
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
