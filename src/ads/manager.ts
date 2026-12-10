/**
 * Full-screen ad manager: consent → init → preload → frequency-capped show.
 * Every public function is safe to call when the native module is missing (web / Expo Go).
 */
import { Alert, AppState, type AppStateStatus, Platform } from 'react-native';

import { setMusicEnabled } from '@/audio/sfx';
import { useGameStore } from '@/store/useGameStore';
import type { AdPlacement } from '@/types/contracts';

import { AD_RULES, AD_UNITS, DEV_SIMULATE_REWARDED, ENABLE_APP_OPEN, REQUEST_OPTIONS } from './config';
import { getGMA } from './gma';

// ---------------------------------------------------------------- types

type Kind = 'interstitial' | 'rewarded' | 'rewardedInterstitial' | 'appOpen';

/** Structural subset of the library's MobileAd we rely on. */
interface FullScreenAd {
  readonly loaded: boolean;
  load(): void;
  show(): Promise<void>;
  addAdEventListener(type: string, listener: (payload?: unknown) => void): () => void;
  removeAllListeners(): void;
}

interface Slot {
  kind: Kind;
  ad: FullScreenAd | null;
  loaded: boolean;
  loading: boolean;
  loadedAt: number;
  attempts: number;
  retryTimer: ReturnType<typeof setTimeout> | null;
}

export type AdsStatus = 'idle' | 'initializing' | 'ready' | 'unavailable';

// ---------------------------------------------------------------- state

let status: AdsStatus = 'idle';
let initPromise: Promise<void> | null = null;
let privacyOptionsRequired = false;
let isShowing = false;
let gameplayActive = false;

const sessionStart = Date.now();
let lastFullscreenAt = 0; // interstitial or app-open
let lastRewardedAt = 0;
let levelEndsSinceInterstitial = 0;

const slots: Record<Kind, Slot> = {
  interstitial: mkSlot('interstitial'),
  rewarded: mkSlot('rewarded'),
  rewardedInterstitial: mkSlot('rewardedInterstitial'),
  appOpen: mkSlot('appOpen'),
};

function mkSlot(kind: Kind): Slot {
  return { kind, ad: null, loaded: false, loading: false, loadedAt: 0, attempts: 0, retryTimer: null };
}

// ---------------------------------------------------------------- change subscription (for hooks)

