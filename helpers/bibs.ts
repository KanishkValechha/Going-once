/** Training-bib colours, ordered so the first few teams are easy to tell apart. */
export type BibColor = { bg: string; fg: string };

const WHITE = '#ffffff';
const INK = '#0a1b3d';

const BIBS: BibColor[] = [
  { bg: '#ff7a1a', fg: INK }, // orange
  { bg: '#0b7a4b', fg: WHITE }, // pitch green
  { bg: '#f35c9d', fg: INK }, // pink
  { bg: '#16285c', fg: WHITE }, // navy
  { bg: '#ffc21a', fg: INK }, // amber
  { bg: '#8c1c3c', fg: WHITE }, // maroon
  { bg: '#3cb8f2', fg: INK }, // sky
  { bg: '#6d3fc9', fg: WHITE }, // purple
  { bg: '#0a7c8a', fg: WHITE }, // teal
  { bg: '#d62f23', fg: WHITE }, // red
  { bg: '#9aa7bd', fg: INK }, // grey
  { bg: '#6b4a2b', fg: WHITE }, // brown
];

const NEUTRAL: BibColor = { bg: '#c9d3e3', fg: INK };

export function bibFor(index: number): BibColor {
  return index < 0 ? NEUTRAL : BIBS[index % BIBS.length];
}

export const NEUTRAL_BIB = NEUTRAL;
