// A feedback tool for the dev server only (vite.config.ts injects it under `npm run dev`):
// click "Feedback", then click anything on the page to leave a note on it. Notes are kept in
// this browser (localStorage) across pages and reloads; "Copy for Claude" copies them all as
// Markdown, with each element's page, selector and text, ready to paste into a chat.
// Alt+F turns picking on and off; Esc stops it.

interface Note {
  id: number;
  /** Path and hash, like /examples/cuisines/#clouds. */
  page: string;
  /** CSS selector for the element, or '' for a note on the whole page. */
  selector: string;
  /** What the element is: tag, id or classes, and its text. */
  label: string;
  note: string;
  viewport: string;
}

const KEY = 'wordstorms-feedback';
const load = (): Note[] => {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as Note[];
  } catch {
    return [];
  }
};
let notes = load();
const save = () => {
  try {
    localStorage.setItem(KEY, JSON.stringify(notes));
  } catch {
    // Private windows can refuse storage; notes then last until the page closes.
  }
  render();
};
const here = () => location.pathname + location.hash;
const viewport = () => `${innerWidth}×${innerHeight}`;

// ---------- Describing an element ----------

const cssId = (s: string) => (/^[a-z][\w-]*$/i.test(s) ? `#${s}` : `[id="${s}"]`);

/** A short selector: up to the nearest ancestor with an id, with nth-of-type where needed. */
function selectorFor(el: Element): string {
  const parts: string[] = [];
  let node: Element | null = el;
  while (node && node !== document.documentElement && parts.length < 6) {
    if (node.id) {
      parts.unshift(cssId(node.id));
      break;
    }
    let part = node.tagName.toLowerCase();
    const parent: Element | null = node.parentElement;
    if (parent) {
      const same = [...parent.children].filter((c) => c.tagName === node!.tagName);
      if (same.length > 1) part += `:nth-of-type(${same.indexOf(node) + 1})`;
    }
    parts.unshift(part);
    node = parent;
  }
  return parts.join(' > ');
}

function labelFor(el: Element): string {
  const tag = el.tagName.toLowerCase();
  const id = el.id ? `#${el.id}` : '';
  const classes = typeof el.className === 'string' && el.className.trim() ? '.' + el.className.trim().split(/\s+/).slice(0, 3).join('.') : '';
  const text = (el.getAttribute('aria-label') || (el as HTMLElement).innerText || el.textContent || '').replace(/\s+/g, ' ').trim();
  const short = text.length > 80 ? `${text.slice(0, 77)}…` : text;
  return `<${tag}${id}${classes}>${short ? ` “${short}”` : ''}`;
}

// ---------- UI, in a shadow root so the site's CSS doesn't reach it ----------

