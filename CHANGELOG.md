# Changelog

Changes to the `wordstorms` npm package: the command line and the library.

## Unreleased

### Changed

- **Posters name shared columns once.** When every section is one row with the
  same cloud names, like "Girls" and "Boys" by decade, the names appear only
  over the first row.
- **A short footnote and the signature share a line** on posters when both fit.

### Added

- `--label-size <px>` on the command line sets the size of the poster's
  cloud names. Titles, margins and gaps scale with it, so a smaller size
  leaves more of the poster to the clouds.

## 0.3.0 (2026-12-01)

### Changed

- **Ties between equally used words go to the more distinctive one.** In short
  texts most words are used once, and they used to be kept alphabetically, so
  clouds filled up with words like "abundantly" and "acknowledged". Now the
  word this document uses more than the others wins, then the one that comes
  first in the text. Layouts made with the same seed change. Set
  `tieBreak: 'alphabetical'` (or `--tie-break alphabetical`) for the old order.
- **Rounder, fuller clouds with big words in the middle.** Words start near the
  center, big words pull harder toward it and small words give way to them,
  so clouds fill more of their outline (about 0.53 → 0.60 of the convex hull
  on table data) and the biggest words are no longer pushed to the edges.
  Every layout changes, including the same seed's.
- **Shared words keep their order across clouds.** A new force keeps a pair of
  shared words the way round most clouds have them (left/right, above/below),
  so clouds look alike even where exact spots drift. Pairs that swap between
  clouds dropped from about 7% to 5.5% on table data. Copies of a word sit a
  little further apart on average (`sharedOffset`), in exchange.
- `defaultScore`, and so `bestStorm` and `--tries`, now also prefers layouts
  that keep shared words in order.

### Added

- `tieBreak` option (`keyness` or `alphabetical`) and `--tie-break` on the
  command line.
- **Data that isn't text.** A `.csv` with a row per cloud and word
  (`cloud,word,weight,category,color`) makes a whole storm, on the command
  line and on the site; `docsFromCsv` and `tableToDocs` in the library. Without
  a weight column every row counts 1.
- **Color by meaning.** `colorBy: 'category'` colors words by `categories`
  (word → category), with `categoryColors` for chosen colors, and
  `colorBy: 'peak'` by the cloud a word is most prominent in. `storm.legend`
  says what the colors mean. `--color` on the command line, "Color words by"
  on the site.
- Your own palettes: `palette: { background, colors }`, or `--colors` and
  `--background`.
- Palettes `nord`, `solarized`, `solarized-dark`, `gruvbox`, `dracula`,
  `catppuccin`, `okabe-ito` (told apart with any color blindness), `viridis`
  and `riso`.
- Fonts `inter`, `jetbrains` (JetBrains Mono), `barlow` (condensed), `space` (Space Grotesk),
  `unbounded` (wide), `garamond`, `dmserif` and `marker` (handwritten).
- `wordPadding` (`--padding`): room around every word, so neighbors don't
  run together.
- `stats.orderFlips`: how often shared words swap places between clouds.
- `stats.fill`, how much of the frame the words fill, and `bestStorm`
  (`--tries`), which tries several seeds and keeps the most compact,
  best-aligned layout.
- Posters: every cloud on one picture with its name and note, a legend and a
  title (`layoutPoster`, `posterToSvg`, `drawPoster`, `posterToPng`;
  `--format poster`; a Poster download on the site). Tall posters for phones
  or wide ones for screens (`shape`, `--shape`), with text sized by the
  poster's width and wrapped, and signed (`signature`, `--signature`).
  Sections (`sections`, `--sections`): clouds named like `Girls · 1910s` go
  in rows under a "Girls" heading, labeled `1910s`.
  In `posterToSvg`, words carry `data-word` and legend entries `data-legend`
  (their color), so a page can highlight them.
  Documents take an optional `note`.
- Site: separate pages for the front page (an introduction and a gallery of
  examples), each example (`examples/<id>/`, with its own share picture) and
  Make your own (`create/`, an editor that fills the window). Four examples
  made from tables of results (cuisines, baby names, developers' tools, data
  visualization tools). Examples are shown full width with one Download menu
  (including an example's table) and Customize. Every example opens on its
  poster, drawn live (tall on phones, wide on screens), and can switch to its
  clouds (`#clouds` links to them). A Poster dialog picks tall or
  wide and sets the title and small print.
- `--example` runs the site's table examples too (`cuisines`, `baby-names`,
  `developers`, `dataviz-tools`), with their poster text.
- Two more fonts, Inter and JetBrains Mono; Fraunces is now drawn heavier (800, with
  400 for light words).
- `registerFont` in `wordstorms/node`, and `--font-file` on the command line.
- `shares` and `aboveAverage`, for turning counts and ratings into storms
  that compare well.

### Fixed

- Some storms came out as specks: every word a fraction of a pixel tall, in a
  sliver of the frame. Two shared words stacked exactly on each other were
  pushed the same way, together, for the whole force phase, shoving another
  word far off, and the storm was then shrunk to fit it in. Such words are now
  pushed apart. This hit several percent of seeds with some word-weight
  documents. Storms that already laid out well are unchanged.
- A force phase that stops at `maxForceIterations` without settling now falls
  back to the shared words' positions from before it, instead of keeping
  wherever they had drifted. `stats.forceConverged` is false then, and the
  command line and the site warn about it.

## 0.2.1 (2026-11-24)

### Changed

- Package metadata only: a clearer description and more keywords, so the
  package is easier to find on npm. No code changes.

## 0.2.0 (2026-11-24)

### Added

- **The library is on npm.** `import { generateStorm } from 'wordstorms'` works
  in browsers and workers (text is measured with an `OffscreenCanvas` by
  default). `wordstorms/node` measures with `@napi-rs/canvas` and adds
  `cloudToPng`. Type declarations are included.
- Documents can be word weights made elsewhere, `{ name, words: { economy: 45 } }`,
  instead of text. On the command line, give `.json` files of word counts.
- Spanish and Catalan: `--language english|spanish|catalan|none` on the command
  line and the site, and the `stopwords`, `morphology` and `minWordLength`
  options. `none` keeps every word as written.
- `storm.stats` measures the layout: `sharedOffset` (how far apart shared
  words' copies are), `selectedWords` and `placedWords`, `overlap` and
  `forceConverged`.
- `storm.options` records every option a storm was made with. Saved JSON
  (`stormToJson`) also records the version and font.
- Command line: `--version`, `--no-crop` and `--scale`.
- Site: paste text as a document, and pick the language.

### Fixed

- tf-idf combined with keyness gave `NaN` weights, and tf-idf brought back
  words in every document as filler when a cloud had nothing else.
- A field too small for any word (such as `--size 0x0`) made the layout loop
  forever. Words now stop shrinking at 10% of their size, and what still
  doesn't fit is reported in `skipped`.
- Saved JSON used a different frame from the SVG, PNG and HTML files.
- A decomposed accent (`e` + U+0301) split a word in two.
- Invalid options and command-line values fail with a short message naming
  the problem.

## 0.1.1

- New npm README.

## 0.1.0

- First release: the `wordstorms` command line.
