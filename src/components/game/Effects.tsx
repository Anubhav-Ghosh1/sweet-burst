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
import { FONT } from '@/theme';

import { Candy } from './Candy';
import { CANDY_PALETTE, comboWord, RAINBOW_STOPS } from './theme';

// ---------------------------------------------------------------------------
// Effect descriptors (created by the controller, rendered by the board)
// ---------------------------------------------------------------------------
export type EffectItem =
  | {
      kind: 'burst';
      key: string;
      r: number;
      c: number;
      color: CandyColor | null;
      special: SpecialType;
      ingredient: boolean;
      /** Skip particles (used when a single step clears lots of tiles). */
      lite?: boolean;
    }
  | { kind: 'beam'; key: string; r: number; c: number; dir: 'h' | 'v' }
  | { kind: 'shock'; key: string; r: number; c: number; radius: number }
  | { kind: 'link'; key: string; r: number; c: number; len: number; dir: 'h' | 'v'; color: CandyColor }
  | { kind: 'score'; key: string; x: number; y: number; value: number; color: string; mult: number };

// ---------------------------------------------------------------------------
// Burst: candy pops and throws out a ring of sugar particles.
// Cheap by design: plain candies use a coloured blob (no extra SVG mount) and all
// particles share ONE animated container, so a burst costs 3 animated views.
// ---------------------------------------------------------------------------
const PARTICLES = 6;

export const Burst = memo(function Burst({
  r,
  c,
  size,
  color,
  special,
  ingredient,
  lite,
}: {
  r: number;
  c: number;
  size: number;
  color: CandyColor | null;
  special: SpecialType;
  ingredient: boolean;
  lite?: boolean;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 440, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const body = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.4], [1, 0], 'clamp'),
    transform: [
      { scale: interpolate(t.value, [0, 0.12, 0.4], [1, 1.25, 0.1], 'clamp') },
      { rotate: `${t.value * 120}deg` },
    ],
  }));
  const ring = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.08, 0.5], [0, 0.95, 0], 'clamp'),
    transform: [{ scale: interpolate(t.value, [0, 0.5], [0.4, 1.5], 'clamp') }],
  }));
  const sparks = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.75, 1], [0, 1, 0.8, 0], 'clamp'),
    transform: [
      { translateY: 10 * t.value * t.value },
      { scale: interpolate(t.value, [0, 1], [0.25, 1.15]) },
      { rotate: `${t.value * 40}deg` },
    ],
  }));

  const pal = color ? CANDY_PALETTE[color] : null;
  const pColor = (i: number) => (pal ? (i % 2 ? pal.light : pal.base) : RAINBOW_STOPS[i % RAINBOW_STOPS.length]);
  const ps = Math.max(4, size * 0.15);
  const inner = Math.round(size * 0.78);
  const fancy = special !== 'none' || ingredient || !pal;
  return (
    <View pointerEvents="none" style={[styles.abs, { left: c * size, top: r * size, width: size, height: size }]}>
      <Animated.View
        style={[styles.ring, { borderRadius: size / 2, borderColor: pal ? pal.light : '#FFF6B0' }, ring]}
      />
      <Animated.View style={[styles.center, body]}>
        {fancy ? (
          <Candy color={color} special={special} ingredient={ingredient} size={Math.round(size * 0.9)} />
        ) : (
          <View
            style={{
              width: inner,
              height: inner,
              borderRadius: inner / 2,
              backgroundColor: pal!.base,
              borderWidth: 2,
              borderColor: pal!.light,
            }}
          >
            <View style={[styles.blobShine, { width: inner * 0.4, height: inner * 0.22, borderRadius: inner * 0.11 }]} />
          </View>
        )}
      </Animated.View>
      {lite ? null : (
        <Animated.View style={[styles.center, sparks]}>
          {Array.from({ length: PARTICLES }, (_, i) => {
            const a = (i / PARTICLES) * Math.PI * 2 + (r * 3 + c) * 0.7;
            const d = size * (0.62 + (i % 3) * 0.14);
            const s = i % 3 === 0 ? ps * 1.3 : ps;
            return (
              <View
                key={i}
                style={{
                  position: 'absolute',
                  width: s,
                  height: s,
                  borderRadius: i % 3 === 0 ? 2 : s / 2,
                  backgroundColor: pColor(i),
                  transform: [{ translateX: Math.cos(a) * d }, { translateY: Math.sin(a) * d }, { rotate: '45deg' }],
                }}
              />
            );
          })}
        </Animated.View>
      )}
    </View>
  );
});