const host = document.createElement('div');
host.id = 'feedback-tool';
document.body.append(host);
const root = host.attachShadow({ mode: 'open' });
root.innerHTML = `
<style>
  :host { all: initial; }
  * { box-sizing: border-box; font: 13px/1.45 system-ui, -apple-system, "Segoe UI", sans-serif; }
  .box { position: fixed; z-index: 2147483646; pointer-events: none; border: 2px solid #e0462f; background: rgb(224 70 47 / .08); border-radius: 3px; display: none; }
  .tip { position: fixed; z-index: 2147483646; pointer-events: none; display: none; max-width: 420px; padding: 3px 7px; border-radius: 5px; background: #1f2328; color: #fff; font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .pin { position: fixed; z-index: 2147483645; width: 22px; height: 22px; margin: -11px 0 0 -11px; border-radius: 50%; background: #e0462f; color: #fff; font-weight: 700; font-size: 12px; display: grid; place-items: center; cursor: pointer; box-shadow: 0 1px 4px rgb(0 0 0 / .35); border: 2px solid #fff; }
  .dock { position: fixed; z-index: 2147483647; right: 16px; bottom: 16px; display: grid; justify-items: end; gap: 8px; }
  button { cursor: pointer; border: 1px solid #d0d3d9; background: #fff; color: #1f2328; border-radius: 8px; padding: 6px 11px; font-weight: 500; }
  button:hover { border-color: #e0462f; }
  button.main { background: #1f2328; color: #fff; border-color: #1f2328; font-weight: 600; box-shadow: 0 2px 10px rgb(0 0 0 / .25); }
  button.on { background: #e0462f; border-color: #e0462f; color: #fff; }
  .panel { width: min(380px, calc(100vw - 32px)); max-height: min(70vh, 560px); display: none; flex-direction: column; background: #fff; color: #1f2328; border: 1px solid #d0d3d9; border-radius: 12px; box-shadow: 0 8px 30px rgb(0 0 0 / .2); overflow: hidden; }
  .panel.open { display: flex; }
  .head { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; padding: 10px; border-bottom: 1px solid #e6e7ea; }
  .head strong { margin-right: auto; font-weight: 600; }
  .list { overflow: auto; padding: 4px 0; }
  .group { padding: 6px 12px 2px; color: #6b7280; font-size: 12px; font-weight: 600; }
  .item { display: grid; grid-template-columns: 22px 1fr auto; gap: 8px; align-items: start; padding: 6px 12px; }
  .item:hover { background: #f6f6f4; }
  .num { width: 20px; height: 20px; border-radius: 50%; background: #e0462f; color: #fff; font-size: 11px; font-weight: 700; display: grid; place-items: center; }
  .num.page { background: #6b7280; }
  .what { color: #6b7280; font-size: 12px; word-break: break-word; }
  .text { white-space: pre-wrap; word-break: break-word; }
  .x { border: 0; padding: 0 4px; color: #9ca3af; background: none; font-size: 15px; }
  .x:hover { color: #e0462f; }
  .empty { padding: 14px 12px; color: #6b7280; }
  .foot { display: flex; gap: 6px; padding: 10px; border-top: 1px solid #e6e7ea; }
  .foot .copy { flex: 1; background: #1f2328; color: #fff; border-color: #1f2328; font-weight: 600; }
  .pop { position: fixed; z-index: 2147483647; width: min(340px, calc(100vw - 24px)); display: none; padding: 10px; background: #fff; border: 1px solid #d0d3d9; border-radius: 10px; box-shadow: 0 8px 30px rgb(0 0 0 / .25); }
  .pop .what { margin-bottom: 6px; }
  textarea { width: 100%; min-height: 78px; resize: vertical; padding: 7px 8px; border: 1px solid #d0d3d9; border-radius: 7px; color: #1f2328; background: #fff; }
  textarea:focus { outline: 2px solid #e0462f; outline-offset: -1px; }
  .row { display: flex; gap: 6px; justify-content: flex-end; margin-top: 8px; }
  .row .save { background: #e0462f; border-color: #e0462f; color: #fff; font-weight: 600; }
  .row .del { margin-right: auto; color: #b42318; }
  .hint { color: #6b7280; font-size: 11px; margin-top: 6px; }
  .manual { display: block; width: calc(100% - 20px); min-height: 120px; margin: 0 10px 6px; font: 12px/1.4 ui-monospace, monospace; }
  .manual[hidden] { display: none; }
</style>
<div class="box"></div>
<div class="tip"></div>
<div class="pins"></div>
<div class="pop" role="dialog" aria-label="Feedback note">
  <div class="what"></div>
  <textarea placeholder="What should change here?"></textarea>
  <div class="row"><button class="del" type="button">Delete</button><button class="cancel" type="button">Cancel</button><button class="save" type="button">Save</button></div>
  <div class="hint">⌘/Ctrl+Enter saves · Esc cancels</div>
</div>
<div class="dock">
  <div class="panel">
    <div class="head">
      <strong>Feedback</strong>
      <button class="pick" type="button" title="Alt+F">Pick an element</button>
      <button class="pagenote" type="button">Note on this page</button>
    </div>
    <div class="list"></div>
    <textarea class="manual" readonly hidden aria-label="Feedback as Markdown"></textarea>
    <div class="foot"><button class="copy" type="button">Copy for Claude</button><button class="clear" type="button">Clear all</button></div>
  </div>
  <button class="main" type="button">Feedback</button>
</div>`;

const $ = <T extends Element>(s: string) => root.querySelector<T>(s)!;
const box = $<HTMLElement>('.box');
const tip = $<HTMLElement>('.tip');
const pins = $<HTMLElement>('.pins');
const pop = $<HTMLElement>('.pop');
const popWhat = pop.querySelector<HTMLElement>('.what')!;
const textarea = pop.querySelector('textarea')!;
const panel = $<HTMLElement>('.panel');
const list = $<HTMLElement>('.list');
const mainButton = $<HTMLButtonElement>('.main');
const pickButton = $<HTMLButtonElement>('.pick');

let picking = false;
/** The note being written: a new one (id 0) or one being edited. */
let draft: Note | null = null;

const ours = (e: Event) => e.composedPath().includes(host);