const listeners = new Set<() => void>();
let version = 0;
function emit() {
  version++;
  listeners.forEach((l) => {
    try {
      l();
    } catch {}
  });
}
/** Subscribe to any ad-state change (load/close/init). Returns unsubscribe. */
export function subscribeAds(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
/** Monotonic counter, changes whenever ad state changes (useSyncExternalStore snapshot). */
export function getAdsVersion(): number {
  return version;
}

// ---------------------------------------------------------------- helpers

const now = () => Date.now();
const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
const log = (...a: unknown[]) => {
  if (__DEV__) console.log('[ads]', ...a);
};

function notify(title: string, message: string) {
  if (Platform.OS === 'web') {
    try {
      (globalThis as { alert?: (m: string) => void }).alert?.(`${title}\n${message}`);
    } catch {}
    return;
  }
  Alert.alert(title, message);
}

function noVideo() {
  notify('No video available', 'No video available, try again shortly 🍬');
}

function isFresh(slot: Slot): boolean {
  if (!slot.loaded || !slot.ad) return false;
  const ttl = slot.kind === 'appOpen' ? AD_RULES.appOpenExpiryMs : AD_RULES.fullscreenExpiryMs;
  if (now() - slot.loadedAt > ttl) {
    // expired: throw away and fetch a new one
    recreate(slot);
    return false;
  }
  return true;
}

function unlockedLevel(): number {
  try {
    return useGameStore.getState().unlockedLevel;
  } catch {
    return 1;
  }
}

function pauseMusic(paused: boolean) {
  try {
    setMusicEnabled(!paused && useGameStore.getState().settings.music);
  } catch {}
}

// ---------------------------------------------------------------- loading

function createAd(kind: Kind): FullScreenAd | null {
  const g = getGMA();
  if (!g) return null;
  try {
    switch (kind) {
      case 'interstitial':
        return g.InterstitialAd.createForAdRequest(AD_UNITS.interstitial, REQUEST_OPTIONS) as unknown as FullScreenAd;
      case 'rewarded':
        return g.RewardedAd.createForAdRequest(AD_UNITS.rewarded, REQUEST_OPTIONS) as unknown as FullScreenAd;
      case 'rewardedInterstitial':
        return g.RewardedInterstitialAd.createForAdRequest(AD_UNITS.rewardedInterstitial, REQUEST_OPTIONS) as unknown as FullScreenAd;
      case 'appOpen':
        return g.AppOpenAd.createForAdRequest(AD_UNITS.appOpen, REQUEST_OPTIONS) as unknown as FullScreenAd;
    }
  } catch (e) {
    log('create failed', kind, e);
    return null;
  }
}

function attach(slot: Slot) {
  const g = getGMA();
  const ad = slot.ad;
  if (!g || !ad) return;
  const onLoaded = () => {
    slot.loaded = true;
    slot.loading = false;
    slot.loadedAt = now();
    slot.attempts = 0;
    emit();
  };
  ad.addAdEventListener(g.AdEventType.LOADED, onLoaded);
  if (slot.kind === 'rewarded' || slot.kind === 'rewardedInterstitial') {
    ad.addAdEventListener(g.RewardedAdEventType.LOADED, onLoaded);
  }
  ad.addAdEventListener(g.AdEventType.ERROR, (err) => {
    log('error', slot.kind, err);
    slot.loaded = false;
    slot.loading = false;
    emit();
    scheduleRetry(slot);
  });
  ad.addAdEventListener(g.AdEventType.CLOSED, () => {
    slot.loaded = false;
    slot.loading = false;
    emit();
    // preload the next one right away
    setTimeout(() => load(slot), 1_000);
  });
}

function recreate(slot: Slot) {
  try {
    slot.ad?.removeAllListeners();
  } catch {}
  slot.ad = null;
  slot.loaded = false;
  slot.loading = false;
  load(slot);
}

function load(slot: Slot) {
  if (status !== 'ready') return;
  if (slot.kind === 'appOpen' && !ENABLE_APP_OPEN) return;
  if (slot.loading || slot.loaded) return;
  if (slot.retryTimer) {
    clearTimeout(slot.retryTimer);
    slot.retryTimer = null;
  }
  if (!slot.ad) {
    slot.ad = createAd(slot.kind);
    if (!slot.ad) return;
    attach(slot);
  }
  try {
    slot.loading = true;
    slot.ad.load();
  } catch (e) {
    slot.loading = false;
    log('load threw', slot.kind, e);
    scheduleRetry(slot);
  }
}

function scheduleRetry(slot: Slot) {
  if (slot.retryTimer) return;
  slot.attempts++;
  const delay = Math.min(AD_RULES.retryMaxMs, AD_RULES.retryBaseMs * 2 ** (slot.attempts - 1)) + Math.random() * 1_000;
  slot.retryTimer = setTimeout(() => {
    slot.retryTimer = null;
    recreate(slot);
  }, delay);
}

async function waitForLoad(candidates: Slot[], timeoutMs: number): Promise<Slot | null> {
  const end = now() + timeoutMs;
  candidates.forEach(load);
  while (now() < end) {
    const s = candidates.find(isFresh);
    if (s) return s;
    if (!candidates.some((c) => c.loading)) break;
    await wait(250);
  }
  return candidates.find(isFresh) ?? null;
}

// ---------------------------------------------------------------- showing

function showSlot(slot: Slot, rewarded: boolean): Promise<{ shown: boolean; earned: boolean }> {
  const g = getGMA();
  const ad = slot.ad;
  if (!g || !ad) return Promise.resolve({ shown: false, earned: false });

  return new Promise((resolve) => {
    let earned = false;
    let opened = false;
    let done = false;
    const unsubs: (() => void)[] = [];
    const finish = (shown: boolean) => {
      if (done) return;
      done = true;
      unsubs.forEach((u) => {
        try {
          u();
        } catch {}
      });
      isShowing = false;
      pauseMusic(false);
      emit();
      resolve({ shown, earned });
    };

    unsubs.push(ad.addAdEventListener(g.AdEventType.OPENED, () => (opened = true)));
    if (rewarded) unsubs.push(ad.addAdEventListener(g.RewardedAdEventType.EARNED_REWARD, () => (earned = true)));
    // small delay: on some devices EARNED_REWARD arrives just after CLOSED
    unsubs.push(ad.addAdEventListener(g.AdEventType.CLOSED, () => setTimeout(() => finish(true), 350)));
    unsubs.push(ad.addAdEventListener(g.AdEventType.ERROR, () => finish(opened)));

    isShowing = true;
    slot.loaded = false;
    pauseMusic(true);
    emit();
    ad.show().catch((e) => {
      log('show failed', slot.kind, e);
      finish(false);
      recreate(slot);
    });
  });
}

// ---------------------------------------------------------------- init

/**
 * Gathers consent (UMP: GDPR/US-state forms and, if configured in AdMob "Privacy & messaging",
 * the iOS ATT pre-prompt + system prompt), sets request config, initializes the SDK and preloads.
 * Idempotent; safe to call many times. Never throws.
 */
export function initAds(): Promise<void> {
  if (!initPromise) {
    initPromise = doInit().catch((e) => {
      log('init failed', e);
      status = 'unavailable';
      initPromise = null; // allow a later retry
      emit();
    });
  }
  return initPromise;
}

async function doInit(): Promise<void> {
  const g = getGMA();
  if (!g) {
    status = 'unavailable';
    emit();
    return;
  }
  status = 'initializing';
  emit();

  let canRequestAds = false;
  try {
    const info = await g.AdsConsent.gatherConsent();
    canRequestAds = info.canRequestAds;
    privacyOptionsRequired = info.privacyOptionsRequirementStatus === g.AdsConsentPrivacyOptionsRequirementStatus.REQUIRED;
  } catch (e) {
    log('consent error', e);
    try {
      // offline etc. — fall back to the consent stored from a previous session
      const info = await g.AdsConsent.getConsentInfo();
      canRequestAds = info.canRequestAds;
    } catch {}
  }

  if (!canRequestAds) {
    status = 'unavailable';
    initPromise = null; // retry consent next time someone asks for an ad
    emit();
    return;
  }

  const mobileAds = g.MobileAds();
  await mobileAds.setRequestConfiguration({
    maxAdContentRating: g.MaxAdContentRating.PG,
    tagForChildDirectedTreatment: false,
    tagForUnderAgeOfConsent: false,
  });
  await mobileAds.initialize();

  status = 'ready';
  emit();

  load(slots.rewarded);
  load(slots.interstitial);
  load(slots.rewardedInterstitial);
  if (ENABLE_APP_OPEN && unlockedLevel() > AD_RULES.appOpenMinLevel) load(slots.appOpen);
  setupAppOpen();
}

/** Current SDK status. */
export function getAdsStatus(): AdsStatus {
  return status;
}

/** GDPR: when true you MUST show a "Privacy settings" entry (e.g. in Settings) that calls showPrivacyOptions(). */
export function isPrivacyOptionsRequired(): boolean {
  return privacyOptionsRequired;
}

/** Re-opens the UMP privacy options form. */
export async function showPrivacyOptions(): Promise<void> {
  const g = getGMA();
  if (!g) return;
  try {
    await g.AdsConsent.showPrivacyOptionsForm();
  } catch (e) {
    log('privacy form failed', e);
  }
}

/**
 * Tell the ad manager whether the player is in the middle of a level.
 * While active, no interstitial / app-open ad is ever shown (AdMob: no ads mid-gameplay).
 */
export function setGameplayActive(active: boolean): void {
  gameplayActive = active;
}

// ---------------------------------------------------------------- interstitial

/** Pure check (no side effects) whether an interstitial would be allowed right now. */
export function canShowInterstitial(): boolean {
  const t = now();
  return (
    status === 'ready' &&
    !isShowing &&
    !gameplayActive &&
    unlockedLevel() > AD_RULES.interstitialMinCompletedLevel &&
    levelEndsSinceInterstitial >= AD_RULES.interstitialEveryNLevelEnds &&
    t - lastFullscreenAt >= AD_RULES.interstitialMinIntervalMs &&
    t - lastRewardedAt >= AD_RULES.rewardedGraceMs &&
    t - sessionStart >= AD_RULES.sessionStartGraceMs
  );
}

/**
 * Call at natural breaks only: 'level_complete' / 'level_fail' (after the result popup is
 * dismissed, before navigating) or 'map_return'. Resolves after the ad closes (or immediately
 * if skipped by frequency rules). Never throws.
 */
export async function showInterstitial(placement: AdPlacement): Promise<void> {
  try {
    if (placement.startsWith('rewarded_')) return; // rewarded placements never get forced ads
    if (placement === 'level_complete' || placement === 'level_fail') levelEndsSinceInterstitial++;
    if (!canShowInterstitial()) return;
    const slot = slots.interstitial;
    if (!isFresh(slot)) {
      load(slot); // try again at the next opportunity
      return;
    }
    log('show interstitial @', placement);
    const r = await showSlot(slot, false);
    if (r.shown) {
      lastFullscreenAt = now();
      levelEndsSinceInterstitial = 0;
    }
  } catch (e) {
    log('interstitial error', e);
  }
}

// ---------------------------------------------------------------- rewarded

/** True when a rewarded (or rewarded-interstitial fallback) ad can be shown immediately. */
export function isRewardedReady(): boolean {
  if (status === 'unavailable' && __DEV__ && DEV_SIMULATE_REWARDED && !getGMA()) return true;
  if (status !== 'ready') return false;
  return isFreshNoSideEffect(slots.rewarded) || isFreshNoSideEffect(slots.rewardedInterstitial);
}

function isFreshNoSideEffect(slot: Slot): boolean {
  const ttl = slot.kind === 'appOpen' ? AD_RULES.appOpenExpiryMs : AD_RULES.fullscreenExpiryMs;
  return slot.loaded && !!slot.ad && now() - slot.loadedAt <= ttl;
}

async function showRewardedInternal(placement: AdPlacement, prefer: 'rewarded' | 'rewardedInterstitial'): Promise<boolean> {
  try {
    if (isShowing) return false;
    if (status !== 'ready') await initAds();

    if (status !== 'ready') {
      if (__DEV__ && DEV_SIMULATE_REWARDED && !getGMA()) {
        log('simulated rewarded @', placement);
        await wait(600);
        lastRewardedAt = now();
        useGameStore.getState().recordAdWatched();
        return true;
      }
      noVideo();
      return false;
    }

    const order = prefer === 'rewarded' ? [slots.rewarded, slots.rewardedInterstitial] : [slots.rewardedInterstitial, slots.rewarded];
    const slot = order.find(isFresh) ?? (await waitForLoad(order, 2_500));
    if (!slot) {
      noVideo();
      return false;
    }

    log('show', slot.kind, '@', placement);
    const r = await showSlot(slot, true);
    lastRewardedAt = now();
    if (r.earned) {
      useGameStore.getState().recordAdWatched();
      return true;
    }
    if (!r.shown) noVideo();
    return false;
  } catch (e) {
    log('rewarded error', e);
    return false;
  }
}

/**
 * User-initiated rewarded video. Resolves true ONLY when the user earned the reward.
 * Falls back to a rewarded interstitial if no rewarded ad is loaded.
 * Grant the reward in the caller when this resolves true.
 */
export function showRewarded(placement: AdPlacement): Promise<boolean> {
  return showRewardedInternal(placement, 'rewarded');
}

/**
 * Rewarded interstitial for opt-in "bonus" offers. POLICY: you must show an intro screen that
 * states the reward and lets the user skip BEFORE calling this (see <RewardedBonusIntro/>).
 */
export function showRewardedInterstitial(placement: AdPlacement): Promise<boolean> {
  return showRewardedInternal(placement, 'rewardedInterstitial');
}

// ---------------------------------------------------------------- app open

let appOpenSetup = false;
let backgroundedAt = 0;

function setupAppOpen() {
  if (appOpenSetup || !ENABLE_APP_OPEN) return;
  appOpenSetup = true;
  AppState.addEventListener('change', (s: AppStateStatus) => {
    if (s === 'background') {
      if (!isShowing) backgroundedAt = now();
      return;
    }
    if (s !== 'active' || !backgroundedAt) return;
    const away = now() - backgroundedAt;
    backgroundedAt = 0;
    if (away >= AD_RULES.appOpenMinBackgroundMs) void maybeShowAppOpen();
  });
}

async function maybeShowAppOpen() {
  try {
    if (status !== 'ready' || isShowing || gameplayActive) return;
    if (unlockedLevel() <= AD_RULES.appOpenMinLevel) return;
    if (now() - lastFullscreenAt < AD_RULES.interstitialMinIntervalMs) return;
    if (now() - lastRewardedAt < AD_RULES.rewardedGraceMs) return;
    // After 4h away the cached ad has usually expired; allow a short load window only.
    const slot = isFresh(slots.appOpen) ? slots.appOpen : await waitForLoad([slots.appOpen], 3_000);
    if (!slot || gameplayActive || isShowing) return;
    const r = await showSlot(slot, false);
    if (r.shown) lastFullscreenAt = now();
  } catch (e) {
    log('app open error', e);
  }
}
