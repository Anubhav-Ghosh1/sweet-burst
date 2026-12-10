import { playSfx } from '@/audio/sfx';
import { dateKey, useGameStore } from '@/store/useGameStore';
import { haptic } from '@/theme';
import { BOOSTER_INFO, type BoosterId } from '@/types/contracts';

export type MiniGameId = 'spin' | 'scratch' | 'chests' | 'catch' | 'tap';

export interface MiniGameInfo {
  id: MiniGameId;
  title: string;
  emoji: string;
  blurb: string;
  colors: readonly [string, string];
}

export const MINI_GAMES: MiniGameInfo[] = [
  { id: 'spin', title: 'Lucky Wheel', emoji: '🎡', blurb: 'Spin for coins, boosters & the jackpot!', colors: ['#FDE68A', '#F59E0B'] },
  { id: 'scratch', title: 'Sugar Scratch', emoji: '🎟️', blurb: 'Scratch 9 spots — match 3 to win', colors: ['#A7F3D0', '#10B981'] },
  { id: 'chests', title: 'Treasure Chests', emoji: '🧰', blurb: 'Pick a chest, any chest…', colors: ['#FBCFE8', '#EC4899'] },
  { id: 'catch', title: 'Candy Catch', emoji: '🧺', blurb: '30s arcade — catch candies, dodge bombs', colors: ['#BAE6FD', '#0EA5E9'] },
  { id: 'tap', title: 'Tap Frenzy', emoji: '👆', blurb: '15s — tap the matching candy, fast!', colors: ['#DDD6FE', '#8B5CF6'] },
];

// ---------------------------------------------------------------- prizes

export type Prize =
  | { kind: 'coins'; amount: number }
  | { kind: 'booster'; id: BoosterId; amount: number }
  | { kind: 'lives'; amount: number };

export function prizeEmoji(p: Prize): string {
  if (p.kind === 'coins') return p.amount >= 1000 ? '💰' : '🪙';
  if (p.kind === 'lives') return '❤️';
  return BOOSTER_INFO[p.id].emoji;
}

export function prizeLabel(p: Prize): string {
  if (p.kind === 'coins') return `${p.amount.toLocaleString()} coins`;
  if (p.kind === 'lives') return `${p.amount} ${p.amount === 1 ? 'life' : 'lives'}`;
  return `${BOOSTER_INFO[p.id].name} x${p.amount}`;
}

export function grantPrize(p: Prize): void {
  const s = useGameStore.getState();
  if (p.kind === 'coins') s.addCoins(p.amount);
  else if (p.kind === 'lives') s.addLives(p.amount);
  else s.addBooster(p.id, p.amount);
  haptic('success');
  playSfx(p.kind === 'coins' ? 'coin' : 'win');
}

/** Weighted random pick. */
export function weightedPick<T extends { weight: number }>(items: T[]): { item: T; index: number } {
  const total = items.reduce((a, b) => a + b.weight, 0);
  let r = Math.random() * total;
  for (let i = 0; i < items.length; i++) {
    r -= items[i].weight;
    if (r <= 0) return { item: items[i], index: i };
  }
  return { item: items[items.length - 1], index: items.length - 1 };
}

export function shuffle<T>(arr: T[]): T[] {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// ---------------------------------------------------------------- daily free plays

/** One free play per mini game per local day; tracked in store.adProgress. */
export const FREE_PLAYS_PER_DAY = 1;

export const freePlayKey = (game: MiniGameId, day: string = dateKey()) => `free_${game}_${day}`;

export function freePlaysLeft(adProgress: Record<string, number>, game: MiniGameId): number {
  return Math.max(0, FREE_PLAYS_PER_DAY - (adProgress[freePlayKey(game)] ?? 0));
}

export function consumeFreePlay(game: MiniGameId): boolean {
  const s = useGameStore.getState();
  if (freePlaysLeft(s.adProgress, game) <= 0) return false;
  s.incrementAdProgress(freePlayKey(game));
  return true;
}

/** Drop free-play counters from previous days so the save doesn't grow forever. */
export function cleanupOldFreePlayKeys(): void {
  const s = useGameStore.getState();
  const today = dateKey();
  Object.keys(s.adProgress)
    .filter((k) => k.startsWith('free_') && !k.endsWith(today))
    .forEach((k) => s.resetAdProgress(k));
}

// ---------------------------------------------------------------- lucky wheel timing

export const SPIN_COOLDOWN_MS = 24 * 60 * 60 * 1000;

export function msUntilFreeSpin(lastSpinAt: number | null, now = Date.now()): number {
  if (lastSpinAt == null) return 0;
  return Math.max(0, lastSpinAt + SPIN_COOLDOWN_MS - now);
}

export function fmtDuration(ms: number): string {
  const t = Math.ceil(ms / 1000);
  const h = Math.floor(t / 3600);
  const m = Math.floor((t % 3600) / 60);
  const s = t % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}h ${p(m)}m` : `${p(m)}:${p(s)}`;
}
