// Built-in examples: titles, cloud order and look. Texts live in
// ../examples/<folder>/ (built by scripts/build-corpora.ts); tables of results
// in ../examples/data/<file>.csv, with a row per word and cloud.
import { LANGUAGES, type Language } from '../core/language.ts';
import type { CustomPalette, PaletteName } from '../core/palettes.ts';
import type { StormOptions } from '../core/storm.ts';
import type { FontId } from './font-list.ts';

/**
 * How an example looks when picked: the panel's controls are set to these,
 * and you can change any of them from there. Words per cloud go in steps of
 * 1, distinctiveness and size differences in steps of 0.1. Any share of
 * vertical words, cloud size and palette works: the panel keeps an example's
 * exact value until you move that control.
 */
export interface ExampleLook {
  font: FontId;
  /**
   * Extra words to leave out, on top of the stop list. Applied while the
   * example is loaded but not shown in the panel's "Ignore these words" field.
   */
  ignore: string[];
  /** Whose common words to leave out (default: English). */
  language?: Language;
  options: { palette: PaletteName | CustomPalette } & Pick<
    StormOptions,
    | 'markShared'
    | 'maxWords'
    | 'distinctiveness'
    | 'sizeExponent'
    | 'verticalShare'
    | 'width'
    | 'height'
    | 'seed'
  > &
    Partial<Pick<StormOptions, 'colorBy' | 'wordPadding'>>;
}

/** Where an example's documents or data come from. */
export interface ExampleSource {
  text: string;
  url: string;
  license: string;
}

interface ExampleBase {
  id: string;
  title: string;
  blurb: string;
  /** A couple of sentences on what this storm shows, for its look. */
  findings?: string;
  /** For the gallery: what this example shows off, in a few words. */
  tagline: string;
  /** Cloud order: file names without .txt, or the table's cloud names. */
  docs: string[];
  look: ExampleLook;
  /** Text for its poster; the title defaults to the example's. */
  poster?: { title?: string; subtitle?: string; footnote?: string; columns?: { tall?: number; wide?: number }; sections?: string };
  source: ExampleSource;
}

/** Documents from text files: ../examples/<folder>/<doc>.txt. */
export interface TextExample extends ExampleBase {
  kind: 'text';
  folder: string;
}

/** A table of results: ../examples/data/<csv>, read like a .csv you drop in. */
export interface TableExample extends ExampleBase {
  kind: 'table';
  csv: string;
}

export type Example = TextExample | TableExample;

/** Storm options for an example's look, before its table's categories. */
export function exampleOptions({ look }: Example): Partial<StormOptions> {
  return {
    mode: 'coordinated',
    ...look.options,
    extraStopwords: look.ignore,
    ...LANGUAGES[look.language ?? 'english'],
  };
}

