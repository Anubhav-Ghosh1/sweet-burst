import { Router } from 'express';
import { Player } from '../models/Player';
import { deviceIdSchema, leaderboardQuerySchema } from '../schemas';
import { rankOf } from '../lib/rank';

export const leaderboardRouter = Router();

/**
 * GET /api/leaderboard?limit=50&me=<deviceId>
 * Public entries never include other players' deviceIds; `isMe` flags the caller's row.
 */
leaderboardRouter.get('/', async (req, res) => {
  const { limit, me } = leaderboardQuerySchema.parse(req.query);
  const [docs, total] = await Promise.all([
    Player.find({}, { deviceId: 1, name: 1, 'progress.unlockedLevel': 1, totalStars: 1, updatedAt: 1 })
      .sort({ 'progress.unlockedLevel': -1, totalStars: -1, updatedAt: 1 })
      .limit(limit)
      .lean(),
    Player.estimatedDocumentCount(),
  ]);
  const entries = docs.map((d, i) => ({
    rank: i + 1,
    name: d.name ?? 'Player',
    unlockedLevel: d.progress?.unlockedLevel ?? 1,
    totalStars: d.totalStars ?? 0,
    isMe: me ? d.deviceId === me : false,
  }));
  res.json({ entries, total });
});

/** GET /api/leaderboard/rank/:deviceId */
leaderboardRouter.get('/rank/:deviceId', async (req, res) => {
  const deviceId = deviceIdSchema.parse(req.params.deviceId);
  const doc = await Player.findOne({ deviceId }, { name: 1, 'progress.unlockedLevel': 1, totalStars: 1 }).lean();
  if (!doc) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const unlockedLevel = doc.progress?.unlockedLevel ?? 1;
  const totalStars = doc.totalStars ?? 0;
  const [rank, total] = await Promise.all([rankOf(unlockedLevel, totalStars), Player.estimatedDocumentCount()]);
  res.json({ rank, total, name: doc.name ?? 'Player', unlockedLevel, totalStars });
});