// ---------------------------------------------------------------------------
// Match link: a glowing candy-coloured line connecting every gem in a match.
// ---------------------------------------------------------------------------
export const MatchLink = memo(function MatchLink({
  r,
  c,
  len,
  dir,
  color,
  size,
}: {
  r: number;
  c: number;
  len: number;
  dir: 'h' | 'v';
  color: CandyColor;
  size: number;
}) {
  const t = useSharedValue(0);
  const fade = useSharedValue(1);
  useEffect(() => {
    t.value = withTiming(1, { duration: 150, easing: Easing.out(Easing.quad) });
    fade.value = withDelay(260, withTiming(0, { duration: 220 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pal = CANDY_PALETTE[color];
  const thick = Math.max(6, size * 0.2);
  const glowThick = thick * 2.1;
  const span = (len - 1) * size;
  const horiz = dir === 'h';
  const x0 = c * size + size / 2;
  const y0 = r * size + size / 2;

  // Bar "draws" from the first gem to the last by sliding inside a clipped track.
  const reveal = useAnimatedStyle(() => {
    const off = (1 - t.value) * -(span + thick);
    return { transform: horiz ? [{ translateX: off }] : [{ translateY: off }] };
  });
  const wrap = useAnimatedStyle(() => ({ opacity: fade.value }));
  const nodes = useAnimatedStyle(() => ({
    transform: [{ scale: interpolate(t.value, [0, 0.6, 1], [0.2, 1.35, 1]) }],
  }));

  const track = (w: number) =>
    horiz
      ? { left: x0 - w / 2, top: y0 - w / 2, width: span + w, height: w, borderRadius: w / 2 }
      : { left: x0 - w / 2, top: y0 - w / 2, width: w, height: span + w, borderRadius: w / 2 };

  const dot = thick * 1.5;
  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, wrap]}>
      <View style={[styles.abs, styles.clipTrack, track(glowThick)]}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: pal.base, opacity: 0.35 }, reveal]} />
      </View>
      <View style={[styles.abs, styles.clipTrack, track(thick)]}>
        <Animated.View style={[StyleSheet.absoluteFill, reveal]}>
          <LinearGradient
            colors={['#FFFFFF', pal.light, '#FFFFFF']}
            start={horiz ? { x: 0, y: 0 } : { x: 0, y: 0 }}
            end={horiz ? { x: 0, y: 1 } : { x: 1, y: 0 }}
            style={[StyleSheet.absoluteFill, { borderRadius: thick / 2, borderWidth: 1.5, borderColor: pal.base }]}
          />
        </Animated.View>
      </View>
      {Array.from({ length: len }, (_, i) => (
        <Animated.View
          key={i}
          style={[
            styles.abs,
            styles.node,
            {
              left: (horiz ? x0 + i * size : x0) - dot / 2,
              top: (horiz ? y0 : y0 + i * size) - dot / 2,
              width: dot,
              height: dot,
              borderRadius: dot / 2,
              borderColor: pal.base,
            },
            nodes,
          ]}
        />
      ))}
    </Animated.View>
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
    transform:
      dir === 'h'
        ? [{ scaleX: interpolate(t.value, [0, 0.35], [0.05, 1], 'clamp') }, { scaleY: interpolate(t.value, [0, 0.2, 1], [1.6, 1, 0.4]) }]
        : [{ scaleY: interpolate(t.value, [0, 0.35], [0.05, 1], 'clamp') }, { scaleX: interpolate(t.value, [0, 0.2, 1], [1.6, 1, 0.4]) }],
  }));
  const thick = size * 0.55;
  const frame =
    dir === 'h'
      ? { left: 0, top: r * size + (size - thick) / 2, width: cols * size, height: thick }
      : { left: c * size + (size - thick) / 2, top: 0, width: thick, height: rows * size };
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, frame, st]}>
      <LinearGradient
        colors={['rgba(255,240,170,0)', '#FFFFFF', 'rgba(255,240,170,0)']}
        start={{ x: 0, y: 0 }}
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
    t.value = withTiming(1, { duration: 520, easing: Easing.out(Easing.cubic) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const d = size * (radius * 2 + 1);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.15, 1], [0, 1, 0]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.15, 1.15]) }],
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
// Floating score popup (shows the combo multiplier when > 1)
// ---------------------------------------------------------------------------
export const ScorePopup = memo(function ScorePopup({
  x,
  y,
  value,
  color,
  mult,
}: {
  x: number;
  y: number;
  value: number;
  color: string;
  mult: number;
}) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.quad) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 0.1, 0.7, 1], [0, 1, 1, 0]),
    transform: [{ translateY: -44 * t.value }, { scale: interpolate(t.value, [0, 0.15, 0.3], [0.4, 1.3, 1], 'clamp') }],
  }));
  return (
    <Animated.View pointerEvents="none" style={[styles.abs, styles.scoreWrap, { left: x - 70, top: y - 16 }, st]}>
      <Text style={[styles.score, { color }]}>+{value}</Text>
      {mult > 1 ? <Text style={styles.scoreMult}>×{mult}</Text> : null}
    </Animated.View>
  );
});