export const EXAMPLES: Example[] = [
  {
    id: 'fairytales',
    kind: 'text',
    title: 'Fairy tales and fables',
    tagline: 'Bold for shared words, thin for the rest',
    source: { text: 'Project Gutenberg', url: 'https://www.gutenberg.org', license: 'public domain' },
    blurb:
      'Six classic collections, one cloud each: Grimm (German), Andersen (Danish), Perrault (French), Aesop’s fables (Greek), ' +
      'the Arabian Nights and Japanese folk tales. The bigger the word, the more that collection uses it.',
    findings:
      'Bold words are in more than one collection’s cloud, thin ones in just one. ' +
      '“King” is in every cloud except Andersen’s and Aesop’s, and Aesop’s animals have almost nothing in common with the rest.',
    folder: 'FairyTales',
    docs: ['Grimm', 'Andersen', 'Perrault', 'Aesop', 'Arabian Nights', 'Japanese Fairy Tales'],
    look: {
      font: 'fredoka',
      ignore: [],
      options: {
        palette: 'crayon',
        markShared: 'weight',
        maxWords: 40,
        distinctiveness: 0.4,
        sizeExponent: 1,
        verticalShare: 2 / 7,
        width: 560,
        height: 560,
        seed: 774012,
      },
    },
    poster: {
      subtitle: 'The top words of six classic collections of tales. Bold: in two or more collections’ clouds. Thin: in just one.',
      footnote: 'Texts: Project Gutenberg (public domain), all in English translation.',
    },
  },
  {
    id: 'shakespeare',
    kind: 'text',
    title: 'Shakespeare: tragedies and comedies',
    tagline: 'Six plays, side by side',
    source: { text: 'Project Gutenberg', url: 'https://www.gutenberg.org', license: 'public domain' },
    blurb: 'Three tragedies and three comedies, dialogue only.',
    findings:
      'A word has the same color and spot in every play. ' +
      '“Heart” is a top word in all six plays, and “heaven” only in the tragedies. “Love” is a top word in every play but Macbeth, where fear, blood and sleep take its place.',
    folder: 'Shakespeare',
    docs: ['Hamlet', 'Macbeth', 'Othello', 'A Midsummer Night’s Dream', 'Twelfth Night', 'Much Ado About Nothing'],
    look: {
      font: 'anton',
      // Elizabethan filler ("I pray you", "what's the matter?") that every play shares, so the shared themes show.
      ignore: [
        'good', 'man', 'men', 'speak', 'hear', 'mine', 'thus', 'show', 'hold',
        'pray', 'call', 'follow', 'matter', 'word', 'part', 'away', 'till',
      ],
      options: {
        palette: 'storm',
        markShared: 'none',
        maxWords: 40,
        distinctiveness: 0.3,
        sizeExponent: 1,
        verticalShare: 2 / 7,
        width: 640,
        height: 480,
        seed: 907488,
      },
    },
    poster: {
      subtitle: 'The top words of six plays’ dialogue: three tragedies, then three comedies. A word has the same spot and color in every play.',
      footnote: 'Texts: Project Gutenberg (public domain). Filler every play shares, like “good”, “speak” and “pray”, is left out.',
    },
  },
  {
    id: 'holmes',
    kind: 'text',
    title: 'The four Sherlock Holmes novels',
    tagline: 'Warm for shared words, cool for the rest',
    source: { text: 'Project Gutenberg', url: 'https://www.gutenberg.org', license: 'public domain' },
    blurb: 'Arthur Conan Doyle, 1887–1915.',
    findings:
      'Words in several novels’ clouds are in warm colors, and words in only one novel’s cloud in cool ones. ' +
      'Holmes sits in the middle of all four. Watson’s name only makes the top words in The Hound, where he does most of the investigating on his own.',
    folder: 'SherlockHolmes',
    docs: ['A Study in Scarlet', 'The Sign of the Four', 'The Hound of the Baskervilles', 'The Valley of Fear'],
    look: {
      font: 'abril',
      // Narrative filler that every novel shares and that would crowd Holmes out of the middle.
      ignore: ['man', 'hand', 'time', 'face'],
      options: {
        palette: 'parchment',
        markShared: 'warmth',
        maxWords: 40,
        distinctiveness: 0.6,
        sizeExponent: 1,
        verticalShare: 1 / 7,
        width: 640,
        height: 480,
        seed: 867959,
      },
    },
    poster: {
      subtitle: 'The top words of Arthur Conan Doyle’s four Holmes novels, 1887–1915. Warm colors: in two or more novels’ clouds. Cool: in just one.',
      footnote: 'Texts: Project Gutenberg (public domain).',
    },
  },
  {
    id: 'cuisines',
    kind: 'table',
    title: 'What the world cooks with',
    tagline: 'Colored by category',
    blurb: 'The ingredients of six regions’ recipes, from a study of about 56,000 recipes. The bigger the ingredient, the larger the share of that region’s recipes that use it.',
    findings:
      'Colors are kinds of ingredient, and bold ones are in two or more regions’ clouds, at the same spot in each. ' +
      'Garlic and onion are in every cloud. Sesame oil and sake are East Asia’s alone, turmeric and cumin lead South Asia, and olive oil and parmesan Southern Europe.',
    csv: 'cuisines.csv',
    docs: ['Latin American', 'Southern European', 'Middle Eastern', 'South Asian', 'Southeast Asian', 'East Asian'],
    look: {
      font: 'fraunces',
      ignore: [],
      options: {
        palette: { label: 'Kitchen', background: '#f3e8d0', colors: ['#b3361b', '#6e2d5e', '#8f6a00', '#5e3a1c', '#3f6e2a', '#2a5a6e', '#b25a00'] },
        colorBy: 'category',
        markShared: 'weight',
        maxWords: 30,
        distinctiveness: 0.6,
        sizeExponent: 1,
        verticalShare: 0.15,
        wordPadding: 0.04,
        width: 560,
        height: 480,
        seed: 730505,
      },
    },
    poster: {
      subtitle: 'Ingredients sized by the share of a region’s recipes that use them. Bold: in two or more regions’ top words.',
      footnote: 'Data: Ahn, Ahnert, Bagrow & Barabási, Flavor network and the principles of food pairing, Scientific Reports 2011 (CC BY 4.0)',
    },
    source: { text: 'Ahn et al., Flavor network and the principles of food pairing (2011)', url: 'https://www.nature.com/articles/srep00196', license: 'CC BY 4.0' },
  },
  {
    id: 'baby-names',
    kind: 'table',
    title: 'A century of American baby names',
    tagline: 'Colored by when each name peaked',
    blurb: 'The 30 most common names given to girls and boys in the US, every 20 years from the 1910s to the 2010s. The bigger the name, the more babies got it.',
    findings:
      'A name’s color is the decade it was most popular in, so the clouds turn from brown to purple. ' +
      'Mary tops the girls’ clouds until Jennifer in the 1970s, then Jessica and Emma. John, Robert and James lead the boys until Michael, and then Noah.',
    csv: 'baby-names.csv',
    // Girls' six decades, then boys': on the poster, girls on top and boys below.
    docs: ['Girls', 'Boys'].flatMap((sex) => ['1910s', '1930s', '1950s', '1970s', '1990s', '2010s'].map((d) => `${sex} · ${d}`)),
    look: {
      font: 'fraunces',
      ignore: [],
      language: 'none',
      options: {
        palette: { label: 'Census', background: '#f6efe1', colors: ['#6b4529', '#a3323f', '#9c6200', '#4c7a2c', '#1b6c86', '#5a3f98'] },
        colorBy: 'category',
        markShared: 'weight',
        maxWords: 30,
        distinctiveness: 0,
        sizeExponent: 1,
        verticalShare: 0,
        wordPadding: 0.04,
        width: 600,
        height: 480,
        seed: 102694,
      },
    },
    poster: {
      subtitle: 'The 30 most common girls’ and boys’ names, every 20 years. Color: the decade a name was most popular.',
      footnote: 'Source: US Social Security Administration; 2010s = 2010–2017.',
      // A row of girls under “Girls”, one of boys under “Boys”, each cloud named by its decade.
      sections: ' · ',
    },
    source: { text: 'US Social Security Administration', url: 'https://www.ssa.gov/oact/babynames/limits.html', license: 'public domain' },
  },
  {
    id: 'developers',
    kind: 'table',
    title: 'What developers work with, by role',
    tagline: 'Your own colors and font',
    blurb: 'The languages, frameworks, databases and clouds used by six kinds of developers in the Stack Overflow Developer Survey 2026. The bigger the name, the larger the share of that role using it.',
    findings:
      'Colors are kinds of technology, in the Nord editor theme. JavaScript, Python, SQL and Docker are in every cloud; ' +
      'Kubernetes and Terraform lead DevOps, Kotlin and Swift lead mobile, and C and C++ lead embedded and game developers.',
    csv: 'developers.csv',
    docs: ['Front-end', 'DevOps', 'Data & AI', 'Mobile', 'Embedded', 'Game'],
    look: {
      font: 'jetbrains',
      ignore: [],
      options: {
        palette: { label: 'Nord', background: '#2e3440', colors: ['#b48ead', '#d08770', '#8fbcbb', '#bf616a', '#a3be8c', '#ebcb8b', '#81a1c1'] },
        colorBy: 'category',
        markShared: 'weight',
        maxWords: 38,
        distinctiveness: 0.5,
        sizeExponent: 1,
        verticalShare: 0.12,
        wordPadding: 0.03,
        width: 500,
        height: 460,
        seed: 482006,
      },
    },
    poster: {
      subtitle: 'Stack Overflow Developer Survey 2026 · share of each role using a technology',
      footnote: 'Data: Stack Overflow Developer Survey 2026 (ODbL 1.0). Package managers and build tools left out; Data & AI = data scientists and AI/ML engineers.',
    },
    source: { text: 'Stack Overflow Developer Survey 2026', url: 'https://survey.stackoverflow.co/', license: 'ODbL 1.0' },
  },
  {
    id: 'dataviz-tools',
    kind: 'table',
    title: 'The tools of data visualization',
    tagline: 'Shares of a survey’s answers',
    blurb: 'Which tools people who make data visualizations use, by role, from the Data Visualization Society’s 2020 survey. The bigger the tool, the larger the share of that role using it.',
    findings:
      'Colors are kinds of tool, in matplotlib’s and d3’s default palette. Excel and Tableau are everywhere; ' +
      'designers and journalists reach for Illustrator, developers for D3.js and React, and scientists for Python, Plotly and Matplotlib.',
    csv: 'dataviz-tools.csv',
    docs: ['Analysts', 'Designers', 'Developers', 'Scientists', 'Journalists', 'Academics'],
    look: {
      font: 'inter',
      ignore: [],
      options: {
        palette: { label: 'tab10', background: '#fbfaf7', colors: ['#1f77b4', '#2ca02c', '#d62728', '#e06f0a', '#8c564b', '#ce6bb0', '#9467bd'] },
        colorBy: 'category',
        markShared: 'none',
        maxWords: 22,
        distinctiveness: 0.3,
        sizeExponent: 0.8,
        verticalShare: 0.1,
        wordPadding: 0.06,
        width: 560,
        height: 460,
        seed: 708658,
      },
    },
    poster: {
      subtitle: 'Which tools data visualizers use, by role: sized by the share of each role who use a tool.',
      footnote: 'Data: Data Visualization Society, 2020 Community Survey (Unlicense). Respondents: 371 analysts, 116 designers, 82 developers, 61 scientists, 38 journalists, 221 academics. Flourish and Datawrapper were write-ins, so undercounted.',
    },
    source: { text: 'Data Visualization Society, 2020 survey', url: 'https://github.com/data-visualization-society/data_visualization_survey', license: 'Unlicense' },
  },
];

/**
 * The fairy tales as separate clouds, for comparing with the storm (on the site and in the README).
 * Per separate cloud: its own seed, share of vertical words and size scale. An ordinary cloud
 * always puts its biggest word near the middle, so with one setting for all, "little" sat in
 * the same spot in Grimm, Andersen and Perrault. These were searched so shared words land in
 * different places and turn differently than in the storm and in each other.
 */
export const SEPARATE_LOOKS: Pick<StormOptions, 'seed' | 'verticalShare' | 'sizeExponent'>[] = [
  { seed: 191056, verticalShare: 1 / 2, sizeExponent: 1.2 },
  { seed: 485841, verticalShare: 3 / 7, sizeExponent: 0.9 },
  { seed: 646003, verticalShare: 1 / 7, sizeExponent: 1.3 },
  { seed: 671542, verticalShare: 5 / 14, sizeExponent: 1 },
  { seed: 784190, verticalShare: 1 / 2, sizeExponent: 1.1 },
  { seed: 675106, verticalShare: 2 / 7, sizeExponent: 0.8 },
];
