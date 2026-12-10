import { z } from 'zod';
import { BOOSTER_IDS, MAX_COINS, MAX_SCORE, TOTAL_LEVELS } from './lib/constants';

const levelKey = z
  .string()
  .regex(/^\d{1,4}$/, 'level key must be numeric')
  .refine((k) => Number(k) >= 1 && Number(k) <= TOTAL_LEVELS, 'level out of range');

export const deviceIdSchema = z
  .string()
  .min(8)
  .max(128)
  .regex(/^[A-Za-z0-9_.:-]+$/, 'invalid deviceId');

export const nameSchema = z
  .string()
  .trim()
  .max(20)
  .transform((s) => s.replace(/[\u0000-\u001f\u007f<>]/g, '').trim())
  .transform((s) => (s.length === 0 ? 'Player' : s));

export const progressSchema = z.object({
  unlockedLevel: z.number().int().min(1).max(TOTAL_LEVELS),
  stars: z
    .record(levelKey, z.number().int().min(0).max(3))
    .refine((o) => Object.keys(o).length <= TOTAL_LEVELS)
    .default({}),
  highScores: z
    .record(levelKey, z.number().int().min(0).max(MAX_SCORE))
    .refine((o) => Object.keys(o).length <= TOTAL_LEVELS)
    .default({}),
  coins: z.number().int().min(0).max(MAX_COINS).default(0),
  boosters: z
    .partialRecord(z.enum(BOOSTER_IDS), z.number().int().min(0).max(999))
    .default({}),
});

export type ProgressInput = z.infer<typeof progressSchema>;

export const syncBodySchema = z.object({
  deviceId: deviceIdSchema,
  name: nameSchema.optional(),
  progress: progressSchema,
});

export const leaderboardQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
  me: deviceIdSchema.optional(),
});
