import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { BoosterId, LIFE_REGEN_MS, MAX_LIVES } from '@/types/contracts';

export type SettingKey = 'sound' | 'music' | 'haptics';
export type Settings = Record<SettingKey, boolean>;

export interface DailyReward {
  coins: number;
  booster?: { id: BoosterId; count: number };
  lives?: number;
}

/** 7-day streak calendar. Day 7 is the jackpot; after day 7 the streak loops back to day 1. */
export const DAILY_REWARDS: DailyReward[] = [
  { coins: 50 },
  { coins: 75, booster: { id: 'hammer', count: 1 } },
  { coins: 100 },
  { coins: 120, booster: { id: 'startBomb', count: 1 } },
  { coins: 150, booster: { id: 'shuffle', count: 1 } },
  { coins: 200, booster: { id: 'startLine', count: 1 } },
  { coins: 400, booster: { id: 'startRainbow', count: 1 }, lives: 5 },
];

export const REFILL_LIVES_COST = 900;

const ALL_BOOSTERS: BoosterId[] = ['hammer', 'shuffle', 'swapAny', 'plusFive', 'startBomb', 'startLine', 'startRainbow'];

const initialBoosters = (): Record<BoosterId, number> => ({
  hammer: 2,
  shuffle: 2,
  swapAny: 2,
  plusFive: 2,
  startBomb: 1,
  startLine: 1,
  startRainbow: 1,
});

const uuid = (): string =>
  'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (ch) => {
    const r = (Math.random() * 16) | 0;
    return (ch === 'x' ? r : (r & 0x3) | 0x8).toString(16);
  });

/** Local-date key YYYY-MM-DD. */
export const dateKey = (d: Date = new Date()): string => {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
};

const yesterdayKey = (): string => {
  const d = new Date();
  d.setDate(d.getDate() - 1);
  return dateKey(d);
};

/** Bonus coins for completing a level for the first time; grows slowly with level. */
export const levelBonus = (level: number): number => 20 + Math.min(80, Math.floor(level / 50) * 5);

export interface GameData {
  coins: number;
  lives: number;
  lastLifeAt: number | null;
  unlockedLevel: number;
  stars: Record<number, number>;
  highScores: Record<number, number>;
  boosters: Record<BoosterId, number>;
  adProgress: Record<string, number>;
  settings: Settings;
  dailyStreak: number;
  lastDailyClaim: string | null;
  lastSpinAt: number | null;
  totalAdsWatched: number;
  playerName: string;
  deviceId: string;
  unlimitedLivesUntil: number | null;
}

export interface GameActions {
  addCoins: (n: number) => void;
  spendCoins: (n: number) => boolean;
  addBooster: (id: BoosterId, n: number) => void;
  useBooster: (id: BoosterId) => boolean;
  completeLevel: (level: number, stars: number, score: number) => { coinsEarned: number };
  loseLife: () => void;
  addLives: (n: number) => void;
  refreshLives: () => void;
  setSetting: (k: SettingKey, v: boolean) => void;
  incrementAdProgress: (key: string) => number;
  resetAdProgress: (key: string) => void;
  claimDaily: () => { day: number; reward: DailyReward } | null;
  markSpin: () => void;
  setPlayerName: (name: string) => void;
  recordAdWatched: () => void;
  grantUnlimitedLives: (ms: number) => void;
  resetProgress: () => void;
}

export type GameStore = GameData & GameActions;

const initialData = (): GameData => ({
  coins: 500,
  lives: MAX_LIVES,
  lastLifeAt: null,
  unlockedLevel: 1,
  stars: {},
  highScores: {},
  boosters: initialBoosters(),
  adProgress: {},
  settings: { sound: true, music: true, haptics: true },
  dailyStreak: 0,
  lastDailyClaim: null,
  lastSpinAt: null,
  totalAdsWatched: 0,
  playerName: `Player${Math.floor(1000 + Math.random() * 9000)}`,
  deviceId: uuid(),
  unlimitedLivesUntil: null,
});

export const hasUnlimitedLives = (s: Pick<GameData, 'unlimitedLivesUntil'>, now = Date.now()) =>
  s.unlimitedLivesUntil != null && s.unlimitedLivesUntil > now;

