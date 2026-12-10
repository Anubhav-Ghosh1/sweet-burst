import { memo, useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import type { CandyColor, SpecialType } from '@/types/contracts';

import { Candy } from './Candy';
import { fallDuration, T } from './theme';

export interface TileViewProps {
  id: number;
  color: CandyColor | null;
  special: SpecialType;
  ingredient: boolean;
  r: number;
  c: number;
  size: number;
  /** Where the tile appears from when it mounts (spawn above board / created special). */
  enterR?: number;
  enterC?: number;
  enterPop?: boolean;
  selected: boolean;
  hint: boolean;
}

/**
 * One candy on the board. Position/scale live in shared values so moving a tile only
 * touches the UI thread; the component re-renders only when its own props change.
 */
export const TileView = memo(function TileView(p: TileViewProps) {
  const { size, r, c } = p;
  const x = useSharedValue((p.enterC ?? c) * size);
  const y = useSharedValue((p.enterR ?? r) * size);
  const pop = useSharedValue(p.enterPop ? 0.2 : 1);
  const sel = useSharedValue(1);
  const pulse = useSharedValue(1);
  const squash = useSharedValue(1);
  const lift = useSharedValue(1);
  const wobble = useSharedValue(0);
  const firstSpecial = useRef(true);

  // Entry pop for freshly created specials.
  useEffect(() => {
    if (p.enterPop) pop.value = withSpring(1, { damping: 9, stiffness: 220 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Animate to target cell whenever r/c/size change (swap, fall, shuffle).
  useEffect(() => {
    const tx = c * size;
    const ty = r * size;
    const dy = (ty - y.value) / size;
    const swapping = Math.abs(x.value - tx) > 0.5 || (Math.abs(dy) > 0.01 && dy <= 0.05);
    if (Math.abs(x.value - tx) > 0.5) {
      x.value = withTiming(tx, { duration: T.swap, easing: Easing.out(Easing.back(1.4)) });
    }
    if (swapping) {
      // small lift while sliding past the neighbour
      lift.value = withSequence(withTiming(1.12, { duration: T.swap * 0.45 }), withSpring(1, { damping: 9, stiffness: 300 }));
    }
    if (dy > 0.05) {
      // falling: accelerate, then a small landing squash
      const d = fallDuration(dy);
      y.value = withTiming(ty, { duration: d, easing: Easing.in(Easing.quad) });
      squash.value = withSequence(
        withTiming(1, { duration: d }),
        withTiming(0.86, { duration: 70 }),
        withSpring(1, { damping: 7, stiffness: 260 }),
      );
    } else if (Math.abs(dy) > 0.01) {
      y.value = withTiming(ty, { duration: T.swap, easing: Easing.out(Easing.back(1.4)) });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, c, size]);

  // Pop when the tile turns into a special.
  useEffect(() => {
    if (firstSpecial.current) {
      firstSpecial.current = false;
      return;
    }
    pop.value = withSequence(withTiming(1.4, { duration: 120 }), withSpring(1, { damping: 8, stiffness: 200 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.special]);

  useEffect(() => {
    sel.value = withSpring(p.selected ? 1.14 : 1, { damping: 10, stiffness: 260 });
    if (p.selected) {
      wobble.value = withRepeat(withSequence(withTiming(1, { duration: 140 }), withTiming(-1, { duration: 280 }), withTiming(0, { duration: 140 })), -1);
    } else {
      cancelAnimation(wobble);
      wobble.value = withTiming(0, { duration: 100 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.selected]);

  useEffect(() => {
    if (p.hint) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.16, { duration: 320 }), withTiming(0.96, { duration: 320 })),
        -1,
        true,
      );
    } else {
      cancelAnimation(pulse);
      pulse.value = withTiming(1, { duration: 120 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.hint]);

  const style = useAnimatedStyle(() => {
    const s = pop.value * sel.value * pulse.value * lift.value;
    return {
      transform: [
        { translateX: x.value },
        { translateY: y.value + (1 - squash.value) * size * 0.5 },
        { scaleX: s * (2 - squash.value) },
        { scaleY: s * squash.value },
        { rotate: `${wobble.value * 7}deg` },
      ],
    };
  });

  const inner = Math.round(size * 0.9);
  return (
    <Animated.View style={[styles.tile, { width: size, height: size }, style]}>
      {p.selected ? <View style={[styles.selRing, { borderRadius: size / 2 }]} /> : null}
      <Candy color={p.color} special={p.special} ingredient={p.ingredient} size={inner} />
    </Animated.View>
  );
});

const styles = StyleSheet.create({
  tile: { position: 'absolute', left: 0, top: 0, alignItems: 'center', justifyContent: 'center' },
  selRing: {
    position: 'absolute',
    left: 1,
    top: 1,
    right: 1,
    bottom: 1,
    backgroundColor: 'rgba(255,255,255,0.28)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.9)',
  },
});
