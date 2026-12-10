# Sweet Burst

An original, colorful **match-3 puzzle game** for Android and iOS, built with Expo and React Native.
Swap candies, chain cascades, set off specials, and work through **5,000 procedurally generated levels**.
There are mini-games, daily rewards, boosters, a cloud-synced global leaderboard, and AdMob ads.

> Sweet Burst is an original work. It is not affiliated with, endorsed by, or derived from any other match-3 franchise.

---

## Features

- **Match-3 engine**: deterministic, seeded, and pure TypeScript (`src/engine`). Includes line, bomb and rainbow specials, special+special combos, cascades and a reshuffle when no moves are left.
- **Blockers and objectives**: jelly (single and double), ice, chocolate that spreads, stone, ingredients to drop, color collection, and score targets.
- **5,000 levels**, grouped into themed 15-level episodes on a scrolling map, with difficulty tiers from easy to super hard.
- **Economy**: coins, lives that regenerate over 30 min, 7 boosters (4 in-game, 3 pre-game), a 7-day daily reward streak, and a spin wheel.
- **Mini-games** (`src/minigames`) for bonus rewards.
- **Ads** via `react-native-google-mobile-ads`: interstitials at natural breaks, opt-in rewarded ads (extra moves, lives, double coins and more), and banners.
- **Cloud save + leaderboard**: progress syncs to a free MongoDB-backed API. The game works 100% offline when no API is configured.
- Haptics, sound effects, and polished animations (Reanimated 4).

## Tech stack

Expo SDK 58 · React Native 0.88 · expo-router · NativeWind v4 · zustand (persisted with AsyncStorage) · Reanimated 4 · TypeScript (strict).
Backend: Node 22 · Express 5 · Mongoose 9 · zod.

## Architecture

```
src/
  app/           expo-router screens (map, game, shop, minigames, leaderboard, settings…)
  engine/        pure, deterministic match-3 logic + level generator (no React; unit-tested)
  components/    UI kit (components/ui), board/candy rendering (components/game), map
  store/         zustand game store: coins, lives, progress, boosters, settings, deviceId
  ads/           AdMob wrapper: config (unit IDs), interstitial/rewarded helpers, <AdBanner/>
  minigames/     bonus mini-games
  api/           cloud sync + leaderboard client (best-effort, 5 s timeout, never throws)
  types/         shared contracts (contracts.ts) used by every module
server/          standalone Express + MongoDB API (deploys free to Render + Atlas M0)
.github/workflows/  free CI builds: Android APK, iOS simulator .app, server tests
docs/            extra guides (free builds, AdMob, publishing)
```

Data flow: the **store** is the source of truth on the device. `syncOnLaunch()` and `syncProgress()` from `src/api/client.ts`
upload progress, and the server merges it by taking the **max per level**. The client then merges the result back.
It never lowers local coins, and it only restores coins and boosters from the server after a reinstall.

## Run it (development)

Ads use native code, so **Expo Go cannot run this app**. You need a development build:

```bash
npm install
npx expo run:android          # builds + installs a dev build on a connected device/emulator
npx expo run:ios              # macOS + Xcode only
# afterwards, for JS-only changes:
npx expo start --dev-client
```

Useful commands: `npx tsc --noEmit`, `npm test` (engine unit tests), `npx expo-doctor`.

## Build an installable app for FREE (no keystore setup)

You do **not** need to create a signing key for any of these routes. See [docs/FREE_BUILDS.md](docs/FREE_BUILDS.md) for details.

### Route 1: GitHub Actions APK (recommended, completely free)

1. Push this repo to GitHub. Public repos get unlimited Actions minutes, and private repos get 2,000 free minutes a month.
2. The **Android APK** workflow (`.github/workflows/android-apk.yml`) runs on every push to `main`. You can also run it by hand from *Actions → Android APK → Run workflow*.
3. When it finishes, download the `sweet-burst-android-apk` artifact, unzip it, and copy the `.apk` to your phone.
   Allow "install unknown apps" for your file manager or browser, then install.

How the signing works: `expo prebuild` uses Expo's bare template. In SDK 58, that template ships
`android/app/debug.keystore` and signs the `release` build type with it.
The workflow checks this and fails loudly if a future template changes it.
The result is a standalone release APK with the JS bundle embedded, so no dev server is needed.
**Debug-signed APKs install fine on phones but cannot be uploaded to Google Play.**

### Route 2: EAS Build free tier

```bash
npx eas-cli@latest login
npx eas-cli@latest build -p android --profile preview
```

EAS **generates and stores a real keystore for you** automatically. The `preview` profile in `eas.json` outputs an APK.
The free plan includes a monthly quota of builds, and free-tier builds wait in a queue.
When you're ready for the Play Store, run `--profile production` to get an `.aab` signed with the same managed key.

