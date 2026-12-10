# Sweet Burst API

Small Express + Mongoose service that backs up player progress and powers the global leaderboard.
Designed to run **for free**: Render free web service + MongoDB Atlas M0 free cluster.

## Endpoints

| Method | Path | Description |
| ------ | ---- | ----------- |
| GET | `/health` | Liveness + DB state `{ ok, db: "up" \| "down", time }` |
| POST | `/api/players/sync` | Body `{ deviceId, name?, progress }`. Merges and returns `{ player, rank }` |
| GET | `/api/players/:deviceId` | `{ player, rank }` or 404 |
| GET | `/api/leaderboard?limit=50&me=<deviceId>` | `{ entries: [{ rank, name, unlockedLevel, totalStars, isMe }], total }` |
| GET | `/api/leaderboard/rank/:deviceId` | `{ rank, total, name, unlockedLevel, totalStars }` or 404 |

`progress` shape:

```json
{
  "unlockedLevel": 12,
  "stars": { "1": 3, "2": 2 },
  "highScores": { "1": 15400, "2": 9800 },
  "coins": 420,
  "boosters": { "hammer": 2, "shuffle": 1 }
}
```

### Merge rules

- `unlockedLevel`: max(stored, incoming).
- `stars` / `highScores`: max per level key — progress never goes backwards.
- `coins` / `boosters`: the client is authoritative (they are spent on-device), latest sync wins.
  The app never lowers its *local* coins from server data.
- `totalStars` is recomputed on the server from `stars`.

Leaderboard order: `unlockedLevel` desc, then `totalStars` desc, then earliest `updatedAt`.
Leaderboard entries never expose other players' `deviceId`.

### Hardening

`helmet`, `cors`, `compression`, `express-rate-limit` (120 req/min/IP on `/api`), zod validation
on every input, 256 kB body limit, Mongo map keys restricted to numeric level ids (no `$`/`.` injection).

Optional `APP_KEY`: when set, every `/api` request must send `x-app-key: <APP_KEY>`.
**This is obfuscation, not security** — the key is shipped inside the app binary and can be extracted.
It only keeps casual scripted traffic out. Anyone determined can still post fake progress;
treat the leaderboard as "for fun".

## Run locally

```bash
cd server
cp .env.example .env      # then paste your MONGODB_URI
npm install
npm run dev               # http://localhost:8080/health
npm test                  # uses mongodb-memory-server (downloads a mongod binary on first run)
npm run build && npm start
```

## Free MongoDB Atlas (M0) setup

1. Sign up at <https://www.mongodb.com/cloud/atlas/register> (no credit card needed for M0).
2. **Create** a cluster → choose **M0 Free**, any region close to your Render region.
3. **Database Access** → Add database user (username + generated password). Role: *Read and write to any database*.
4. **Network Access** → Add IP Address → `0.0.0.0/0` (Render free instances have no static IP).
   The username/password is your protection, so use a long random password.
5. **Connect** → Drivers → copy the `mongodb+srv://...` string, replace `<password>`,
   and add the DB name before the `?`, e.g. `...mongodb.net/sweetburst?retryWrites=true&w=majority`.

## Free deploy on Render

1. Push the repo to GitHub.
2. Render dashboard → **New → Blueprint** → select the repo → set **Blueprint Path** to `server/render.yaml`.
   (Or **New → Web Service**: Root Directory `server`, Build `npm ci --include=dev && npm run build`,
   Start `npm start`, Instance type **Free**.)
3. Fill in `MONGODB_URI` (and optionally `APP_KEY`) when prompted.
4. After deploy, open `https://<your-service>.onrender.com/health`.
5. Put that URL into the app's `app.json` → `expo.extra.apiUrl` (and `expo.extra.appKey` if you set `APP_KEY`).

Free-tier notes: Render free services **sleep after ~15 min idle**; the first request after that can take
30–60 s. The app's sync has a 5 s timeout and is best-effort, so the game is never blocked — it simply
syncs on a later launch. Atlas M0 gives 512 MB storage, plenty for hundreds of thousands of players.
