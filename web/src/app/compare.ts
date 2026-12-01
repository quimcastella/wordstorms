// How it works: the fairy tales as a word storm next to six ordinary clouds in the same font and
// palette, each laid out on its own the way ordinary word-cloud tools would, with buttons that
// show what the storm is good for (finding a word, spotting the odd one out). Laid out once the
// section is near the screen.
import type { Cloud, StormOptions } from '../core/storm.ts';
import { SEPARATE_LOOKS as SEPARATE } from './example-list.ts';
import { cloudToSvg } from '../render/svg.ts';
import { computeStorm, pageFont } from './compute.ts';
import { exampleById, loadExample, loadLayout } from './examples.ts';
import { fontById, type CloudFont } from './fonts.ts';


interface Drawn {
  cloud: Cloud;
  width: number;
  height: number;
  background: string;
  font: CloudFont;
}

function draw(grid: HTMLElement, clouds: Drawn[]) {
  grid.style.setProperty('--cols', '3');
  grid.style.setProperty('--aspect', `${clouds[0].width} / ${clouds[0].height}`);
  grid.replaceChildren(
    ...clouds.map((d) => {
      const fig = document.createElement('figure');
      fig.className = 'cloud';
      fig.dataset.name = d.cloud.name;
      fig.style.setProperty('--cloud-bg', d.background);
      fig.innerHTML = `<div class="art">${cloudToSvg(d.cloud, d.width, d.height, { font: d.font.spec })}</div><figcaption><span class="cname"></span></figcaption>`;
      fig.querySelector('.cname')!.textContent = d.cloud.name;
      return fig;
    }),
  );
}

/** A word lit up in every cloud of both grids, or some documents' clouds picked out on both sides. */
type Focus = { word: string } | { docs: string[] };

const same = (a: Focus | null, b: Focus | null) =>
  !!a && !!b && ('word' in a ? 'word' in b && a.word === b.word : 'docs' in b && a.docs.join('|') === b.docs.join('|'));

/** Buttons name documents in data-show-doc, several separated by |. */
const docsOf = (b: HTMLElement) => b.dataset.showDoc!.split('|');

/** The two clouds with the most top words in common, for their share of their words together (Jaccard). */
function mostAlike(clouds: Cloud[]): { pair: [Cloud, Cloud]; shared: number } {
  const sets = clouds.map((c) => new Set(c.words.map((w) => w.text)));
  let best = { pair: [clouds[0], clouds[1]] as [Cloud, Cloud], shared: 0, score: -1 };
  for (let i = 0; i < clouds.length; i++) {
    for (let j = i + 1; j < clouds.length; j++) {
      const shared = [...sets[i]].filter((w) => sets[j].has(w)).length;
      const score = shared / (sets[i].size + sets[j].size - shared);
      if (score > best.score) best = { pair: [clouds[i], clouds[j]], shared, score };
    }
  }
  return best;
}

/**
 * Hovering a word lights it up on both sides; tapping it, or one of the benefits' buttons, keeps
 * it lit until tapped again. The status line says what to look for.
 */
