import { toRecord, type Progress } from './merge';

interface PlayerLike {
  deviceId: string;
  name?: string | null;
  totalStars?: number | null;
  updatedAt?: Date | null;
  progress?: {
    unlockedLevel?: number | null;
    stars?: unknown;
    highScores?: unknown;
    coins?: number | null;
    boosters?: unknown;
  } | null;
}

export function progressOf(p: PlayerLike): Progress {
  return {
    unlockedLevel: p.progress?.unlockedLevel ?? 1,
    stars: toRecord(p.progress?.stars),
    highScores: toRecord(p.progress?.highScores),
    coins: p.progress?.coins ?? 0,
    boosters: toRecord(p.progress?.boosters),
  };
}

export function serializePlayer(p: PlayerLike) {
  return {
    deviceId: p.deviceId,
    name: p.name ?? 'Player',
    progress: progressOf(p),
    totalStars: p.totalStars ?? 0,
    updatedAt: p.updatedAt ? p.updatedAt.toISOString() : null,
  };
}
