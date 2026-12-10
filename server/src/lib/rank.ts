import { Player } from '../models/Player';

/** 1-based rank: number of players strictly ahead + 1 (ordering: unlockedLevel desc, totalStars desc). */
export async function rankOf(unlockedLevel: number, totalStars: number): Promise<number> {
  const ahead = await Player.countDocuments({
    $or: [
      { 'progress.unlockedLevel': { $gt: unlockedLevel } },
      { 'progress.unlockedLevel': unlockedLevel, totalStars: { $gt: totalStars } },
    ],
  });
  return ahead + 1;
}
