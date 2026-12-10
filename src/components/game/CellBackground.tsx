import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, ZoomOut } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';

import type { Blocker } from '@/types/contracts';

interface CellProps {
  r: number;
  c: number;
  size: number;
  blocker: Blocker;
}

/** Base layer: board tile + jelly (drawn below candies). */
export const CellBase = memo(function CellBase({ r, c, size, blocker }: CellProps) {
  const dark = (r + c) % 2 === 0;
  const jelly = blocker === 'jelly' || blocker === 'jelly2';
  return (
    <View
      style={[
        styles.cell,
        {
          left: c * size,
          top: r * size,
          width: size,
          height: size,
          backgroundColor: dark ? 'rgba(40,20,80,0.55)' : 'rgba(70,40,120,0.45)',
        },
      ]}
    >
      {jelly ? (
        <Animated.View
          key={blocker}
          entering={FadeIn.duration(150)}
          exiting={ZoomOut.duration(220)}
          style={[
            styles.jelly,
            {
              backgroundColor: blocker === 'jelly2' ? 'rgba(214,40,140,0.78)' : 'rgba(255,120,190,0.58)',
              borderColor: blocker === 'jelly2' ? 'rgba(255,170,220,0.95)' : 'rgba(255,200,230,0.8)',
            },
          ]}
        >
          <View style={styles.jellyShine} />
        </Animated.View>
      ) : null}
    </View>
  );
});

function IceArt({ size, cracked }: { size: number; cracked: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={3} y={3} width={94} height={94} rx={14} fill="#BFE8FF" opacity={cracked ? 0.75 : 0.55} stroke="#FFFFFF" strokeWidth={3} />
      <Path d="M12 30 L30 12 M12 46 L46 12" stroke="#FFFFFF" strokeWidth={4} opacity={0.7} strokeLinecap="round" />
      <Path d="M70 90 L90 70" stroke="#FFFFFF" strokeWidth={3} opacity={0.5} strokeLinecap="round" />
      {!cracked ? null : (
        <G stroke="#E6F7FF" strokeWidth={2.5} opacity={0.9} fill="none" strokeLinecap="round">
          <Path d="M50 50 L28 70 L20 88" />
          <Path d="M50 50 L76 38 L90 42" />
          <Path d="M50 50 L58 80" />
          <Path d="M50 50 L40 22" />
        </G>
      )}
    </Svg>
  );
}

function ChocolateArt({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={3} y={3} width={94} height={94} rx={12} fill="#5A2E17" stroke="#2E1309" strokeWidth={3} />
      {[0, 1].map((i) =>
        [0, 1].map((j) => (
          <G key={`${i}${j}`}>
            <Rect x={10 + i * 42} y={10 + j * 42} width={38} height={38} rx={6} fill="#7A4123" />
            <Path d={`M${13 + i * 42} ${44 + j * 42} L${13 + i * 42} ${14 + j * 42} L${44 + i * 42} ${14 + j * 42}`} stroke="#A0613A" strokeWidth={3} fill="none" />
          </G>
        )),
      )}
    </Svg>
  );
}

function StoneArt({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Path d="M14 40 L30 12 L68 8 L90 32 L88 74 L62 92 L24 88 L8 66 Z" fill="#8C8C9E" stroke="#4A4A5C" strokeWidth={3} strokeLinejoin="round" />
      <Path d="M30 12 L40 40 L14 40 M40 40 L68 8 M40 40 L62 60 L90 32 M62 60 L62 92 M62 60 L24 88" stroke="#6A6A7E" strokeWidth={2} fill="none" />
      <Circle cx={34} cy={26} r={5} fill="#FFFFFF" opacity={0.35} />
    </Svg>
  );
}

/** Overlay layer: blockers that sit on top of (or instead of) candies. */
export const CellOverlay = memo(function CellOverlay({ r, c, size, blocker }: CellProps) {
  let art: ReactNode = null;
  if (blocker === 'ice' || blocker === 'ice2') art = <IceArt size={size} cracked={blocker === 'ice2'} />;
  else if (blocker === 'chocolate') art = <ChocolateArt size={size} />;
  else if (blocker === 'stone') art = <StoneArt size={size} />;
  if (!art) return null;
  return (
    <Animated.View
      key={blocker}
      pointerEvents="none"
      entering={FadeIn.duration(180)}
      exiting={ZoomOut.duration(220)}
      style={[styles.cell, { left: c * size, top: r * size, width: size, height: size }]}
    >
      {art}
    </Animated.View>
  );
});

export function isOverlayBlocker(b: Blocker): boolean {
  return b === 'ice' || b === 'ice2' || b === 'chocolate' || b === 'stone';
}

const styles = StyleSheet.create({
  cell: { position: 'absolute', overflow: 'visible' },
  jelly: {
    position: 'absolute',
    left: 2,
    top: 2,
    right: 2,
    bottom: 2,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  jellyShine: {
    position: 'absolute',
    left: 4,
    top: 3,
    width: '45%',
    height: '22%',
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.35)',
  },
});
