/** Mirrors src/types/contracts.ts in the app (kept local so the server builds standalone). */
export const TOTAL_LEVELS = 5000;
export const BOOSTER_IDS = [
  'hammer',
  'shuffle',
  'swapAny',
  'plusFive',
  'startBomb',
  'startLine',
  'startRainbow',
] as const;
export type BoosterId = (typeof BOOSTER_IDS)[number];
export const MAX_COINS = 10_000_000;
export const MAX_SCORE = 100_000_000;
