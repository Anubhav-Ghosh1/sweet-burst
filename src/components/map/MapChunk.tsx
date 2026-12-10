import { LinearGradient } from 'expo-linear-gradient';
import React, { memo } from 'react';
import { Pressable, Text, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withRepeat, withSequence, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { useFocusedLoop } from '@/components/anim/useFocusedLoop';
import { StarRow } from '@/components/ui';
import { TOTAL_LEVELS } from '@/types/contracts';

import { CandyTree, Cloud } from './Decor';
import { episodeOf, episodeRange, getEpisodeVisual, LEVELS_PER_EPISODE } from './episodeStyle';

export const NODE_SPACING = 96;
export const BANNER_H = 120;
const BOTTOM_PAD = 30;
const TOP_PAD = 96;
export const CHUNK_H = BANNER_H + BOTTOM_PAD + (LEVELS_PER_EPISODE - 1) * NODE_SPACING + TOP_PAD;
const NODE = 62;

/** Node centre measured from the bottom of its chunk. */
export const nodeYFromBottom = (level: number) => BANNER_H + BOTTOM_PAD + ((level - 1) % LEVELS_PER_EPISODE) * NODE_SPACING;
export const nodeX = (level: number, width: number) => width / 2 + Math.sin(level * 0.85) * width * 0.28;

function buildRoad(episode: number, first: number, last: number, width: number): string {
  // include neighbours outside the chunk so the road flows across chunk edges
  const pts: { x: number; y: number }[] = [];
  for (let l = first - 1; l <= last + 1; l++) {
    if (l < 1 || l > TOTAL_LEVELS) continue;
    const yb = (episodeOf(l) - episode) * CHUNK_H + nodeYFromBottom(l);
    pts.push({ x: nodeX(l, width), y: CHUNK_H - yb });
  }
  if (pts.length < 2) return '';
  let d = `M${pts[0].x.toFixed(1)} ${pts[0].y.toFixed(1)}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const my = (a.y + b.y) / 2;
    d += ` C${a.x.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${my.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  return d;
}

function PulseMarker({ color }: { color: string }) {
  const t = useSharedValue(0);
  useFocusedLoop(t, () => {
    t.value = withRepeat(withSequence(withTiming(1, { duration: 550, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 550, easing: Easing.in(Easing.quad) })), -1);
  });
  const bob = useAnimatedStyle(() => ({ transform: [{ translateY: -10 * t.value }, { scale: 1 + 0.06 * t.value }] }));
  return (
    <Animated.View style={[{ position: 'absolute', top: -66, alignItems: 'center' }, bob]} pointerEvents="none">
      <View style={{ borderColor: color }} className="h-12 w-12 items-center justify-center rounded-full border-[3px] bg-white">
        <Text style={{ fontSize: 26 }}>🧁</Text>
      </View>
      <View style={{ width: 0, height: 0, borderLeftWidth: 8, borderRightWidth: 8, borderTopWidth: 10, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: 'white' }} />
    </Animated.View>
  );
}

function Ring({ color }: { color: string }) {
  const t = useSharedValue(0);
  useFocusedLoop(t, () => {
    t.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.out(Easing.quad) }), -1);
  });
  const st = useAnimatedStyle(() => ({ opacity: 0.8 * (1 - t.value), transform: [{ scale: 1 + 0.7 * t.value }] }));
  return (
    <Animated.View
      pointerEvents="none"
      style={[{ position: 'absolute', width: NODE, height: NODE, borderRadius: NODE / 2, borderWidth: 4, borderColor: color }, st]}
    />
  );
}

interface LevelNodeProps {
  level: number;
  stars: number;
  state: 'locked' | 'open' | 'current';
  accent: string;
  onPress: (level: number) => void;
}

