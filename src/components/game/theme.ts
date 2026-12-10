import type { CandyColor } from '@/types/contracts';

/** Original Sweet Burst candy palette: [highlight, base, shadow]. */
export const CANDY_PALETTE: Record<CandyColor, { light: string; base: string; dark: string }> = {
  red: { light: '#FF9DAE', base: '#F0304F', dark: '#9E0F2B' },
  orange: { light: '#FFD08F', base: '#FF8A1F', dark: '#B84D00' },
  yellow: { light: '#FFF6B8', base: '#FFD12E', dark: '#C08A00' },
  green: { light: '#C4F7A8', base: '#3FCB4F', dark: '#17702A' },
  blue: { light: '#B4E6FF', base: '#2E9BF0', dark: '#11479C' },
  purple: { light: '#E8C2FF', base: '#A24CF0', dark: '#561794' },
};

export const RAINBOW_STOPS = ['#FF4D6D', '#FF9F1C', '#FFE14D', '#4ADE80', '#38BDF8', '#A855F7'];

/** Animation timings (ms). */
export const T = {
  swap: 170,
  clear: 150,
  /** Match-link line shown before matched gems pop. */
  link: 130,
  fallBase: 130,
  fallPerCell: 38,
  fallMax: 380,
  hintIdle: 5000,
};

export function fallDuration(cells: number): number {
  return Math.min(T.fallMax, T.fallBase + T.fallPerCell * Math.max(0, cells));
}

export const COMBO_WORDS: { min: number; text: string; colors: [string, string] }[] = [
  { min: 5, text: 'Sugar Rush!', colors: ['#FF4D9A', '#FFC83D'] },
  { min: 4, text: 'Delish!', colors: ['#A855F7', '#FF6FB5'] },
  { min: 3, text: 'Yummy!', colors: ['#38BDF8', '#4ADE80'] },
  { min: 2, text: 'Sweet!', colors: ['#FF8A1F', '#FFE14D'] },
];

export function comboWord(combo: number) {
  return COMBO_WORDS.find((w) => combo >= w.min) ?? null;
}