// ---------------------------------------------------------------------------
// Combo meter: "COMBO ×N" pill that bumps on every cascade step.
// ---------------------------------------------------------------------------
const METER_COLORS: [string, string][] = [
  ['#FFE14D', '#FF9F1C'],
  ['#4ADE80', '#38BDF8'],
  ['#FF6FB5', '#A855F7'],
  ['#FF4D9A', '#FFC83D'],
];

export const ComboMeter = memo(function ComboMeter({ count }: { count: number }) {
  const show = useSharedValue(0);
  const bump = useSharedValue(1);
  const visible = count >= 2;
  useEffect(() => {
    show.value = visible ? withSpring(1, { damping: 12, stiffness: 220 }) : withDelay(500, withTiming(0, { duration: 220 }));
    if (visible) bump.value = withSequence(withTiming(1.35, { duration: 90 }), withSpring(1, { damping: 6, stiffness: 260 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count, visible]);
  const st = useAnimatedStyle(() => ({
    opacity: show.value,
    transform: [{ translateY: (1 - show.value) * -14 }, { scale: show.value * bump.value }],
  }));
  const shown = Math.max(2, count);
  const colors = METER_COLORS[Math.min(METER_COLORS.length - 1, Math.max(0, shown - 2))];
  return (
    <Animated.View pointerEvents="none" style={[styles.meter, st]}>
      <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.meterPill}>
        <Text style={styles.meterLabel}>COMBO</Text>
        <Text style={styles.meterNum}>×{shown}</Text>
      </LinearGradient>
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
    t.value = withSpring(1, { damping: 7, stiffness: 170 });
    out.value = withDelay(800, withTiming(0, { duration: 260 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const st = useAnimatedStyle(() => ({
    opacity: out.value * Math.min(1, t.value * 2),
    transform: [
      { translateY: (1 - out.value) * -30 },
      { scale: interpolate(t.value, [0, 1], [0.2, 1]) * interpolate(out.value, [0, 1], [1.25, 1]) },
      { rotate: `${(1 - t.value) * -14}deg` },
    ],
  }));
  if (!word) return null;
  return (
    <Animated.View pointerEvents="none" style={[styles.combo, st]}>
      <View>
        {/* chunky outline: offset copies behind the coloured face */}
        {OUTLINE.map(([dx, dy], i) => (
          <Text key={i} style={[styles.comboText, styles.comboOutline, { transform: [{ translateX: dx }, { translateY: dy }] }]}>
            {word.text}
          </Text>
        ))}
        <Text style={[styles.comboText, { color: word.colors[1], textShadowColor: word.colors[0] }]}>{word.text}</Text>
      </View>
      <Text style={styles.comboSub}>{combo}x COMBO</Text>
    </Animated.View>
  );
});

const OUTLINE: [number, number][] = [
  [-3, 0],
  [3, 0],
  [0, -3],
  [0, 5],
];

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
  ring: { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, borderWidth: 3, backgroundColor: 'rgba(255,255,255,0.35)' },
  blobShine: { position: 'absolute', left: '16%', top: '14%', backgroundColor: 'rgba(255,255,255,0.7)' },
  clipTrack: { overflow: 'hidden' },
  node: { backgroundColor: '#FFFFFF', borderWidth: 2 },
  shock: { borderWidth: 4, borderColor: 'rgba(255,240,170,0.95)', backgroundColor: 'rgba(255,240,170,0.18)' },
  scoreWrap: { width: 140, flexDirection: 'row', alignItems: 'baseline', justifyContent: 'center' },
  score: {
    fontSize: 24,
    fontFamily: FONT.black,
    textShadowColor: 'rgba(40,10,70,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  scoreMult: {
    marginLeft: 3,
    fontSize: 15,
    fontFamily: FONT.black,
    color: '#FFE14D',
    textShadowColor: 'rgba(40,10,70,0.8)',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 2,
  },
  meter: { position: 'absolute', top: -14, left: 0, right: 0, alignItems: 'center' },
  meterPill: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: '#FFFFFF',
  },
  meterLabel: { fontFamily: FONT.black, fontSize: 13, color: '#3B1D6E', letterSpacing: 1.5, marginRight: 4 },
  meterNum: { fontFamily: FONT.black, fontSize: 20, color: '#FFFFFF', textShadowColor: '#3B1D6E', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 },
  combo: { position: 'absolute', left: 0, right: 0, top: '36%', alignItems: 'center' },
  comboText: {
    fontSize: 54,
    fontFamily: FONT.black,
    letterSpacing: 1,
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 14,
  },
  comboOutline: { position: 'absolute', left: 0, top: 0, color: '#3B1D6E', textShadowRadius: 0 },
  comboSub: {
    marginTop: -4,
    fontSize: 18,
    fontFamily: FONT.black,
    color: '#FFFFFF',
    letterSpacing: 2,
    textShadowColor: '#3B1D6E',
    textShadowOffset: { width: 0, height: 2 },
    textShadowRadius: 0,
  },
});