### Route 3: Local release build

```bash
npx expo run:android --variant release
```

This needs the Android SDK and JDK 17 installed locally, and it also signs with the template's debug keystore.

### iOS

- `.github/workflows/ios-simulator.yml` builds an **unsigned iOS Simulator `.app`** on a free macOS runner.
  It runs only in the iOS Simulator on a Mac: `xcrun simctl install booted SweetBurst.app`.
- **A real iPhone always needs Apple code signing.** That is Apple's rule, and no CI trick gets around it. Your options:
  - **Free Apple ID**: run `npx expo run:ios --device` with Xcode and select your personal team. The app expires after **7 days**, and you can have at most 3 apps per device.
  - **Apple Developer Program ($99/yr)**: `npx eas-cli@latest build -p ios` handles certificates for you, and you get TestFlight and App Store access.

## AdMob setup

The repo ships with **Google's official test IDs**, so ads show "Test Ad" and earn nothing. To go live:

1. Create an AdMob account at <https://admob.google.com>. Add an Android app (and an iOS app if you want one) and create ad units:
   1 banner, 1 interstitial and 1 rewarded per platform.
2. Replace the **App IDs** in `app.json` under `plugins → react-native-google-mobile-ads` (`androidAppId`, `iosAppId`).
3. Replace the **ad unit IDs** in `src/ads/config.ts`. Keep the test IDs for `__DEV__` builds.
4. Rebuild the native app. App ID changes need a new native build; an OTA update is not enough.
5. **app-ads.txt**: AdMob gives you a line like `google.com, pub-XXXXXXXXXXXXXXXX, DIRECT, f08c47fec0942fa0`.
   Host it at `https://<your-developer-website>/app-ads.txt`. The domain must match the website on your store listing.
   GitHub Pages works and is free.
6. Add your own phone as a **test device** (AdMob → Settings → Test devices) before testing with real ad units.

**Policy rules (breaking them gets accounts banned and earnings clawed back):**

- **Never click your own live ads**, and don't ask friends or family to click them. Use test ads or test devices.
- Don't place ads where they get accidental taps, such as next to buttons or over gameplay.
- Rewarded ads must be opt-in and must actually deliver the promised reward.
- Respect consent: use UMP/GDPR consent in the EEA/UK, ATT on iOS, and the families policy if you target kids. Sweet Burst is not designed for children under 13.

## Publishing to Google Play (checklist)

Honest note: sideloaded APKs can show test ads, but **earning real ad revenue at scale means publishing**.
AdMob limits ad serving until your app is linked to a supported store listing, and app-ads.txt verification needs a listed developer website.

- [ ] Google Play Console developer account: **one-time $25 fee**. New personal accounts must also run a closed test, which has historically needed 12 or more testers for 14 days.
- [ ] Build a signed **AAB** with `npx eas-cli@latest build -p android --profile production`. EAS manages the upload key.
- [ ] Unique `android.package` (currently `com.sweetburst.game`). Change it to your own reverse-domain name **before** the first upload.
- [ ] Store listing: icon (512×512), feature graphic (1024×500), at least 2 screenshots, short and full description.
- [ ] **Privacy policy URL** (required because the app uses ads and advertising IDs). It must cover AdMob data collection, the device ID used for cloud save, and contact info. Free hosting on GitHub Pages works.
- [ ] Data safety form: declare the advertising ID, app interactions, and crash/diagnostic data that the AdMob SDK collects.
- [ ] Content rating questionnaire, target audience (13+ recommended), and the "Contains ads" flag.
- [ ] Link the app in AdMob to the Play listing, then publish `app-ads.txt`.
- [ ] `versionCode` increments every upload. The EAS `production` profile auto-increments it.

## Backend deploy (free)

The API lives in [`server/`](server/README.md): Express, MongoDB, and the endpoints for sync, profile, leaderboard and rank.

1. Create a free **MongoDB Atlas M0** cluster and copy its connection string. The steps are in `server/README.md`.
2. On **Render**, go to *New → Blueprint*, pick this repo, and set the Blueprint path to `server/render.yaml`. Paste `MONGODB_URI` when asked.
3. Put the Render URL into `app.json → expo.extra.apiUrl`. Until you do, the placeholder `YOUR-RENDER-APP` keeps the app in offline mode.
4. Optional: set `APP_KEY` on the server and `expo.extra.appKey` in the app. This is obfuscation, not security.

Free-tier services sleep when idle, so the first sync after a nap can be slow. Sync is best-effort and never blocks the game.

## License

MIT. See [LICENSE](LICENSE).
