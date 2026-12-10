import type { RequestHandler } from 'express';
import { timingSafeEqual } from 'node:crypto';

/**
 * Optional shared-key check. If APP_KEY is empty the check is disabled.
 * NOTE: this is obfuscation, not security — the key ships inside the app and can be extracted.
 * It only filters casual/drive-by traffic. Rate limiting + validation do the real work.
 */
export function appKeyGuard(appKey: string): RequestHandler {
  if (!appKey) return (_req, _res, next) => next();
  const expected = Buffer.from(appKey);
  return (req, res, next) => {
    const got = Buffer.from(String(req.header('x-app-key') ?? ''));
    if (got.length === expected.length && timingSafeEqual(got, expected)) return next();
    res.status(401).json({ error: 'unauthorized' });
  };
}