function setPicking(on: boolean) {
  picking = on;
  pickButton.classList.toggle('on', on);
  pickButton.textContent = on ? 'Picking… (Esc)' : 'Pick an element';
  document.documentElement.style.cursor = on ? 'crosshair' : '';
  if (!on) {
    box.style.display = 'none';
    tip.style.display = 'none';
  }
}

function outline(el: Element) {
  const r = el.getBoundingClientRect();
  Object.assign(box.style, { display: 'block', left: `${r.left}px`, top: `${r.top}px`, width: `${r.width}px`, height: `${r.height}px` });
  tip.textContent = labelFor(el);
  Object.assign(tip.style, { display: 'block', left: `${Math.max(4, r.left)}px`, top: `${r.top > 28 ? r.top - 26 : r.bottom + 4}px` });
}

function openDraft(note: Note, near?: DOMRect) {
  draft = note;
  popWhat.textContent = note.selector ? `${note.label}  ·  ${note.page}` : `Whole page  ·  ${note.page}`;
  textarea.value = note.note;
  pop.querySelector<HTMLElement>('.del')!.style.display = note.id ? '' : 'none';
  pop.style.display = 'block';
  const w = pop.offsetWidth;
  const h = pop.offsetHeight;
  const r = near ?? new DOMRect(innerWidth / 2 - w / 2, innerHeight / 3, 0, 0);
  const left = Math.min(Math.max(12, r.left), innerWidth - w - 12);
  const top = r.bottom + h + 12 < innerHeight ? r.bottom + 8 : Math.max(12, r.top - h - 8);
  Object.assign(pop.style, { left: `${left}px`, top: `${top}px` });
  textarea.focus();
}

function closeDraft() {
  draft = null;
  pop.style.display = 'none';
}

function saveDraft() {
  if (!draft) return;
  const text = textarea.value.trim();
  if (!text) return closeDraft();
  if (draft.id) notes = notes.map((n) => (n.id === draft!.id ? { ...n, note: text } : n));
  else notes.push({ ...draft, id: Date.now(), note: text });
  closeDraft();
  save();
}

// ---------- Picking ----------

document.addEventListener(
  'pointermove',
  (e) => {
    if (!picking || draft || ours(e)) return;
    const el = document.elementFromPoint(e.clientX, e.clientY);
    if (el && el !== host) outline(el);
  },
  true,
);

// Clicks while picking choose an element instead of reaching the site.
for (const type of ['click', 'pointerdown', 'mousedown', 'pointerup', 'mouseup']) {
  document.addEventListener(
    type,
    (e) => {
      if (!picking || ours(e)) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (type !== 'click' || draft) return;
      const el = document.elementFromPoint((e as MouseEvent).clientX, (e as MouseEvent).clientY);
      if (!el || el === host) return;
      openDraft({ id: 0, page: here(), selector: selectorFor(el), label: labelFor(el), note: '', viewport: viewport() }, el.getBoundingClientRect());
    },
    true,
  );
}

document.addEventListener(
  'keydown',
  (e) => {
    if (e.altKey && e.code === 'KeyF') {
      e.preventDefault();
      panel.classList.add('open');
      setPicking(!picking);
      return;
    }
    if (e.key === 'Escape' && (draft || picking)) {
      e.stopImmediatePropagation();
      if (draft) closeDraft();
      else setPicking(false);
    }
  },
  true,
);

textarea.addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) saveDraft();
});
pop.querySelector('.save')!.addEventListener('click', saveDraft);
pop.querySelector('.cancel')!.addEventListener('click', closeDraft);
pop.querySelector('.del')!.addEventListener('click', () => {
  if (draft) notes = notes.filter((n) => n.id !== draft!.id);
  closeDraft();
  save();
});

mainButton.addEventListener('click', () => {
  const open = !panel.classList.contains('open');
  panel.classList.toggle('open', open);
  if (!open) setPicking(false);
});
pickButton.addEventListener('click', () => setPicking(!picking));
$('.pagenote').addEventListener('click', () => {
  setPicking(false);
  openDraft({ id: 0, page: here(), selector: '', label: '', note: '', viewport: viewport() });
});
$('.clear').addEventListener('click', () => {
  if (notes.length && confirm(`Delete all ${notes.length} notes?`)) {
    notes = [];
    save();
  }
});

// ---------- Copying ----------

