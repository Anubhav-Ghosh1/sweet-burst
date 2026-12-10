/**
 * Sweet Burst cloud sync + leaderboard client.
 *
 * Everything here is best-effort: functions never throw, time out after 5 s,
 * and silently no-op when the API URL is not configured (still contains
 * "YOUR-RENDER-APP") so the game works fully offline.
 */
import Constants from 'expo-constants';
import { BOOSTER_INFO, TOTAL_LEVELS, type BoosterId } from '@/types/contracts';
import { useGameStore } from '@/store/useGameStore';

const TIMEOUT_MS = 5000;
const SYNC_DEBOUNCE_MS = 1500;
const PLACEHOLDER = 'YOUR-RENDER-APP';

// ---------- Public types ----------
export interface LeaderboardEntry {
  rank: number;
  name: string;
  unlockedLevel: number;
  totalStars: number;
  isMe: boolean;
}

export interface LeaderboardResult {
  entries: LeaderboardEntry[];
  total: number;
}

export interface MyRank {
  rank: number;
  total: number;
  name: string;
  unlockedLevel: number;
  totalStars: number;
}

export interface CloudProgress {
  unlockedLevel: number;
  stars: Record<string, number>;
  highScores: Record<string, number>;
  coins: number;
  boosters: Partial<Record<BoosterId, number>>;
}

interface SyncResponse {
  player: { deviceId: string; name: string; progress: CloudProgress; totalStars: number; updatedAt: string | null };
  rank: number;
}

/**
 * The subset of the game store this module reads/writes. Accessed structurally so this file
 * stays decoupled from the store's action names (writes go through zustand's setState).
 */
interface SyncableState {
  deviceId?: string;
  playerName?: string;
  unlockedLevel?: number;
  stars?: Record<string | number, number>;
  highScores?: Record<string | number, number>;
  coins?: number;
  boosters?: Partial<Record<BoosterId, number>>;
}

interface StoreLike {
  getState: () => unknown;
  setState: (partial: Partial<SyncableState>) => void;
  persist?: {
    hasHydrated?: () => boolean;
    onFinishHydration?: (fn: () => void) => () => void;
  };
}

const store = useGameStore as unknown as StoreLike;
const readState = (): SyncableState => (store.getState() ?? {}) as SyncableState;

// ---------- Config ----------
type Extra = { apiUrl?: string; appKey?: string } | undefined;

function getExtra(): Extra {
  return Constants.expoConfig?.extra as Extra;
}

/** Base URL without trailing slash, or null when offline/unconfigured. */
export function getApiBase(): string | null {
  const url = getExtra()?.apiUrl;
  if (!url || typeof url !== 'string' || url.includes(PLACEHOLDER)) return null;
  return url.replace(/\/+$/, '');
}

export function isApiConfigured(): boolean {
  return getApiBase() !== null;
}

// ---------- HTTP ----------
async function request<T>(path: string, init?: { method?: 'GET' | 'POST'; body?: unknown }): Promise<T | null> {
  const base = getApiBase();
  if (!base) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (init?.body !== undefined) headers['Content-Type'] = 'application/json';
    const appKey = getExtra()?.appKey;
    if (appKey) headers['x-app-key'] = appKey; // obfuscation only, not a secret
    const res = await fetch(`${base}${path}`, {
      method: init?.method ?? 'GET',
      headers,
      body: init?.body !== undefined ? JSON.stringify(init.body) : undefined,
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null; // network error, timeout, bad JSON — all non-fatal
  } finally {
    clearTimeout(timer);
  }
}

// ---------- Helpers ----------
const BOOSTER_IDS = Object.keys(BOOSTER_INFO) as BoosterId[];

const toInt = (v: unknown, min: number, max: number): number | null => {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isFinite(n)) return null;
  return Math.min(max, Math.max(min, Math.floor(n)));
};

function cleanLevelMap(m: Record<string | number, number> | undefined, maxValue: number): Record<string, number> {
  const out: Record<string, number> = {};
  if (!m) return out;
  for (const [k, v] of Object.entries(m)) {
    const lvl = toInt(k, 0, TOTAL_LEVELS);
    const val = toInt(v, 0, maxValue);
    if (lvl === null || lvl < 1 || val === null || String(lvl) !== k) continue;
    out[k] = val;
  }
  return out;
}

