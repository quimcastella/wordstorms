# Word Storms

[![npm](https://img.shields.io/npm/v/wordstorms)](https://www.npmjs.com/package/wordstorms)
[![License: Apache 2.0](https://img.shields.io/badge/license-Apache%202.0-blue)](LICENSE.txt)
[![CI](https://github.com/quimcastella/wordstorms/actions/workflows/web.yml/badge.svg)](https://github.com/quimcastella/wordstorms/actions/workflows/web.yml)

**Word clouds that line up, so you can compare documents.** A word storm is a
set of word clouds, one per document, made together. Words the documents share
get similar positions and the same color and angle in every cloud, so you can
see at a glance what the documents have in common and what sets each one
apart. Use it to compare books, chapters, speeches, papers, survey answers or
any other collection of texts.

You can try it at [wordstorms.org](https://wordstorms.org). The site runs in
the browser, so documents are not uploaded anywhere.

![A word storm of six collections of fairy tales and fables](docs/images/fairytales.png)

Six collections of fairy tales and fables. Bold words are in more than one
collection's cloud and sit in the same spot in each: *little* in Grimm,
Andersen and Perrault, *king* in four of the six. Thin words are in only one
collection's cloud, like the lion, wolf and fox of Aesop's fables. Clouds
that look alike come from collections that use similar words, and a cloud that
looks different comes from a collection that doesn't. Aesop's cloud is almost
all thin words: its fables are about animals, not kings and princesses.

## Why not separate word clouds?

![The same three collections as separate word clouds, where shared words land in different places, and as a word storm, where they line up](docs/images/comparison.png)

Ordinary word clouds are laid out one at a time. *Little* and *good* are in
all three of these clouds and *king* in two, but in the separate clouds (top)
they land in different places, at different angles and in different colors,
so comparing the clouds means hunting for each word. In the word storm (bottom)
each sits in about the same spot, with the same color and angle, in every
cloud. Your eye can skip what the collections share and go straight to what
differs: Andersen's *Gerda* and *Kay*, Perrault's *ogre* and *Cinderella*.

## Quick start

**In a browser:** go to [wordstorms.org](https://wordstorms.org), pick an
example from the gallery, or drop in your own `.txt` files, a `.csv` of
results (see [Data that isn't text](#data-that-isnt-text)) or paste text.
Every example has its own page, like
[wordstorms.org/examples/cuisines/](https://wordstorms.org/examples/cuisines/),
and Customize opens it with its settings, to change them or swap in your own
files while keeping its font and colors. Examples open on their poster, with
a switch to see just the clouds. On both, hover over or tap a word to find it
in every cloud, and pick a color in the legend to see all its words. In Make your own, Look ›
Layout switches between a word storm and separate clouds, to compare.

**On the command line**, with [Node.js](https://nodejs.org) 22.18 or newer:

```bash
npx wordstorms --example holmes
```

Open `wordstorm/index.html` in your browser to explore the four Sherlock
Holmes novels. To compare your own documents:

```bash
npx wordstorms path/to/folder
```

Each `.txt` or `.md` file becomes a cloud. [Command line](#command-line) lists
every option, and [Use it as a library](#use-it-as-a-library) shows the
TypeScript API.

## Reading a word storm

| What you see | What it means |
|---|---|
| Word size | How much this document uses the word, relative to the other words in its own cloud. Weights are normalized per cloud, so compare sizes within a cloud, not raw counts across clouds |
| Position | A word that's in several clouds sits in about the same spot in each, so you can find it, and keeps its place relative to the other shared words: if *python* is above *sql* in one cloud, it is above it in the others. Avoiding collisions, and moving big words to the middle, can nudge the copies apart a little |
| Color and angle | The same in every cloud for a shared word |
| Bold and thin (`--mark weight`) | Bold words are in more than one cloud, thin words in only this one |
| A word missing from a cloud | Not among that document's top words. It may still be in the document |

"Shared" is about the clouds, not the documents. A word counts as shared when
it makes the top words of two or more documents, so a word every document
uses, but only one uses often, shows up in just that document's cloud.
Raise `--words` to see more of each document's vocabulary.

![A word storm of three Shakespeare tragedies and three comedies](docs/images/shakespeare.png)

Three tragedies (top) and three comedies (bottom), dialogue only. *Heart* is
a top word in all six plays, and *heaven* only in the tragedies. *Love* is a
top word in every play but Macbeth, where *fear*, *blood* and *sleep* take its
place.

Word storms come from the paper
[*Word Storms: Multiples of Word Clouds for Visual Comparison of Documents*](https://arxiv.org/abs/1301.0503)
by Quim Castella and Charles Sutton (WWW 2014). This repository has the code
behind the site, a command-line tool, and a TypeScript library.

## Command line

[`wordstorms`](https://www.npmjs.com/package/wordstorms) on npm makes a storm
from text files. It writes one SVG and one PNG per cloud into `./wordstorm`,
all the same size so shared words line up when you stack them, plus an
`index.html` that shows the clouds side by side (hover a word to find it in
every cloud). It needs only [Node.js](https://nodejs.org) 22.18 or newer, not
a clone. `npx` downloads and runs it:

```bash
# One cloud per file in a folder
npx wordstorms path/to/folder

# Some files, with options
npx wordstorms a.txt b.txt c.txt --words 40 --distinct 30 --palette ocean --out my-storm

# A built-in example, in its own look
npx wordstorms --example holmes
```

If you use it often, install it once to get a `wordstorms` command:

```bash
npm install -g wordstorms
wordstorms path/to/folder
```

From a clone (see [Development](#development)),
`npm run storm -- <same arguments>` in `web/` runs the source directly; paths
are relative to where you run it.

| Option | What it does | Default |
|---|---|---|
| `-o, --out <dir>` | Where to write the files | `./wordstorm` |
| `-f, --format <list>` | Any of `svg`, `png`, `html`, `json` and `poster`, comma-separated. `storm.json` has every word's position in the same frame as the images, plus the version, font and full options used. `poster` writes `poster.svg` and `poster.png`: every cloud on one picture with its name, a legend for the colors and `--title`, `--subtitle` and `--footnote` | `svg,png,html` |
| `--separate` | Lay out each cloud on its own, like an ordinary word cloud, instead of as a storm | |
| `--no-crop` | Keep the full `--size` frame; by default every file is cropped to the words, all to the same frame | |
| `--scale <n>` | PNG pixels per layout pixel, 0.25–8 | 2 |
| `-w, --words <n>` | Words per cloud; common words ("the", "and", "said") are left out, see `--language` | 35 |
| `-d, --distinct <0-100>` | Favor words a document uses more than the others, in %. Unlike tf-idf, words every document uses can still appear, so there are shared words to line up | 20 |
| `--contrast <0.1-3>` | Size differences: 1 is the original scale, higher is more dramatic (the site's slider covers 0.5–1.5) | 1 |
| `--vertical <0-1>` | Share of vertical words | 0.29 |
| `--mark <how>` | Set shared words apart: `none`, `weight` (words in only one cloud are drawn thin) or `warmth` (warm colors for words in several clouds) | `none` |
| `-p, --palette <name>` | `storm`, `ocean`, `sunset`, `crayon`, `forest`, `midnight`, `parchment`, `ink`, `nord`, `solarized`, `solarized-dark`, `gruvbox`, `dracula`, `catppuccin`, `okabe-ito`, `viridis`, `riso`, `classic` | `storm` |
| `--colors <list>` | Your own word colors instead of the palette's, like `"#b3361b,#3f6e2a,#5e3a1c"` | |
| `--background <color>` | Your own background, like `"#f3e8d0"` | |
| `--color <how>` | How words get colors: `random`, `category` (from a CSV's category column; the default when there is one) or `peak` (the cloud a word is most prominent in, as a ramp of `--colors` from the first cloud to the last) | `random` |
| `--font <id>` | `oswald`, `bricolage`, `anton`, `fraunces`, `zilla`, `playfair`, `abril`, `fredoka`, `barlow`, `space`, `unbounded`, `garamond`, `dmserif`, `marker`, `inter`, `jetbrains`, `system` | `oswald` |
| `--font-file <file>` | A font file (`.ttf`, `.otf`, `.woff`, `.woff2`) instead of `--font`. Repeat it for each weight as `file:weight`, like `--font-file Bold.ttf:700 --font-file Light.ttf:300`: words use the heaviest, and with `--mark weight` unshared words the lightest | |
| `--padding <em>` | Room around every word, 0–1 of its size, so neighbors don't run together. 0.04 is a thin gap | 0 |
| `--tries <n>` | Lay the storm out with `n` layout numbers from `--seed` on and keep the most compact, best aligned one (shared words in the same spots and the same order); it prints the number to use again | 1 |
| `--size <WxH>` | Cloud size in pixels | `640x480` |
| `--language <name>` | `english`, `spanish`, `catalan` or `none`: which common words to leave out and how to clean up word forms. `none` keeps every word as written, single letters included | `english` |
| `--ignore <words>` | Extra words to leave out, comma-separated | |
| `-s, --seed <n>` | Layout number; the same number gives the same layout | 123456 |
| `--title`, `--subtitle`, `--footnote <text>` | Text for the poster | |
| `--shape tall\|wide` | Poster for phones held upright (`tall`: about two columns, big text) or for screens and slides (`wide`: more columns than rows, text sized for a screen) | `tall` |
| `--columns <n>` | Clouds per row on the poster | from `--shape` |
| `--sections <sep>` | Split cloud names at `<sep>` into a poster section and a name: with `" · "`, clouds named `Girls · 1910s` go in rows under a "Girls" heading, labeled `1910s` | |
| `--signature <text>` | Credit line at the poster's bottom right; `""` for none | Made with Word Storms · wordstorms.org |
| `--example <id>` | Use a built-in example's documents and look instead of files; other options override it | |
| `-v, --version` | Show the version | |

Folders are read for `.txt` and `.md` files, and each file name becomes its
cloud's title. To use word counts from your own pipeline, give `.json` files
like `{"economy": 45, "health": 18}` by name instead, or one `.csv` file with
every cloud in it (see below). SVGs embed their font, so they look the same
anywhere.

## Data that isn't text

A storm doesn't need text: any table of words with weights works, like
survey answers, ingredients by cuisine, technologies by job or names by
decade. Give it as a `.csv` with a header row and one row per cloud and word:

```csv
cloud,word,weight,category,color
South Asian,cumin,0.60,spices,#b3361b
South Asian,cilantro,0.29,herbs,#3f6e2a
East Asian,soy sauce,0.54,sauces,#5e3a1c
East Asian,cilantro,0.12,herbs,#3f6e2a
```

`weight` is optional: without it every row counts 1, so a file with a row per
survey answer becomes counts. `category` colors words by kind and adds a
legend, and `color` sets a category's color. Columns can also be called
`document` or `group`, `term` or `item`, `count` or `value`, and `kind` or
`type`, in any order.

```bash
npx wordstorms cuisines.csv -f poster --title "What the world cooks with" \
  --font fraunces --background "#f3e8d0" --vertical 0 --padding 0.04 --tries 12
```

The site's four table examples are in [examples/data/](examples/data/), with
where each comes from; `npx wordstorms --example cuisines -f poster` (or
`baby-names`, `developers`, `dataviz-tools`) makes one with its own look and
poster text.

For clouds in an order, like decades, `--color peak` colors each word by the
cloud where it's most prominent, so each cloud shows which words are its own
and which it carries over. `--colors` sets the ramp, from the first cloud's
color to the last.

Ratings need one more step. If every product is scored on the same qualities,
every cloud has the same words and the clouds look alike. Keep how far each
product is above the average instead, with `aboveAverage` from the library:
each cloud then shows what sets that product apart.

## Use it as a library

The same package is a TypeScript library (types included):

```bash
npm install wordstorms
```

In Node.js, import from `wordstorms/node`, which measures text with
[`@napi-rs/canvas`](https://www.npmjs.com/package/@napi-rs/canvas) and can
draw PNGs:

```ts
import { generateStorm, stormToSvg, cloudToPng } from 'wordstorms/node';

const storm = generateStorm(
  [
    { name: 'Hamlet', text: hamlet },
    { name: 'Macbeth', text: macbeth },
    // Or word counts from your own pipeline:
    { name: 'Survey', words: { economy: 45, education: 32, health: 18 } },
  ],
  { maxWords: 40, distinctiveness: 0.3 },
);
const svg = stormToSvg(storm); // every cloud in a grid; cloudToSvg draws one
const png = cloudToPng(storm.clouds[0], storm.width, storm.height, { background: storm.background });
```

In the browser or a web worker, import from `wordstorms`: it has no Node.js
or DOM dependency and measures text with an `OffscreenCanvas` by default. To
use a font of your own, load it first and pass a measurer:
`generateStorm(docs, options, createCanvasMeasurer((w, h) => new OffscreenCanvas(w, h), '"My Font"'))`,
and give the same font to `cloudToSvg`. In Node.js, `registerFont(files, 'My Font')`
loads font files for you.

Tables of results and posters, in Node.js:

```ts
import { readFileSync, writeFileSync } from 'node:fs';
import { bestStorm, createNodeMeasurer, docsFromCsv, posterToPng, registerFont } from 'wordstorms/node';

registerFont(['Fraunces-800.woff2', 'Fraunces-400.woff2'], 'Fraunces');
const font = { family: '"Fraunces"', weight: 800, lightWeight: 400 };
const { docs, categories, categoryColors } = docsFromCsv(readFileSync('cuisines.csv', 'utf8'));
const storm = bestStorm(
  docs,
  {
    colorBy: 'category', categories, categoryColors,
    palette: { background: '#f3e8d0', colors: [] },
    markShared: 'weight', verticalShare: 0, wordPadding: 0.04,
  },
  { tries: 12 }, // keep the most compact of 12 layouts
  createNodeMeasurer(font),
);
writeFileSync('poster.png', posterToPng(storm, { font, title: 'What the world cooks with' }));
```

Every option has a default. [`StormOptions`](web/src/core/storm.ts) documents
each one, and `resolveOptions` returns them all with defaults filled in, or
throws on an invalid value:

| Kind | Options |
|---|---|
| Basic | `maxWords` (35), `width` × `height` (640×480), `seed`, `mode` (`coordinated` or `independent`) |
| Words | `stopwords`, `morphology` and `minWordLength` (or one of `LANGUAGES`), `extraStopwords`, `excludeNumbers`, `textCase`, `weighting` (`tf` or `tfidf`), `distinctiveness`, `tieBreak` (`keyness` or `alphabetical`) |
| Look | `palette` (a name, or your own `{ background, colors }`), `colorBy` (`random`, `category` or `peak`), `categories` and `categoryColors`, `markShared`, `fadeCommonWords`, `verticalShare`, `wordPadding`, `sizeExponent`, `minFontSize` and `maxFontSize` |
| Layout | `tolerance`, `maxIterations`, `maxForceIterations` |

`storm.stats` measures the result, including how far apart shared words'
copies ended up (`sharedOffset`), how often shared words swap places between
clouds (`orderFlips`), how much of the frame the words fill
(`fill`) and whether everything fit. See
[ALGORITHM.md](ALGORITHM.md#measuring-a-layout). `bestStorm` tries several
seeds and keeps the best by `defaultScore` or a score of yours.
`storm.legend` says what the colors mean with `colorBy: 'category'` or
`'peak'`. A document's `note` ("n = 478") stays on its cloud for posters.

`PAPER_OPTIONS` gives the settings used in the paper
(`generateStorm(docs, { ...PAPER_OPTIONS })`). `cropStorm` trims the clouds to
a shared frame for saving, `stormToJson` saves the layout with the options
that made it, `cloudFileNames` gives safe file names, `drawCloud` draws a
cloud on a canvas, and `stormToHtml` makes the side-by-side page.
`layoutPoster` lays out a poster (title, clouds with names and notes, legend,
footnote) that `posterToSvg`, `drawPoster` and, in Node.js, `posterToPng` draw.
Its text is sized by the poster's width, so it stays readable when the poster
is shrunk to fit a phone.
For data, `docsFromCsv` and `tableToDocs` read tables, `shares` turns weights
into shares of the total, and `aboveAverage` keeps what sets each document
apart.
[web/scripts/storm.ts](web/scripts/storm.ts) is a complete Node example.

## How it works

1. **Pick the words.** Each document's most frequent words, minus common ones,
   optionally boosted by how much more this document uses them than the others.
2. **Line up shared words.** A word that appears in several documents moves to
   the average of its positions, cloud by cloud, until positions settle.
3. **Tidy up.** A force layout pulls each word toward its position in similar
   documents and keeps shared words in the same order across clouds. It
   pushes overlapping words apart, with small words giving way to big ones,
   and pulls words to the middle, big ones hardest, so clouds are compact.
4. **Fill in.** Words in only one cloud go in last, around the shared ones.

[ALGORITHM.md](ALGORITHM.md) has the full algorithm, what a word storm can and
can't tell you, and where this implementation differs from the one used for
the paper.

## Development

You need [Node.js](https://nodejs.org) 22.18 or newer. Everything lives in
`web/`, and the `npm run` commands below run from there.

```bash
git clone https://github.com/quimcastella/wordstorms.git
cd wordstorms/web
npm install
```

`npm run dev` starts the site at http://localhost:5173. Each example has its
own page at `examples/<id>/` (ids in [example-list.ts](web/src/app/example-list.ts)),
and Make your own is at `create/`, or `create/?from=<id>` to start from an
example. They're all `index.html`, told apart on `<html data-page>`; a small
plugin in [vite.config.ts](web/vite.config.ts) serves them in development and
writes them, with each example's title and share picture, and the sitemap
into the build. `npm run preview` serves the build. Old `?example=<id>` and
`#create` links still work.

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run storm -- …` | Makes a storm from text files (see [Command line](#command-line)) |
| `npm run build:cli` | Bundles the command line into `web/dist-cli/` for publishing (`npm publish` runs it) |
| `npm run build:lib` | Compiles the library into `web/dist-lib/` for publishing (`npm publish` runs it too) |
| `npm test` | Unit and layout tests |
| `npm run typecheck` | TypeScript checks |
| `npm run render-examples` | Renders the examples to PNG in `web/out/examples/`, and the gallery pictures and share cards in `web/public/gallery/` |
| `npm run build-corpora` | Rebuilds the example texts from Project Gutenberg |
| `npm run build` | Production build in `web/dist/` |

Where things are:

| Path | What's there |
|---|---|
| [web/src/index.ts](web/src/index.ts), [web/src/node.ts](web/src/node.ts) | The library's entry points, `wordstorms` and `wordstorms/node` |
| [web/src/core/](web/src/core/) | Word choice, collision detection and layout (no DOM); colors in [palettes.ts](web/src/core/palettes.ts), where a test checks every color has 3:1 contrast with its background |
| [web/src/render/](web/src/render/) | Drawing clouds as SVG or on a canvas, and saving them as separate files |
| [web/src/app/](web/src/app/), [web/index.html](web/index.html) | The site. Each example's look (font, colors, settings, layout number, hidden ignore list) and its note are in [example-list.ts](web/src/app/example-list.ts); fonts ([Fontsource](https://fontsource.org) packages) in [font-list.ts](web/src/app/font-list.ts) and [fonts.ts](web/src/app/fonts.ts) |
| [web/scripts/](web/scripts/) | Command line, example rendering, corpus building |
| [web/test/](web/test/) | Tests |
| [examples/](examples/) | The example texts, and the example tables in [examples/data/](examples/data/) |
| [docs/images/](docs/images/) | Images for this README |
| [archive/](archive/) | Keepsakes from the original 2012 Java version; the full code is at the `java-original` tag |

After changing an example or the layout, run `npm run render-examples` to check
how they all look, to redraw the gallery's pictures and to lay the examples out
again in `web/public/layouts/`. The site shows those layouts and pictures as
they are: browsers measure text a little differently from Node and from each
other, so an example laid out again in a browser, even with the same layout
number, would come out another way. A test fails while the layouts are out of
date: their look, layout number and words anywhere, and their word positions on
the Node.js version that made them (its floating-point maths can differ from
another version's in the last bits). The README images are `fairytales.png`, `shakespeare.png` and
`comparison.png` from `web/out/examples/` after that run, copied to
`docs/images/`. The example texts
are public domain, from Project Gutenberg; `npm run build-corpora` downloads
and cleans them again (it strips the Gutenberg boilerplate and, for plays,
speaker names and stage directions).

## Research and citing

To make a figure again, keep its `storm.json` (`--format json`, or JSON on the
site). It records the version, font and every option, seed included. The same
version, font, documents and options give the same layout; a different font
or version may not. [ALGORITHM.md](ALGORITHM.md#limitations) lists what to
keep in mind when you read a word storm as evidence.

If you use word storms in your work, please cite the paper (GitHub's "Cite
this repository" uses [CITATION.cff](CITATION.cff)):

```bibtex
@inproceedings{castella2014wordstorms,
  title     = {Word Storms: Multiples of Word Clouds for Visual Comparison of Documents},
  author    = {Castella, Quim and Sutton, Charles},
  booktitle = {Proceedings of the 23rd International Conference on World Wide Web (WWW)},
  year      = {2014},
  note      = {arXiv:1301.0503}
}
```

## License

Apache 2.0. See [LICENSE.txt](LICENSE.txt). The fonts are open-source Google
Fonts, served with Fontsource. English stop words come from cue.language by
Jonathan Feinberg (Apache 2.0). The example texts are in the public domain.
