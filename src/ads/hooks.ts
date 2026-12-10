import { useSyncExternalStore } from 'react';

import { getAdsStatus, getAdsVersion, isRewardedReady, subscribeAds, type AdsStatus } from './manager';

/** Re-renders whenever ad state changes. */
function useAdsVersion(): number {
  return useSyncExternalStore(subscribeAds, getAdsVersion, getAdsVersion);
}

/** True when a rewarded video can be shown right now — use it to enable "Watch ad" buttons. */
export function useRewardedReady(): boolean {
  useAdsVersion();
  return isRewardedReady();
}

/** 'idle' | 'initializing' | 'ready' | 'unavailable' */
export function useAdsStatus(): AdsStatus {
  useAdsVersion();
  return getAdsStatus();
}