function markdown(): string {
  const pages = [...new Set(notes.map((n) => n.page))];
  let i = 0;
  const out = [`## Site feedback (${notes.length} note${notes.length === 1 ? '' : 's'})`, ''];
  for (const page of pages) {
    out.push(`### ${page}`);
    for (const n of notes.filter((m) => m.page === page)) {
      i++;
      const where = n.selector ? `\`${n.selector}\` ${n.label}` : 'Whole page';
      out.push(`${i}. ${where} (screen ${n.viewport})`, `   ${n.note.replace(/\n/g, '\n   ')}`);
    }
    out.push('');
  }
  return out.join('\n');
}

const copyButton = $<HTMLButtonElement>('.copy');
const manual = $<HTMLTextAreaElement>('.manual');
copyButton.addEventListener('click', async () => {
  const text = markdown();
  // Some browsers (and embedded ones) refuse or never answer: then show the text, selected, to copy by hand.
  const copied = await Promise.race([
    navigator.clipboard.writeText(text).then(
      () => true,
      () => false,
    ),
    new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 1000)),
  ]);
  if (copied) {
    copyButton.textContent = 'Copied: paste it in the chat';
    setTimeout(() => (copyButton.textContent = 'Copy for Claude'), 2000);
  } else {
    manual.hidden = false;
    manual.value = text;
    manual.focus();
    manual.select();
    copyButton.textContent = 'Press ⌘C (Ctrl+C) to copy';
    setTimeout(() => (copyButton.textContent = 'Copy for Claude'), 4000);
  }
});

/** The feedback as Markdown, for reading from the console or a test. */
(window as unknown as { feedbackMarkdown: () => string }).feedbackMarkdown = markdown;

// ---------- List and pins ----------

function render() {
  manual.hidden = true;
  mainButton.textContent = notes.length ? `Feedback (${notes.length})` : 'Feedback';
  list.replaceChildren();
  if (!notes.length) {
    const p = document.createElement('div');
    p.className = 'empty';
    p.textContent = 'No notes yet. Pick an element, or leave a note on the whole page.';
    list.append(p);
  }
  let i = 0;
  for (const page of [...new Set(notes.map((n) => n.page))]) {
    const g = document.createElement('div');
    g.className = 'group';
    g.textContent = page;
    list.append(g);
    for (const n of notes.filter((m) => m.page === page)) {
      i++;
      const item = document.createElement('div');
      item.className = 'item';
      const num = document.createElement('span');
      num.className = n.selector ? 'num' : 'num page';
      num.textContent = String(i);
      const body = document.createElement('div');
      const what = document.createElement('div');
      what.className = 'what';
      what.textContent = n.selector ? n.label : 'Whole page';
      const text = document.createElement('div');
      text.className = 'text';
      text.textContent = n.note;
      body.append(what, text);
      body.style.cursor = 'pointer';
      body.title = 'Edit';
      body.addEventListener('click', () => {
        const el = n.selector && n.page === here() ? document.querySelector(n.selector) : null;
        el?.scrollIntoView({ block: 'center' });
        openDraft(n, el?.getBoundingClientRect());
      });
      const x = document.createElement('button');
      x.className = 'x';
      x.type = 'button';
      x.title = 'Delete';
      x.textContent = '×';
      x.addEventListener('click', () => {
        notes = notes.filter((m) => m.id !== n.id);
        save();
      });
      item.append(num, body, x);
      list.append(item);
    }
  }
  placePins();
}

/** A numbered pin on each noted element of this page, kept on it as the page scrolls and changes. */
function placePins() {
  const numbered = notes.map((n, i) => ({ n, i: i + 1 })).filter(({ n }) => n.selector && n.page.split('#')[0] === location.pathname);
  pins.replaceChildren(
    ...numbered.flatMap(({ n, i }) => {
      let el: Element | null = null;
      try {
        el = document.querySelector(n.selector);
      } catch {
        return [];
      }
      const r = el?.getBoundingClientRect();
      if (!el || !r || (!r.width && !r.height)) return [];
      const pin = document.createElement('div');
      pin.className = 'pin';
      pin.textContent = String(i);
      pin.title = n.note;
      Object.assign(pin.style, { left: `${Math.min(innerWidth - 14, Math.max(14, r.left))}px`, top: `${Math.min(innerHeight - 14, Math.max(14, r.top))}px` });
      pin.addEventListener('click', () => openDraft(n, r));
      return [pin];
    }),
  );
}

addEventListener('scroll', placePins, true);
addEventListener('resize', placePins);
addEventListener('hashchange', render);
setInterval(placePins, 800);
// Notes written in another tab show up here too.
addEventListener('storage', (e: StorageEvent) => {
  if (e.key === KEY) {
    notes = load();
    render();
  }
});
render();
