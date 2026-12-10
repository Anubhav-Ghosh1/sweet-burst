import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import compression from 'compression';
import { rateLimit } from 'express-rate-limit';
import mongoose from 'mongoose';
import { playersRouter } from './routes/players';
import { leaderboardRouter } from './routes/leaderboard';
import { appKeyGuard } from './middleware/appKey';
import { errorHandler } from './middleware/validate';

export interface AppOptions {
  corsOrigin?: string;
  appKey?: string;
  /** requests per minute per IP on /api (default 120) */
  rateLimitPerMinute?: number;
}

export function createApp(opts: AppOptions = {}) {
  const app = express();
  app.disable('x-powered-by');
  // Render / most PaaS put one proxy in front; needed for correct client IPs in rate limiting.
  app.set('trust proxy', 1);

  app.use(helmet());
  const origin = opts.corsOrigin ?? '*';
  app.use(cors({ origin: origin === '*' ? '*' : origin.split(',').map((s) => s.trim()) }));
  app.use(compression());
  app.use(express.json({ limit: '256kb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, db: mongoose.connection.readyState === 1 ? 'up' : 'down', time: new Date().toISOString() });
  });

  const api = express.Router();
  api.use(
    rateLimit({
      windowMs: 60_000,
      limit: opts.rateLimitPerMinute ?? 120,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
    }),
  );
  api.use(appKeyGuard(opts.appKey ?? ''));
  api.use('/players', playersRouter);
  api.use('/leaderboard', leaderboardRouter);
  app.use('/api', api);

  app.use((_req, res) => {
    res.status(404).json({ error: 'not_found' });
  });
  app.use(errorHandler);
  return app;
}
