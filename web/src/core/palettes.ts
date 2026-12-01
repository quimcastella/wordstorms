/**
 * Color palettes. Each one comes with the background it was designed for; every
 * color has at least 3:1 contrast against it (the WCAG bar for large text).
 */
export interface Palette {
  label: string;
  background: string;
  /** Empty means random HSB colors, as in the original version. */
  colors: string[];
  /**
   * For marking shared words by warmth: words several documents share take a
   * warm color, words only one uses a cool one. Empty (with `colors`) means
   * random HSB colors in warm and cool hue ranges.
   */
  warm: string[];
  cool: string[];
}

export const PALETTES = {
  storm: {
    label: 'Storm',
    background: '#ffffff',
    colors: ['#1d3557', '#2a6f97', '#d62839', '#e07a1f', '#1b8a7a', '#6d597a', '#b5485d', '#264653', '#8a5a00'],
    warm: ['#d62839', '#e07a1f', '#b5485d', '#c2185b', '#8a5a00'],
    cool: ['#1d3557', '#2a6f97', '#1b8a7a', '#264653', '#6d597a'],
  },
  ocean: {
    label: 'Ocean',
    background: '#f6fafb',
    colors: ['#03045e', '#023e8a', '#0369a1', '#00789e', '#0b525b', '#006466', '#1e6091'],
    // Coral accents, since the palette itself has no warm colors.
    warm: ['#c2410c', '#d1495b', '#b5485d'],
    cool: ['#03045e', '#023e8a', '#0369a1', '#00789e', '#0b525b', '#006466', '#1e6091'],
  },
  sunset: {
    label: 'Sunset',
    background: '#fff9f4',
    colors: ['#7b2cbf', '#c9184a', '#e0294f', '#c2410c', '#b91c1c', '#9d0208', '#a4133c'],
    warm: ['#c9184a', '#e0294f', '#c2410c', '#b91c1c', '#9d0208', '#a4133c'],
    cool: ['#7b2cbf', '#5a189a', '#3c096c', '#4c3a8c'],
  },
  crayon: {
    label: 'Crayon',
    background: '#fffcf2',
    colors: ['#e63946', '#1c7ed6', '#e8590c', '#7048e8', '#2f9e44', '#ff006e', '#1098ad', '#c2255c', '#099268'],
    warm: ['#e63946', '#e8590c', '#ff006e', '#d9480f', '#c2255c'],
    cool: ['#1c7ed6', '#099268', '#7048e8', '#1098ad', '#2f9e44'],
  },
  forest: {
    label: 'Forest',
    background: '#fbfaf5',
    colors: ['#283618', '#4f5d2f', '#a0522d', '#8a6d1d', '#344e41', '#3f6b3a', '#6b4423'],
    warm: ['#a0522d', '#8a6d1d', '#6b4423', '#b4541a'],
    cool: ['#283618', '#4f5d2f', '#344e41', '#3f6b3a', '#2f5d62'],
  },
  midnight: {
    label: 'Midnight',
    background: '#0f172a',
    colors: ['#f8fafc', '#7dd3fc', '#fda4af', '#fde68a', '#86efac', '#c4b5fd', '#fdba74'],
    warm: ['#fda4af', '#fde68a', '#fdba74', '#f9a8d4'],
    cool: ['#7dd3fc', '#86efac', '#c4b5fd', '#f8fafc'],
  },
  parchment: {
    label: 'Parchment',
    background: '#efe4ca',
    colors: ['#9b1d20', '#a4461a', '#7d5200', '#6b3e26', '#1f3a5f', '#2f5d4a', '#3e4c59', '#4a3f5c'],
    // Aged paper: oxblood, rust, ochre and sepia inks for shared words; navy, bottle green and slate for the rest.
    warm: ['#9b1d20', '#a4461a', '#7d5200', '#6b3e26'],
    cool: ['#1f3a5f', '#2f5d4a', '#3e4c59', '#4a3f5c'],
  },
  ink: {
    label: 'Ink',
    background: '#ffffff',
    colors: ['#0b132b', '#1c2541', '#3a506b', '#4a5568'],
    // Red-ink accents for shared words.
    warm: ['#9b2335', '#a8461b'],
    cool: ['#0b132b', '#1c2541', '#3a506b', '#4a5568'],
  },
  nord: {
    label: 'Nord',
    background: '#2e3440',
    // Nord's Snow Storm, Frost and Aurora colors on its Polar Night.
    colors: ['#88c0d0', '#bf616a', '#ebcb8b', '#a3be8c', '#b48ead', '#d08770', '#81a1c1', '#eceff4'],
    warm: ['#bf616a', '#d08770', '#ebcb8b', '#b48ead'],
    cool: ['#88c0d0', '#8fbcbb', '#81a1c1', '#a3be8c', '#eceff4'],
  },
  solarized: {
    label: 'Solarized',
    background: '#fdf6e3',
    // Solarized's accents on base3. Yellow, cyan and green are a touch darker, to reach 3:1.
    colors: ['#268bd2', '#dc322f', '#a88300', '#d33682', '#259a8f', '#cb4b16', '#6c71c4', '#7a9200', '#586e75'],
    warm: ['#dc322f', '#cb4b16', '#a88300', '#d33682'],
    cool: ['#268bd2', '#259a8f', '#6c71c4', '#7a9200', '#586e75'],
  },
  'solarized-dark': {
    label: 'Solarized dark',
    background: '#002b36',
    colors: ['#268bd2', '#dc322f', '#b58900', '#d33682', '#2aa198', '#cb4b16', '#6c71c4', '#859900', '#93a1a1'],
    warm: ['#dc322f', '#cb4b16', '#b58900', '#d33682'],
    cool: ['#268bd2', '#2aa198', '#6c71c4', '#859900', '#93a1a1'],
  },
  gruvbox: {
    label: 'Gruvbox',
    background: '#282828',
    colors: ['#fb4934', '#b8bb26', '#fabd2f', '#83a598', '#d3869b', '#8ec07c', '#fe8019', '#ebdbb2'],
    warm: ['#fb4934', '#fabd2f', '#fe8019', '#d3869b'],
    cool: ['#83a598', '#8ec07c', '#b8bb26', '#ebdbb2'],
  },
  dracula: {
    label: 'Dracula',
    background: '#282a36',
    colors: ['#ff79c6', '#bd93f9', '#8be9fd', '#50fa7b', '#ffb86c', '#ff5555', '#f1fa8c', '#f8f8f2'],
    warm: ['#ff79c6', '#ffb86c', '#ff5555', '#f1fa8c'],
    cool: ['#bd93f9', '#8be9fd', '#50fa7b', '#f8f8f2'],
  },
  catppuccin: {
    label: 'Catppuccin',
    background: '#1e1e2e',
    // Mocha.
    colors: ['#f38ba8', '#89b4fa', '#fab387', '#a6e3a1', '#cba6f7', '#f9e2af', '#94e2d5', '#f5c2e7'],
    warm: ['#f38ba8', '#fab387', '#f9e2af', '#eba0ac'],
    cool: ['#89b4fa', '#a6e3a1', '#cba6f7', '#94e2d5', '#74c7ec'],
  },
  'okabe-ito': {
    label: 'Okabe-Ito',
    background: '#111111',
    // Okabe and Ito's colors, told apart with any kind of color blindness. Their black is the background.
    colors: ['#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7'],
    warm: ['#e69f00', '#d55e00', '#cc79a7', '#f0e442'],
    cool: ['#56b4e9', '#009e73', '#0072b2'],
  },
  viridis: {
    label: 'Viridis',
    background: '#0d1117',
    // In order, so coloring by peak cloud runs along it. Its darkest purples are left out, for contrast.
    colors: ['#2c728e', '#21918c', '#27ad81', '#5ec962', '#aadc32', '#fde725'],
    warm: ['#fde725', '#aadc32', '#5ec962'],
    cool: ['#2c728e', '#21918c', '#27ad81'],
  },
  riso: {
    label: 'Riso',
    background: '#f7f3ea',
    // Risograph inks on paper; the fluorescent pink and yellow are too pale for 3:1.
    colors: ['#0078bf', '#f15060', '#00838a', '#765ba7', '#d2515e', '#3255a4', '#914e72'],
    warm: ['#f15060', '#d2515e', '#914e72'],
    cool: ['#0078bf', '#00838a', '#765ba7', '#3255a4'],
  },
  classic: {
    label: 'Classic',
    background: '#ffffff',
    colors: [],
    warm: [],
    cool: [],
  },
} satisfies Record<string, Palette>;

export type PaletteName = keyof typeof PALETTES;

/**
 * Your own colors: a background and the colors words take, as #rrggbb. `warm` and `cool`
 * (for `markShared: 'warmth'`) default to `colors`. No colors means random ones, like `classic`.
 */
export interface CustomPalette {
  label?: string;
  background: string;
  colors: string[];
  warm?: string[];
  cool?: string[];
}

/** A palette given by name or as your own colors, with every field filled in. */
export function resolvePalette(p: PaletteName | CustomPalette): Palette {
  if (typeof p === 'string') return PALETTES[p] ?? PALETTES.storm;
  return {
    label: p.label ?? 'Custom',
    background: p.background,
    colors: [...p.colors],
    warm: [...(p.warm ?? p.colors)],
    cool: [...(p.cool ?? p.colors)],
  };
}