function buildLocalProgress(s: SyncableState): CloudProgress {
  const boosters: Partial<Record<BoosterId, number>> = {};
  for (const id of BOOSTER_IDS) {
    const n = toInt(s.boosters?.[id], 0, 999);
    if (n !== null && n > 0) boosters[id] = n;
  }
  return {
    unlockedLevel: toInt(s.unlockedLevel, 1, TOTAL_LEVELS) ?? 1,
    stars: cleanLevelMap(s.stars, 3),
    highScores: cleanLevelMap(s.highScores, 100_000_000),
    coins: toInt(s.coins, 0, 10_000_000) ?? 0,
    boosters,
  };
}

function maxMerge<T extends Record<string | number, number>>(local: T | undefined, remote: Record<string, number>): T {
  const out: Record<string, number> = { ...(local ?? {}) };
  for (const [k, v] of Object.entries(remote)) {
    if (typeof v === 'number' && v > (out[k] ?? 0)) out[k] = v;
  }
  return out as T;
}

/**
 * Merge the server copy back into the local store.
 * Levels/stars/high scores: max. Coins/boosters: never reduced; only raised from the server when
 * the server is *ahead* of this device (e.g. reinstall / restore), otherwise local wins.
 */
function applyRemote(remote: CloudProgress): void {
  const s = readState();
  const localLevel = s.unlockedLevel ?? 1;
  const serverAhead = remote.unlockedLevel > localLevel;
  const patch: Partial<SyncableState> = {
    unlockedLevel: Math.max(localLevel, remote.unlockedLevel),
    stars: maxMerge(s.stars, remote.stars),
    highScores: maxMerge(s.highScores, remote.highScores),
  };
  if (serverAhead) {
    patch.coins = Math.max(s.coins ?? 0, remote.coins ?? 0);
    patch.boosters = maxMerge(s.boosters as Record<string, number> | undefined, (remote.boosters ?? {}) as Record<string, number>);
  }
  store.setState(patch);
}

function waitForHydration(): Promise<void> {
  const p = store.persist;
  if (!p?.hasHydrated || p.hasHydrated()) return Promise.resolve();
  return new Promise((resolve) => {
    const fallback = setTimeout(resolve, 3000);
    const unsub = p.onFinishHydration?.(() => {
      clearTimeout(fallback);
      unsub?.();
      resolve();
    });
  });
}

let lastRank: number | null = null;
/** Last rank returned by a successful sync (null if never synced this session). */
export const getLastKnownRank = (): number | null => lastRank;

let inFlight: Promise<void> | null = null;

async function doSync(): Promise<void> {
  const s = readState();
  if (!s.deviceId) return;
  const res = await request<SyncResponse>('/api/players/sync', {
    method: 'POST',
    body: {
      deviceId: s.deviceId,
      name: (s.playerName ?? '').trim().slice(0, 20) || undefined,
      progress: buildLocalProgress(s),
    },
  });
  if (res?.player?.progress) {
    applyRemote(res.player.progress);
    lastRank = typeof res.rank === 'number' ? res.rank : lastRank;
  }
}

function runSync(): Promise<void> {
  if (inFlight) return inFlight;
  inFlight = doSync()
    .catch(() => undefined)
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

// ---------- Public API ----------

/** Call once at app start. Best-effort, resolves within ~5 s, never throws. */
export async function syncOnLaunch(): Promise<void> {
  try {
    if (!isApiConfigured()) return;
    await waitForHydration();
    await runSync();
  } catch {
    /* never throw */
  }
}

let debounceTimer: ReturnType<typeof setTimeout> | null = null;

/** Debounced upload of current progress (call after a level ends, purchases, name change...). */
export function syncProgress(): void {
  if (!isApiConfigured()) return;
  if (debounceTimer) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void runSync();
  }, SYNC_DEBOUNCE_MS);
}

/** Top players. Returns null when offline / request failed. */
export async function fetchLeaderboard(limit = 50): Promise<LeaderboardResult | null> {
  const deviceId = readState().deviceId;
  const q = `limit=${Math.min(100, Math.max(1, Math.floor(limit)))}${deviceId ? `&me=${encodeURIComponent(deviceId)}` : ''}`;
  const res = await request<LeaderboardResult>(`/api/leaderboard?${q}`);
  if (!res || !Array.isArray(res.entries)) return null;
  return { entries: res.entries, total: typeof res.total === 'number' ? res.total : res.entries.length };
}

/** This device's rank. Returns null when offline, unsynced, or not found. */
export async function fetchMyRank(): Promise<MyRank | null> {
  const deviceId = readState().deviceId;
  if (!deviceId) return null;
  const res = await request<MyRank>(`/api/leaderboard/rank/${encodeURIComponent(deviceId)}`);
  if (res && typeof res.rank === 'number') lastRank = res.rank;
  return res;
}