const LevelNode = memo(function LevelNode({ level, stars, state, accent, onPress }: LevelNodeProps) {
  const locked = state === 'locked';
  const colors: [string, string] = locked ? ['#E4E4E7', '#A1A1AA'] : stars > 0 ? ['#FFE38A', '#F59E0B'] : ['#FF9BCB', accent];
  return (
    <View style={{ width: NODE + 30, alignItems: 'center' }}>
      {state === 'current' && <Ring color="#FFFFFF" />}
      <Pressable onPress={() => onPress(level)} disabled={locked} hitSlop={8} accessibilityLabel={`Level ${level}`}>
        <View style={{ width: NODE, height: NODE, borderRadius: NODE / 2, backgroundColor: 'rgba(40,10,60,0.35)', paddingBottom: 4 }}>
          <LinearGradient
            colors={colors}
            style={{ flex: 1, borderRadius: NODE / 2, borderWidth: 3, borderColor: 'white', alignItems: 'center', justifyContent: 'center' }}
          >
            <View pointerEvents="none" style={{ position: 'absolute', top: 4, width: NODE * 0.55, height: 12, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.45)' }} />
            {locked ? (
              <Text style={{ fontSize: 20 }}>🔒</Text>
            ) : (
              <Text
                adjustsFontSizeToFit
                numberOfLines={1}
                style={{ color: stars > 0 ? '#7C2D12' : 'white', fontSize: level >= 1000 ? 16 : 20, fontFamily: 'Fredoka_700Bold', textShadowColor: 'rgba(0,0,0,0.2)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}
              >
                {level}
              </Text>
            )}
          </LinearGradient>
        </View>
      </Pressable>
      {!locked && stars > 0 && (
        <View style={{ position: 'absolute', bottom: -18 }}>
          <StarRow stars={stars} size={17} />
        </View>
      )}
      {state === 'current' && <PulseMarker color={accent} />}
    </View>
  );
});

export interface MapChunkProps {
  episode: number;
  width: number;
  unlockedLevel: number;
  stars: Record<number, number>;
  onPressLevel: (level: number) => void;
}

/** One episode: themed background, banner at the bottom (entry), 15 level nodes winding upward. */
export const MapChunk = memo(function MapChunk({ episode, width, unlockedLevel, stars, onPressLevel }: MapChunkProps) {
  const vis = getEpisodeVisual(episode);
  const [first, last] = episodeRange(episode);
  const road = buildRoad(episode, first, last, width);
  const levels: number[] = [];
  for (let l = first; l <= last; l++) levels.push(l);
  const leftSide = episode % 2 === 0;

  return (
    <View style={{ width, height: CHUNK_H, overflow: 'hidden' }}>
      <LinearGradient colors={vis.bg} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />

      {/* decorations, placed away from the road's centre line */}
      <View style={{ position: 'absolute', top: 80, [leftSide ? 'left' : 'right']: -20, opacity: 0.9 }}>
        <Cloud width={130} />
      </View>
      <View style={{ position: 'absolute', top: CHUNK_H * 0.45, [leftSide ? 'right' : 'left']: -24 }}>
        <Cloud width={110} opacity={0.7} />
      </View>
      <View style={{ position: 'absolute', top: CHUNK_H * 0.25, [leftSide ? 'right' : 'left']: 6 }}>
        <CandyTree size={46} color={vis.accent2} />
      </View>
      <View style={{ position: 'absolute', top: CHUNK_H * 0.68, [leftSide ? 'left' : 'right']: 4 }}>
        <CandyTree size={56} color={vis.accent} stripe="#FFFFFF" />
      </View>
      <View style={{ position: 'absolute', top: CHUNK_H * 0.82, [leftSide ? 'right' : 'left']: 10 }}>
        <CandyTree size={40} color="#FFFFFF" stripe={vis.accent} />
      </View>

      {/* candy road */}
      <Svg width={width} height={CHUNK_H} style={{ position: 'absolute', top: 0, left: 0 }}>
        <Path d={road} stroke="rgba(60,20,80,0.25)" strokeWidth={34} fill="none" strokeLinecap="round" />
        <Path d={road} stroke="#FFF4E6" strokeWidth={26} fill="none" strokeLinecap="round" />
        <Path d={road} stroke={vis.accent} strokeWidth={8} strokeDasharray="14 14" fill="none" strokeLinecap="round" opacity={0.55} />
      </Svg>

      {/* level nodes */}
      {levels.map((l) => {
        const state = l > unlockedLevel ? 'locked' : l === unlockedLevel ? 'current' : 'open';
        const top = CHUNK_H - nodeYFromBottom(l) - NODE / 2;
        return (
          <View key={l} style={{ position: 'absolute', top, left: nodeX(l, width) - (NODE + 30) / 2, zIndex: state === 'current' ? 10 : 1 }}>
            <LevelNode level={l} stars={stars[l] ?? 0} state={state} accent={vis.accent} onPress={onPressLevel} />
          </View>
        );
      })}

      {/* episode banner (entry point at the bottom of the chunk) */}
      <View style={{ position: 'absolute', bottom: 18, left: 0, right: 0, alignItems: 'center' }}>
        <View style={{ backgroundColor: 'rgba(40,10,60,0.35)', borderRadius: 22, paddingBottom: 5, minWidth: '70%' }}>
          <LinearGradient
            colors={[vis.accent, '#3B1D6E']}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1.6 }}
            style={{ borderRadius: 22, borderWidth: 3, borderColor: 'white', paddingVertical: 8, paddingHorizontal: 18, alignItems: 'center' }}
          >
            <Text className="text-xs font-candy-black uppercase tracking-widest text-white/80">
              Episode {episode} · Levels {first}–{last}
            </Text>
            <Text numberOfLines={1} adjustsFontSizeToFit className="text-xl font-candy-black text-white" style={{ textShadowColor: 'rgba(0,0,0,0.3)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
              {vis.emoji ? `${vis.emoji} ` : ''}
              {vis.name}
            </Text>
          </LinearGradient>
        </View>
      </View>
    </View>
  );
});
