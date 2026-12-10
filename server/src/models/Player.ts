import { Schema, model, type InferSchemaType } from 'mongoose';

const progressSchema = new Schema(
  {
    unlockedLevel: { type: Number, default: 1, min: 1 },
    // Maps keyed by level id ("1".."5000")
    stars: { type: Map, of: Number, default: () => new Map() },
    highScores: { type: Map, of: Number, default: () => new Map() },
    coins: { type: Number, default: 0, min: 0 },
    boosters: { type: Map, of: Number, default: () => new Map() },
  },
  { _id: false },
);

const playerSchema = new Schema(
  {
    deviceId: { type: String, required: true, unique: true, index: true },
    name: { type: String, default: 'Player', maxlength: 20 },
    progress: { type: progressSchema, default: () => ({}) },
    totalStars: { type: Number, default: 0, min: 0 },
  },
  { timestamps: true },
);

// Leaderboard ordering: furthest level first, then most stars, then whoever got there first.
playerSchema.index({ 'progress.unlockedLevel': -1, totalStars: -1, updatedAt: 1 });

export type PlayerDoc = InferSchemaType<typeof playerSchema>;
export const Player = model('Player', playerSchema);