export const useGameStore = create<GameStore>()(
  persist(
    (set, get) => ({
      ...initialData(),

      addCoins: (n) => set((s) => ({ coins: Math.max(0, s.coins + Math.floor(n)) })),

      spendCoins: (n) => {
        if (get().coins < n) return false;
        set((s) => ({ coins: s.coins - n }));
        return true;
      },

      addBooster: (id, n) => set((s) => ({ boosters: { ...s.boosters, [id]: Math.max(0, (s.boosters[id] ?? 0) + n) } })),

      useBooster: (id) => {
        if ((get().boosters[id] ?? 0) <= 0) return false;
        set((s) => ({ boosters: { ...s.boosters, [id]: s.boosters[id] - 1 } }));
        return true;
      },

      completeLevel: (level, stars, score) => {
        const s = get();
        const firstClear = !(s.stars[level] > 0);
        const coinsEarned = 10 * stars + (firstClear ? levelBonus(level) : 0);
        set({
          coins: s.coins + coinsEarned,
          stars: { ...s.stars, [level]: Math.max(s.stars[level] ?? 0, stars) },
          highScores: { ...s.highScores, [level]: Math.max(s.highScores[level] ?? 0, score) },
          unlockedLevel: Math.max(s.unlockedLevel, level + 1),
        });
        return { coinsEarned };
      },

      loseLife: () => {
        get().refreshLives();
        const s = get();
        if (hasUnlimitedLives(s) || s.lives <= 0) return;
        set({
          lives: s.lives - 1,
          lastLifeAt: s.lives >= MAX_LIVES || s.lastLifeAt == null ? Date.now() : s.lastLifeAt,
        });
      },

      addLives: (n) => {
        const lives = Math.min(MAX_LIVES, get().lives + n);
        set({ lives, lastLifeAt: lives >= MAX_LIVES ? null : get().lastLifeAt ?? Date.now() });
      },

      refreshLives: () => {
        const s = get();
        const patch: Partial<GameData> = {};
        if (s.unlimitedLivesUntil != null && s.unlimitedLivesUntil <= Date.now()) patch.unlimitedLivesUntil = null;
        if (s.lives >= MAX_LIVES) {
          if (s.lastLifeAt != null) patch.lastLifeAt = null;
        } else if (s.lastLifeAt == null) {
          patch.lastLifeAt = Date.now();
        } else {
          const gained = Math.floor((Date.now() - s.lastLifeAt) / LIFE_REGEN_MS);
          if (gained > 0) {
            const lives = Math.min(MAX_LIVES, s.lives + gained);
            patch.lives = lives;
            patch.lastLifeAt = lives >= MAX_LIVES ? null : s.lastLifeAt + gained * LIFE_REGEN_MS;
          }
        }
        if (Object.keys(patch).length) set(patch);
      },

      setSetting: (k, v) => set((s) => ({ settings: { ...s.settings, [k]: v } })),

      incrementAdProgress: (key) => {
        const next = (get().adProgress[key] ?? 0) + 1;
        set((s) => ({ adProgress: { ...s.adProgress, [key]: next } }));
        return next;
      },

      resetAdProgress: (key) =>
        set((s) => {
          const { [key]: _removed, ...rest } = s.adProgress;
          return { adProgress: rest };
        }),

      claimDaily: () => {
        const s = get();
        const today = dateKey();
        if (s.lastDailyClaim === today) return null;
        const continuing = s.lastDailyClaim === yesterdayKey();
        const day = continuing ? (s.dailyStreak % DAILY_REWARDS.length) + 1 : 1;
        const reward = DAILY_REWARDS[day - 1];
        set({ dailyStreak: day, lastDailyClaim: today, coins: s.coins + reward.coins });
        if (reward.booster) get().addBooster(reward.booster.id, reward.booster.count);
        if (reward.lives) get().addLives(reward.lives);
        return { day, reward };
      },

      markSpin: () => set({ lastSpinAt: Date.now() }),

      setPlayerName: (name) => set({ playerName: name.trim().slice(0, 20) || get().playerName }),

      recordAdWatched: () => set((s) => ({ totalAdsWatched: s.totalAdsWatched + 1 })),

      grantUnlimitedLives: (ms) => {
        const now = Date.now();
        const base = hasUnlimitedLives(get(), now) ? get().unlimitedLivesUntil! : now;
        set({ unlimitedLivesUntil: base + ms, lives: MAX_LIVES, lastLifeAt: null });
      },

      resetProgress: () => {
        const { deviceId, playerName, settings } = get();
        set({ ...initialData(), deviceId, playerName, settings });
      },
    }),
    {
      name: 'sweet-burst-save',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s): GameData => ({
        coins: s.coins,
        lives: s.lives,
        lastLifeAt: s.lastLifeAt,
        unlockedLevel: s.unlockedLevel,
        stars: s.stars,
        highScores: s.highScores,
        boosters: s.boosters,
        adProgress: s.adProgress,
        settings: s.settings,
        dailyStreak: s.dailyStreak,
        lastDailyClaim: s.lastDailyClaim,
        lastSpinAt: s.lastSpinAt,
        totalAdsWatched: s.totalAdsWatched,
        playerName: s.playerName,
        deviceId: s.deviceId,
        unlimitedLivesUntil: s.unlimitedLivesUntil,
      }),
      merge: (persisted, current) => {
        const p = (persisted ?? {}) as Partial<GameData>;
        return {
          ...current,
          ...p,
          boosters: { ...current.boosters, ...(p.boosters ?? {}) },
          settings: { ...current.settings, ...(p.settings ?? {}) },
        };
      },
    },
  ),
);

