import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app';

let mongod: MongoMemoryServer;
const app = createApp({ rateLimitPerMinute: 10_000 });
const DEV_A = 'device-aaaaaaaa';
const DEV_B = 'device-bbbbbbbb';

before(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

after(async () => {
  await mongoose.disconnect();
  await mongod?.stop();
});

describe('Sweet Burst API', () => {
  it('GET /health', async () => {
    const res = await request(app).get('/health').expect(200);
    assert.equal(res.body.ok, true);
    assert.equal(res.body.db, 'up');
  });

  it('creates a player on first sync', async () => {
    const res = await request(app)
      .post('/api/players/sync')
      .send({
        deviceId: DEV_A,
        name: 'Alice',
        progress: { unlockedLevel: 5, stars: { '1': 3, '2': 2 }, highScores: { '1': 5000 }, coins: 300, boosters: { hammer: 2 } },
      })
      .expect(200);
    assert.equal(res.body.player.name, 'Alice');
    assert.equal(res.body.player.totalStars, 5);
    assert.equal(res.body.rank, 1);
  });

  it('merges taking max per level and never lowers level', async () => {
    const res = await request(app)
      .post('/api/players/sync')
      .send({
        deviceId: DEV_A,
        progress: { unlockedLevel: 3, stars: { '1': 1, '3': 1 }, highScores: { '1': 100, '3': 900 }, coins: 120, boosters: {} },
      })
      .expect(200);
    const p = res.body.player.progress;
    assert.equal(p.unlockedLevel, 5);
    assert.deepEqual(p.stars, { '1': 3, '2': 2, '3': 1 });
    assert.equal(p.highScores['1'], 5000);
    assert.equal(p.highScores['3'], 900);
    assert.equal(p.coins, 120, 'coins are client-authoritative');
    assert.equal(res.body.player.totalStars, 6);
    assert.equal(res.body.player.name, 'Alice', 'name kept when omitted');
  });

  it('rejects invalid payloads', async () => {
    await request(app)
      .post('/api/players/sync')
      .send({ deviceId: 'x', progress: { unlockedLevel: 0 } })
      .expect(400);
    await request(app)
      .post('/api/players/sync')
      .send({ deviceId: DEV_B, progress: { unlockedLevel: 2, stars: { $where: 3 } } })
      .expect(400);
  });

  it('leaderboard orders by unlockedLevel then totalStars and hides deviceIds', async () => {
    await request(app)
      .post('/api/players/sync')
      .send({ deviceId: DEV_B, name: 'Bob', progress: { unlockedLevel: 5, stars: { '1': 3, '2': 3, '3': 3 } } })
      .expect(200);
    const res = await request(app).get(`/api/leaderboard?limit=10&me=${DEV_A}`).expect(200);
    assert.equal(res.body.entries.length, 2);
    assert.equal(res.body.entries[0].name, 'Bob');
    assert.equal(res.body.entries[1].isMe, true);
    assert.equal(res.body.entries[0].deviceId, undefined);

    const rank = await request(app).get(`/api/leaderboard/rank/${DEV_A}`).expect(200);
    assert.equal(rank.body.rank, 2);
  });

  it('GET /api/players/:deviceId and 404', async () => {
    const res = await request(app).get(`/api/players/${DEV_B}`).expect(200);
    assert.equal(res.body.player.name, 'Bob');
    await request(app).get('/api/players/unknown-device-123').expect(404);
  });

  it('enforces APP_KEY when configured', async () => {
    const guarded = createApp({ appKey: 'secret-ish', rateLimitPerMinute: 10_000 });
    await request(guarded).get('/api/leaderboard').expect(401);
    await request(guarded).get('/api/leaderboard').set('x-app-key', 'secret-ish').expect(200);
    await request(guarded).get('/health').expect(200);
  });
});
