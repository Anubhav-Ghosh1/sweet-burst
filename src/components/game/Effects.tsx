import { memo, useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import type { CandyColor, SpecialType } from '@/types/contracts';

import { Candy } from './Candy';
import { CANDY_PALETTE, comboWord, RAINBOW_STOPS } from './theme';

// ---------------------------------------------------------------------------
// Effect descriptors (created by the controller, rendered by the board)
// ---------------------------------------------------------------------------
export type EffectItem =
  | { kind: 'burst'; key: string; r: number; c: number; color: CandyColor | null; special: SpecialType; ingredient: boolean }
  | { kind: 'beam'; key: string; r: number; c: number; dir: 'h' | 'v' }
  | { kind: 'shock'; key: string; r: number; c: number; radius: number }
  | { kind: 'score'; key: string; x: number; y: number; value: number; color: string };

// ---------------------------------------------------------------------------
// Burst: candy shrinks/spins away and throws out a ring of sugar particles
// ---------------------------------------------------------------------------
const PARTICLES = 7;

const Particle = memo(function Particle({
  progress,
  angle,
  dist,
  color,
  size,
}: {
  progress: SharedValue<number>;
  angle: number;
  dist: number;
  color: string;
  size: number;
}) {
  const st = useAnimatedStyle(() => {
    const t = progress.value;
    return {
      opacity: interpolate(t, [0, 0.15, 1], [0, 1, 0]),
      transform: [
        { translateX: Math.cos(angle) * dist * t },
        { translateY: Math.sin(angle) * dist * t + 18 * t * t },
        { scale: interpolate(t, [0, 0.3, 1], [0.4, 1, 0.3]) },
      ],
    };
  });
  return <Animated.View style={[styles.particle, { width: size, height: size, borderRadius: size / 2, marginLeft: -size / 2, marginTop: -size / 2, backgroundColor: color }, st]} />;
});

export const Burst = memo(function Burst({
  r,
  c,
  size,
  color,
  special,
  ingredient,
}: {
  r: number;
  c: number;
  size: number;
  color: CandyColor | null;
  special: SpecialType;
  ingredient: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const candy = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.45], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(t.value, [0, 0.12, 0.45], [1, 1.2, 0.1], 'clamp') }, { rotate: `${t.value * 90}deg` }],
  }));
  const flash = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.4], [0, 0.85, 0], 'clamp'),
    transform: [{ scale: interpolate(t.value, [0, 0.4], [0.3, 1.4], 'clamp') }],
  }));
  const pal = color ? CANDY_PALETTE[color] : null;
  const pColor = (i: number) => (pal ? (i % 2 ? pal.light : pal.base) : RAINBOW_STOPS[i % RAINBOW_STOPS.length]);
  const ps = Math.max(4, size * 0.14);
  return (
    <View pointerEvents="none" style={[styles.abs, { left: c * size, top: r * size, width: size, height: size }]}>
      <Animated.View style={[styles.flash, { borderRadius: size / 2 }, flash]} />
      <Animated.View style={[styles.center, candy]}>
        <Candy color={color} special={special} ingredient={ingredient} size={Math.round(size * 0.9)} />
      </Animated.View>
      {Array.from({ length: PARTICLES }, (_, i) => (
        <Particle
          key={i}
          progress={t}
          angle={(i / PARTICLES) * Math.PI * 2 + r + c}
          dist={size * (0.7 + (i % 3) * 0.18)}
          color={pColor(i)}
          size={ps}
        />
      ))}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Beam: striped candy laser across a row / column
// ---------------------------------------------------------------------------
export const Beam = memo(function Beam({
  r,
  c,
  dir,
  size,
  rows,
  cols,
}: {
  r: number;
  c: number;
  dir: 'h' | 'v';
  size: number;
  rows: number;
  cols: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 420, easing: Easing.out(Easing.quad) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 1], [0, 1, 0]),
    transform: dir === 'h' ? [{ scaleX: interpolate(t.value, [0, 0.35], [0.05, 1], 'clamp') }] : [{ scaleY: interpolate(t.value, [0, 0.35], [0.05, 1], 'clamp') }],
  }));
  const thick = size * 0.5;
  const frame =
    dir === 'h'
      ? { left: 0, top: r * size + (size - thick) / 2, width: cols * size, height: thick }
      : { left: c * size + (size - thick) / 2, top: 0, width: thick, height: rows * size };
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, frame, st]}>
      <LinearGradient
        colors={['rgba(255,255,255,0)', '#FFFFFF', 'rgba(255,255,255,0)']}
        start={dir === 'h' ? { x: 0, y: 0 } : { x: 0, y: 0 }}
        end={dir === 'h' ? { x: 0, y: 1 } : { x: 1, y: 0 }}
        style={StyleSheet.absoluteFill}
      />
    </Animated.View>
  );
});

