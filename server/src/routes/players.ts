import { Router } from 'express';
import { Player } from '../models/Player';
import { ScoreEntry } from '../models/ScoreEntry';
import { deviceIdSchema, syncBodySchema } from '../schemas';
import { emptyProgress, mergeProgress, sumStars } from '../lib/merge';
import { progressOf, serializePlayer } from '../lib/serialize';
import { rankOf } from '../lib/rank';

export const playersRouter = Router();

/**
 * POST /api/players/sync
 * body: { deviceId, name?, progress }
 * Merges (max per level for stars/high scores, max unlockedLevel; client-authoritative coins/boosters)
 * and returns the merged player + rank.
 */
playersRouter.post('/sync', async (req, res) => {
  const body = syncBodySchema.parse(req.body);

  const existing = await Player.findOne({ deviceId: body.deviceId });
  const stored = existing ? progressOf(existing) : emptyProgress();
  const merged = mergeProgress(stored, body.progress);
  const totalStars = sumStars(merged.stars);

  const update = {
    $set: {
      progress: merged,
      totalStars,
      ...(body.name ? { name: body.name } : {}),
    },
    $setOnInsert: { deviceId: body.deviceId, ...(body.name ? {} : { name: 'Player' }) },
  };

  let doc;
  try {
    doc = await Player.findOneAndUpdate({ deviceId: body.deviceId }, update, {
      upsert: true,
      returnDocument: 'after',
      runValidators: true,
    });
  } catch (e: unknown) {
    // Two concurrent first-syncs can race on the unique index; retry once as a plain update.
    if ((e as { code?: number }).code === 11000) {
      doc = await Player.findOneAndUpdate({ deviceId: body.deviceId }, update, { returnDocument: 'after' });
    } else {
      throw e;
    }
  }
  if (!doc) {
    res.status(500).json({ error: 'sync_failed' });
    return;
  }

  // Best-effort score history for levels whose high score improved.
  const improved = Object.entries(merged.highScores).filter(([k, v]) => v > (stored.highScores[k] ?? 0));
  if (improved.length > 0 && improved.length <= 200) {
    ScoreEntry.bulkWrite(
      improved.map(([k, v]) => ({
        updateOne: {
          filter: { deviceId: body.deviceId, level: Number(k) },
          update: { $max: { score: v, stars: merged.stars[k] ?? 0 } },
          upsert: true,
        },
      })),
      { ordered: false },
    ).catch((err) => console.warn('score history write failed', err?.message));
  }

  const player = serializePlayer(doc);
  const rank = await rankOf(player.progress.unlockedLevel, player.totalStars);
  res.json({ player, rank });
});

/** GET /api/players/:deviceId */
playersRouter.get('/:deviceId', async (req, res) => {
  const deviceId = deviceIdSchema.parse(req.params.deviceId);
  const doc = await Player.findOne({ deviceId }).lean();
  if (!doc) {
    res.status(404).json({ error: 'not_found' });
    return;
  }
  const player = serializePlayer(doc);
  const rank = await rankOf(player.progress.unlockedLevel, player.totalStars);
  res.json({ player, rank });
});
