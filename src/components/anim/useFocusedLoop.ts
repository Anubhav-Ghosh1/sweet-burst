import { useIsFocused } from 'expo-router';
import { useEffect, useEffectEvent } from 'react';
import { cancelAnimation, type SharedValue } from 'react-native-reanimated';

/**
 * Runs an infinite (withRepeat) animation only while the screen is focused.
 * Screens stay mounted under the stack, so without this every decorative loop on
 * Home/Map keeps ticking on the UI thread while the player is in a level.
 */
export function useFocusedLoop(sv: SharedValue<number>, start: () => void, enabled = true, resetTo = 0) {
  const focused = useIsFocused();
  const run = useEffectEvent(start);

  useEffect(() => {
    if (!focused || !enabled) {
      cancelAnimation(sv);
      return;
    }
    sv.set(resetTo);
    run();
    return () => cancelAnimation(sv);
  }, [focused, enabled, sv, resetTo]);
}
