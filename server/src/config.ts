import 'dotenv/config';

export const config = {
  port: Number(process.env.PORT) || 8080,
  mongoUri: process.env.MONGODB_URI ?? '',
  corsOrigin: process.env.CORS_ORIGIN ?? '*',
  appKey: process.env.APP_KEY ?? '',
  isProd: process.env.NODE_ENV === 'production',
};