function linkFocus(grids: HTMLElement[], status: HTMLElement, controls: HTMLElement, storm: Cloud[]) {
  const style = document.createElement('style');
  document.head.append(style);
  const idle = status.textContent;
  let pinned: Focus | null = null;
  const alike = mostAlike(storm);
  const alikeButton = controls.querySelector<HTMLElement>('[data-show-alike]');
  if (alikeButton) {
    const [a, b] = alike.pair.map((c) => c.name);
    alikeButton.dataset.showDoc = `${a}|${b}`;
    alikeButton.textContent = `${a} & ${b}`;
    alikeButton.hidden = false;
  }
  const show = (f: Focus | null) => {
    const word = f && 'word' in f ? f.word : null;
    const docs = f && 'docs' in f ? f.docs : null;
    for (const g of grids) {
      g.classList.toggle('focusing', !!word);
      g.classList.toggle('doc-focus', !!docs);
      for (const fig of g.querySelectorAll<HTMLElement>('.cloud')) fig.classList.toggle('picked', !!docs?.includes(fig.dataset.name!));
    }
    style.textContent = word ? grids.map((g) => `#${g.id}.focusing text[data-word="${CSS.escape(word)}"]`).join(',') + '{opacity:1}' : '';
    for (const b of controls.querySelectorAll<HTMLElement>('[data-show-word], [data-show-doc]')) {
      const on = !!pinned && (b.dataset.showWord ? same(pinned, { word: b.dataset.showWord }) : !!b.dataset.showDoc && same(pinned, { docs: docsOf(b) }));
      b.setAttribute('aria-pressed', String(on));
    }
    if (word) {
      const n = storm.filter((c) => c.words.some((w) => w.text === word)).length;
      const where = n === storm.length ? 'every tale' : n === 1 ? 'one tale' : `${n} of ${storm.length} tales`;
      status.textContent = `“${word}” is in ${where}: in the storm it’s in the same spot and color in each; in the ordinary clouds you have to hunt for it.`;
    } else if (docs?.length === 1) {
      status.textContent = `${docs[0]}: in the storm its cloud looks unlike the others, because it shares few words with them. In the ordinary clouds every cloud looks different, so nothing stands out.`;
    } else if (docs) {
      status.textContent =
        `${docs.join(' and ')} share more top words than any other two (${alike.shared}), so in the storm their clouds look alike: ` +
        `the same words, in the same spots. In the ordinary clouds they look no more alike than any other two.`;
    } else status.textContent = idle;
  };
  const wordAt = (e: Event) => (e.target as Element).closest('text[data-word]')?.getAttribute('data-word') ?? null;
  const toggle = (f: Focus | null) => {
    pinned = f && !same(f, pinned) ? f : null;
    show(pinned);
  };
  for (const g of grids) {
    g.addEventListener('pointerover', (e) => {
      if (!pinned) {
        const word = wordAt(e);
        show(word ? { word } : null);
      }
    });
    g.addEventListener('pointerleave', () => !pinned && show(null));
    g.addEventListener('click', (e) => {
      const word = wordAt(e);
      toggle(word ? { word } : null);
    });
  }
  controls.addEventListener('click', (e) => {
    const b = (e.target as Element).closest<HTMLElement>('[data-show-word], [data-show-doc]');
    if (b) toggle(b.dataset.showWord ? { word: b.dataset.showWord } : { docs: docsOf(b) });
  });
}

async function build(stormGrid: HTMLElement, separateGrid: HTMLElement, status: HTMLElement, controls: HTMLElement) {
  const ex = exampleById('fairytales');
  if (!ex) return;
  const { docs } = await loadExample(ex);
  const base: Partial<StormOptions> = { ...ex.look.options, extraStopwords: ex.look.ignore };
  const stormFont = fontById(ex.look.font);
  // The storm is the fairy tales example's own layout, as on its page; laid out here only if that can't load.
  const storm = (await loadLayout(ex)) ?? (await computeStorm(docs, { ...base, mode: 'coordinated' }, stormFont).promise);
  await Promise.all([pageFont(stormFont, false), pageFont(stormFont, true)]).catch(() => {});
  draw(
    stormGrid,
    storm.clouds.map((cloud) => ({ cloud, width: storm.width, height: storm.height, background: storm.background, font: stormFont })),
  );
  // Same words, font and palette, but no coordination: each cloud is its own independent run with its own
  // seed, angles and size scale. All six documents go in every run so each cloud gets the same words as in the storm.
  const separate: Drawn[] = [];
  for (const [i, look] of SEPARATE.entries()) {
    const s = await computeStorm(docs, { ...base, mode: 'independent', markShared: 'none', ...look }, stormFont).promise;
    separate.push({ cloud: s.clouds[i], width: s.width, height: s.height, background: s.background, font: stormFont });
  }
  draw(separateGrid, separate);
  linkFocus([stormGrid, separateGrid], status, controls, storm.clouds);
}

export function setupComparison(stormGrid: HTMLElement, separateGrid: HTMLElement, status: HTMLElement, controls: HTMLElement) {
  const skeleton = '<figure class="cloud skeleton"><div class="art"></div><figcaption><span></span></figcaption></figure>'.repeat(6);
  for (const g of [stormGrid, separateGrid]) {
    g.style.setProperty('--cols', '3');
    g.style.setProperty('--aspect', '1 / 1');
    g.innerHTML = skeleton;
  }
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      observer.disconnect();
      build(stormGrid, separateGrid, status, controls).catch((err) => {
        status.textContent = `Couldn’t draw the comparison: ${err instanceof Error ? err.message : String(err)}`;
      });
    },
    { rootMargin: '400px' },
  );
  observer.observe(stormGrid);
}
