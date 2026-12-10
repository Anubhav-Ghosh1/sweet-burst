/**
 * Lazy, crash-proof access to react-native-google-mobile-ads.
 * In Expo Go (or any build without the native module) requiring / touching the
 * module throws — we swallow that and return null so the rest of the app keeps working.
 * Web uses gma.web.ts which always returns null.
 */
export type GMAModule = typeof import('react-native-google-mobile-ads');

let cached: GMAModule | null | undefined;

export function getGMA(): GMAModule | null {
  if (cached !== undefined) return cached;
  try {
    const mod = require('react-native-google-mobile-ads') as GMAModule;
    // Touch the native module once; throws if it isn't linked in this binary.
    mod.MobileAds();
    cached = mod;
  } catch (e) {
    if (__DEV__) console.log('[ads] native ads module unavailable – running in no-op mode');
    cached = null;
  }
  return cached;
}
