import type { ProgressInput } from '../schemas';

export interface Progress {
  unlockedLevel: number;
  stars: Record<string, number>;
  highScores: Record<string, number>;
  coins: number;
  boosters: Record<string, number>;
}

export const emptyProgress = (): Progress => ({
  unlockedLevel: 1,
  stars: {},
  highScores: {},
  coins: 0,
  boosters: {},
});

function maxMerge(a: Record<string, number>, b: Record<string, number>): Record<string, number> {
  const out: Record<string, number> = { ...a };
  for (const [k, v] of Object.entries(b)) out[k] = Math.max(out[k] ?? 0, v);
  return out;
}

/**
 * Merge client progress into stored progress.
 * - Level/stars/high scores: never go backwards (max per key).
 * - Coins/boosters: the client is authoritative (they are spent locally), so the latest
 *   client value wins. The client itself never lowers its local coins from server data.
 */
export function mergeProgress(stored: Progress, incoming: ProgressInput): Progress {
  return {
    unlockedLevel: Math.max(stored.unlockedLevel, incoming.unlockedLevel),
    stars: maxMerge(stored.stars, incoming.stars),
    highScores: maxMerge(stored.highScores, incoming.highScores),
    coins: incoming.coins,
    boosters: { ...incoming.boosters },
  };
}

export const sumStars = (stars: Record<string, number>): number =>
  Object.values(stars).reduce((acc, s) => acc + (Number.isFinite(s) ? s : 0), 0);

/** Convert a mongoose Map (or plain object) into a plain record. */
export function toRecord(m: unknown): Record<string, number> {
  if (!m) return {};
  if (m instanceof Map) return Object.fromEntries(m as Map<string, number>);
  return { ...(m as Record<string, number>) };
}
