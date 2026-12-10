import { Schema, model } from 'mongoose';

/** Optional per-level best score history (currently written on sync when a high score improves). */
const scoreEntrySchema = new Schema(
  {
    deviceId: { type: String, required: true, index: true },
    level: { type: Number, required: true },
    score: { type: Number, required: true },
    stars: { type: Number, default: 0 },
  },
  { timestamps: true },
);
scoreEntrySchema.index({ level: 1, score: -1 });
scoreEntrySchema.index({ deviceId: 1, level: 1 }, { unique: true });

export const ScoreEntry = model('ScoreEntry', scoreEntrySchema);
