import mongoose from 'mongoose';
import { config } from './config';
import { createApp } from './app';

async function main() {
  if (!config.mongoUri) {
    console.error('MONGODB_URI is not set. Copy .env.example to .env (local) or set it in your host dashboard.');
    process.exit(1);
  }
  mongoose.set('strictQuery', true);
  await mongoose.connect(config.mongoUri, { serverSelectionTimeoutMS: 15_000 });
  console.log('MongoDB connected');

  const app = createApp({ corsOrigin: config.corsOrigin, appKey: config.appKey });
  const server = app.listen(config.port, () => console.log(`Sweet Burst API listening on :${config.port}`));

  const shutdown = async (sig: string) => {
    console.log(`${sig} received, shutting down`);
    server.close();
    await mongoose.disconnect().catch(() => undefined);
    process.exit(0);
  };
  process.on('SIGTERM', () => void shutdown('SIGTERM'));
  process.on('SIGINT', () => void shutdown('SIGINT'));
}

main().catch((err) => {
  console.error('Fatal startup error', err);
  process.exit(1);
});
