import * as Haptics from 'expo-haptics';

import { useGameStore } from '@/store/useGameStore';

/** Candy palette — mirrors tailwind.config.js `candy.*` colors. */
export const colors = {
  pink: '#FF6FB5',
  purple: '#8B5CF6',
  deep: '#3B1D6E',
  gold: '#FFC83D',
  mint: '#4ADE80',
  sky: '#38BDF8',
  cream: '#FFF4E6',
  white: '#FFFFFF',
  red: '#FF4D6D',
  orange: '#FF9F1C',
} as const;

type Grad = readonly [string, string, ...string[]];

export const gradients = {
  primary: ['#FF8AC5', '#FF4FA3', '#E0307F'] as Grad,
  secondary: ['#7DD3FC', '#38BDF8', '#0284C7'] as Grad,
  gold: ['#FFE38A', '#FFC83D', '#F59E0B'] as Grad,
  ad: ['#86EFAC', '#4ADE80', '#16A34A'] as Grad,
  disabled: ['#D4D4D8', '#A1A1AA', '#71717A'] as Grad,
  screen: ['#FFB3DA', '#FF6FB5', '#8B5CF6'] as Grad,
  night: ['#5B2A9E', '#3B1D6E', '#1E0F3D'] as Grad,
  panel: ['#FFFFFF', '#FFF4E6'] as Grad,
  frame: ['#FF9BCB', '#C026D3'] as Grad,
};

/** Fredoka font families (loaded in app/_layout). Use fontFamily instead of fontWeight. */
export const FONT = {
  black: 'Fredoka_700Bold',
  bold: 'Fredoka_600SemiBold',
  medium: 'Fredoka_500Medium',
  regular: 'Fredoka_400Regular',
} as const;

export const fonts = {
  /** chunky rounded display look */
  display: { fontFamily: FONT.black, letterSpacing: 0.5 },
};

/** Haptic feedback that respects settings.haptics; never throws. */
export function haptic(kind: 'light' | 'medium' | 'heavy' | 'success' | 'error' | 'select' = 'light') {
  try {
    if (!useGameStore.getState().settings.haptics) return;
    switch (kind) {
      case 'success':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
        break;
      case 'error':
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        break;
      case 'select':
        Haptics.selectionAsync().catch(() => {});
        break;
      default: {
        const style =
          kind === 'heavy'
            ? Haptics.ImpactFeedbackStyle.Heavy
            : kind === 'medium'
              ? Haptics.ImpactFeedbackStyle.Medium
              : Haptics.ImpactFeedbackStyle.Light;
        Haptics.impactAsync(style).catch(() => {});
      }
    }
  } catch {}
}
