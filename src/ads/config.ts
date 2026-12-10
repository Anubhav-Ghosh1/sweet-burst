import { Platform } from 'react-native';

/**
 * ============================  AD CONFIG  ============================
 * Keep USE_TEST_ADS = true until your AdMob account + app are approved.
 * Test IDs are ALWAYS used in __DEV__ builds regardless of this flag.
 * Clicking your own live ads (or serving live ads in dev) can get the
 * AdMob account banned — never flip this while developing.
 */
export const USE_TEST_ADS = true;

/** App-open ad on resume (only after >4h in background and level > 10). */
export const ENABLE_APP_OPEN = true;

/** In __DEV__ without the native module, simulate a successful rewarded view so flows can be tested. */
export const DEV_SIMULATE_REWARDED = true;

export type AdUnitKey = 'banner' | 'interstitial' | 'rewarded' | 'rewardedInterstitial' | 'appOpen';
export type AdUnitIds = Record<AdUnitKey, string>;

/** Google's official, always-safe demo ad units. https://developers.google.com/admob/android/test-ads */
const TEST_IDS: AdUnitIds = Platform.select<AdUnitIds>({
  ios: {
    banner: 'ca-app-pub-3940256099942544/2435281174', // adaptive banner
    interstitial: 'ca-app-pub-3940256099942544/4411468910',
    rewarded: 'ca-app-pub-3940256099942544/1712485313',
    rewardedInterstitial: 'ca-app-pub-3940256099942544/6978759866',
    appOpen: 'ca-app-pub-3940256099942544/5575463023',
  },
  default: {
    banner: 'ca-app-pub-3940256099942544/9214589741', // adaptive banner
    interstitial: 'ca-app-pub-3940256099942544/1033173712',
    rewarded: 'ca-app-pub-3940256099942544/5224354917',
    rewardedInterstitial: 'ca-app-pub-3940256099942544/5354046379',
    appOpen: 'ca-app-pub-3940256099942544/9257395921',
  },
});

/**
 * TODO(production): replace every placeholder below with your REAL AdMob ad unit IDs
 * (AdMob console → Apps → Sweet Burst → Ad units). Also replace the test APP IDs in
 * app.json → plugins → react-native-google-mobile-ads (androidAppId / iosAppId).
 */
const PROD_IDS: AdUnitIds = Platform.select<AdUnitIds>({
  ios: {
    banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/IOS_BANNER_TODO',
    interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/IOS_INTERSTITIAL_TODO',
    rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/IOS_REWARDED_TODO',
    rewardedInterstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/IOS_REWARDED_INTERSTITIAL_TODO',
    appOpen: 'ca-app-pub-XXXXXXXXXXXXXXXX/IOS_APP_OPEN_TODO',
  },
  default: {
    banner: 'ca-app-pub-XXXXXXXXXXXXXXXX/ANDROID_BANNER_TODO',
    interstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/ANDROID_INTERSTITIAL_TODO',
    rewarded: 'ca-app-pub-XXXXXXXXXXXXXXXX/ANDROID_REWARDED_TODO',
    rewardedInterstitial: 'ca-app-pub-XXXXXXXXXXXXXXXX/ANDROID_REWARDED_INTERSTITIAL_TODO',
    appOpen: 'ca-app-pub-XXXXXXXXXXXXXXXX/ANDROID_APP_OPEN_TODO',
  },
});

const isPlaceholder = (id: string) => id.includes('XXXX') || id.includes('TODO');

export const USING_TEST_ADS = __DEV__ || USE_TEST_ADS;

/** Resolved unit IDs. Any unfilled production placeholder silently falls back to the test unit. */
export const AD_UNITS: AdUnitIds = (Object.keys(TEST_IDS) as AdUnitKey[]).reduce((acc, k) => {
  const prod = PROD_IDS[k];
  acc[k] = USING_TEST_ADS || isPlaceholder(prod) ? TEST_IDS[k] : prod;
  return acc;
}, {} as AdUnitIds);

/** Frequency / policy rules. Tuned for revenue without hurting retention or AdMob policy. */
export const AD_RULES = {
  /** min gap between two interstitials (also counts app-open ads) */
  interstitialMinIntervalMs: 90_000,
  /** player must have COMPLETED this level (unlockedLevel > this) before any interstitial */
  interstitialMinCompletedLevel: 5,
  /** show on every Nth level end */
  interstitialEveryNLevelEnds: 2,
  /** no interstitial within this window after a rewarded ad */
  rewardedGraceMs: 60_000,
  /** never show an interstitial this soon after app launch */
  sessionStartGraceMs: 60_000,
  /** app-open: min time in background before showing on resume */
  appOpenMinBackgroundMs: 4 * 60 * 60 * 1000,
  /** app-open: player must be past this level */
  appOpenMinLevel: 10,
  /** loaded interstitial/rewarded ads expire after 1h (app-open after 4h) */
  fullscreenExpiryMs: 55 * 60 * 1000,
  appOpenExpiryMs: 3.8 * 60 * 60 * 1000,
  /** retry backoff after load errors */
  retryBaseMs: 5_000,
  retryMaxMs: 5 * 60_000,
} as const;

export const REQUEST_OPTIONS = {
  keywords: ['puzzle game', 'casual game', 'match 3', 'family games'],
};