/** True once the persisted save has been loaded from AsyncStorage. */
export function useHasHydrated(): boolean {
  const [hydrated, setHydrated] = useState(() => useGameStore.persist.hasHydrated());
  useEffect(() => {
    const unsub = useGameStore.persist.onFinishHydration(() => setHydrated(true));
    setHydrated(useGameStore.persist.hasHydrated());
    return unsub;
  }, []);
  return hydrated;
}

const fmt = (ms: number): string => {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const sec = total % 60;
  const p = (n: number) => String(n).padStart(2, '0');
  return h > 0 ? `${h}:${p(m)}:${p(sec)}` : `${p(m)}:${p(sec)}`;
};

export interface LivesInfo {
  lives: number;
  /** "Full", "mm:ss" until next life, or remaining unlimited time. */
  timerText: string;
  unlimited: boolean;
  /** ms until next life (0 if full / unlimited) */
  nextLifeInMs: number;
}

/** Lives + a once-per-second ticking timer string ("Full" or "mm:ss"). */
export function useLives(): LivesInfo {
  const lives = useGameStore((s) => s.lives);
  const lastLifeAt = useGameStore((s) => s.lastLifeAt);
  const unlimitedLivesUntil = useGameStore((s) => s.unlimitedLivesUntil);
  const [now, setNow] = useState(() => Date.now());
  // Only tick while a countdown is visible (regenerating or unlimited); a full
  // heart bar doesn't need a re-render every second.
  const ticking = unlimitedLivesUntil != null || (lives < MAX_LIVES && lastLifeAt != null);

  useEffect(() => {
    if (!ticking) return;
    const tick = () => {
      setNow(Date.now());
      useGameStore.getState().refreshLives();
    };
    const first = setTimeout(tick, 0);
    const id = setInterval(tick, 1000);
    return () => {
      clearTimeout(first);
      clearInterval(id);
    };
  }, [ticking]);

  if (unlimitedLivesUntil != null && unlimitedLivesUntil > now) {
    return { lives: MAX_LIVES, timerText: fmt(unlimitedLivesUntil - now), unlimited: true, nextLifeInMs: 0 };
  }
  if (lives >= MAX_LIVES || lastLifeAt == null) {
    return { lives, timerText: 'Full', unlimited: false, nextLifeInMs: 0 };
  }
  const nextLifeInMs = Math.max(0, lastLifeAt + LIFE_REGEN_MS - now);
  return { lives, timerText: fmt(nextLifeInMs), unlimited: false, nextLifeInMs };
}

/** Whether the daily reward can be claimed today, and which day of the streak it would be. */
export function getDailyStatus(s: Pick<GameData, 'lastDailyClaim' | 'dailyStreak'> = useGameStore.getState()) {
  const today = dateKey();
  const canClaim = s.lastDailyClaim !== today;
  const continuing = s.lastDailyClaim === yesterdayKey() || s.lastDailyClaim === today;
  const currentStreak = continuing ? s.dailyStreak : 0;
  const nextDay = canClaim ? (currentStreak % DAILY_REWARDS.length) + 1 : s.dailyStreak;
  return { canClaim, nextDay, currentStreak };
}

export { ALL_BOOSTERS };