// ---------------------------------------------------------------------------
// Shockwave ring for wrapped / rainbow explosions
// ---------------------------------------------------------------------------
export const Shock = memo(function Shock({ r, c, size, radius }: { r: number; c: number; size: number; radius: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 500, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const d = size * (radius * 2 + 1);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.2, 1], [0, 1, 0]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.2, 1.1]) }],
  }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.abs,
        styles.shock,
        { left: c * size + size / 2 - d / 2, top: r * size + size / 2 - d / 2, width: d, height: d, borderRadius: d / 2 },
        st,
      ]}
    />
  );
});

// ---------------------------------------------------------------------------
// Floating score popup
// ---------------------------------------------------------------------------
export const ScorePopup = memo(function ScorePopup({ x, y, value, color }: { x: number; y: number; value: number; color: string }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.7, 1], [0, 1, 1, 0]),
    transform: [
      { translateY: -40 * t.value },
      { scale: interpolate(t.value, [0, 0.15, 0.3], [0.4, 1.25, 1], 'clamp') },
    ],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, { left: x - 60, top: y - 16, width: 120, alignItems: 'center' }, st]}>
      <Text style={[styles.score, { color }]}>+{value}</Text>
    </Animated.View>
  );
});

// ---------------------------------------------------------------------------
// Big combo callout ("Sweet!", "Yummy!", "Delish!", "Sugar Rush!")
// ---------------------------------------------------------------------------
export const ComboCallout = memo(function ComboCallout({ combo }: { combo: number }) {
  const word = comboWord(combo);
  const t = useSharedValue(0);
  const out = useSharedValue(1);
  useEffect(() => {
    t.value = 0;
    out.value = 1;
    t.value = withSpring(1, { damping: 8, stiffness: 180 });
    out.value = withDelay(750, withTiming(0, { duration: 260 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: out.value * Math.min(1, t.value * 2),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.3, 1]) * interpolate(out.value, [0, 1], [1.3, 1]) }, { rotate: `${(1 - t.value) * -12}deg` }],
  }));
  if (!word) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.combo, st]}>
      <Text style={[styles.comboShadow]}>{word.text}</Text>
      <Text style={[styles.comboText, { color: word.colors[1], textShadowColor: word.colors[0] }]}>{word.text}</Text>
    </Animated.View>
  );
});

/** Short screen shake helper for big explosions. */
export function shake(sv: SharedValue<number>, power = 6) {
  sv.value = withSequence(
    withTiming(power, { duration: 40 }),
    withTiming(-power, { duration: 60 }),
    withTiming(power * 0.6, { duration: 60 }),
    withTiming(0, { duration: 60 }),
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  center: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' },
  flash: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,255,255,0.9)' },
  particle: { position: 'absolute', left: '50%', top: '50%' },
  shock: { borderWidth: 4, borderColor: 'rgba(255,240,170,0.95)', backgroundColor: 'rgba(255,240,170,0.18)' },
  score: {
    fontSize: 22,
    fontWeight: '900',
    textShadowColor: 'rgba(0,0,0,0.55)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 3,
  },
  combo: { position: 'absolute', left: 0, right: 0, top: '38%', alignItems: 'center' },
  comboText: {
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 12,
  },
  comboShadow: {
    position: 'absolute',
    fontSize: 52,
    fontWeight: '900',
    letterSpacing: 1,
    color: '#3B1D6E',
    transform: [{ translateY: 4 }],
  },
});
