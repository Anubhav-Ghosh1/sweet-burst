import * as Haptics from 'expo-haptics';

import { playSfx } from '@/audio/sfx';
import { useGameStore } from '@/store/useGameStore';

export type SfxName = 'match' | 'special' | 'combo' | 'win' | 'lose' | 'swap' | 'invalid' | 'tap' | 'coin';

/** Plays a sound effect, respecting the sound setting and never throwing. */
export function sfx(name: SfxName) {
  try {
    if (useGameStore.getState().settings?.sound === false) return;
    const res: unknown = playSfx(name);
    if (res && typeof (res as Promise<void>).catch === 'function') (res as Promise<void>).catch(() => {});
  } catch {
    // audio is best-effort
  }
}

export type HapticKind = 'light' | 'medium' | 'heavy' | 'success' | 'error';

export function haptic(kind: HapticKind) {
  try {
    if (useGameStore.getState().settings?.haptics === false) return;
    let p: Promise<void>;
    switch (kind) {
      case 'light':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
        break;
      case 'medium':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
        break;
      case 'heavy':
        p = Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
        break;
      case 'success':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        break;
      case 'error':
        p = Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
        break;
    }
    p.catch(() => {});
  } catch {
    // haptics unavailable (web / simulator)
  }
}
