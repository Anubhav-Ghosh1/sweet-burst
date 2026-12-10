import React from 'react';
import { View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Circle, Defs, Ellipse, G, Path, RadialGradient, Rect, Stop } from 'react-native-svg';

import { useFocusedLoop } from '@/components/anim/useFocusedLoop';

export function Cloud({ width = 120, opacity = 0.9 }: { width?: number; opacity?: number }) {
  const h = width * 0.55;
  return (
    <Svg width={width} height={h} viewBox="0 0 120 66" opacity={opacity}>
      <G fill="#FFFFFF">
        <Ellipse cx="60" cy="44" rx="52" ry="20" />
        <Circle cx="40" cy="34" r="20" />
        <Circle cx="68" cy="26" r="24" />
        <Circle cx="92" cy="38" r="14" />
      </G>
      <Ellipse cx="60" cy="56" rx="46" ry="6" fill="#E9D5FF" opacity={0.6} />
    </Svg>
  );
}

/** Lollipop "tree" decoration. */
export function CandyTree({ size = 70, color = '#FF6FB5', stripe = '#FFF4E6' }: { size?: number; color?: string; stripe?: string }) {
  return (
    <Svg width={size} height={size * 1.6} viewBox="0 0 70 112">
      <Rect x="32" y="50" width="6" height="60" rx="3" fill="#FFF4E6" stroke="#C9A27E" strokeWidth="1" />
      <Circle cx="35" cy="35" r="30" fill={color} stroke="rgba(0,0,0,0.15)" strokeWidth="2" />
      <Path d="M35 35 m0 -6 a6 6 0 1 1 -1 0 M35 35 q14 -18 24 0 q6 20 -24 26 q-28 2 -28 -26 q4 -26 30 -26" fill="none" stroke={stripe} strokeWidth="5" strokeLinecap="round" />
      <Ellipse cx="24" cy="20" rx="9" ry="5" fill="#fff" opacity={0.5} transform="rotate(-30 24 20)" />
    </Svg>
  );
}

/** Glossy round candy. */
export function CandyBall({ size = 40, color = '#FF4D6D', id = 'cb' }: { size?: number; color?: string; id?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40">
      <Defs>
        <RadialGradient id={id} cx="35%" cy="30%" r="70%">
          <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.9} />
          <Stop offset="0.25" stopColor={color} />
          <Stop offset="1" stopColor={color} stopOpacity={0.75} />
        </RadialGradient>
      </Defs>
      <Circle cx="20" cy="20" r="18" fill={`url(#${id})`} stroke="rgba(0,0,0,0.15)" strokeWidth="1.5" />
      <Ellipse cx="14" cy="12" rx="6" ry="3.5" fill="#fff" opacity={0.7} transform="rotate(-30 14 12)" />
    </Svg>
  );
}

/** Wrapped candy. */
export function WrappedCandy({ size = 56, color = '#8B5CF6' }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size * 0.6} viewBox="0 0 100 60">
      <Path d="M28 30 L4 12 Q0 30 4 48 Z" fill="#FFC83D" stroke="#B45309" strokeWidth="2" />
      <Path d="M72 30 L96 12 Q100 30 96 48 Z" fill="#FFC83D" stroke="#B45309" strokeWidth="2" />
      <Circle cx="50" cy="30" r="24" fill={color} stroke="rgba(0,0,0,0.2)" strokeWidth="2" />
      <Path d="M36 22 q14 -10 28 0" stroke="#fff" strokeWidth="5" fill="none" strokeLinecap="round" opacity={0.6} />
    </Svg>
  );
}

/** Wraps children in a gentle infinite bob. */
export function Floaty({ children, delay = 0, distance = 8, duration = 1800 }: { children: React.ReactNode; delay?: number; distance?: number; duration?: number }) {
  const t = useSharedValue(0);
  useFocusedLoop(t, () => {
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true));
  });
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: -distance * t.value }, { rotate: `${(t.value - 0.5) * 8}deg` }] }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

/** Slow horizontal drift for clouds. */
export function Drift({ children, range = 30, duration = 6000, style }: { children: React.ReactNode; range?: number; duration?: number; style?: object }) {
  const t = useSharedValue(0);
  useFocusedLoop(t, () => {
    t.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.quad) }), -1, true);
  });
  const anim = useAnimatedStyle(() => ({ transform: [{ translateX: (t.value - 0.5) * range }] }));
  return <Animated.View style={[style, anim]}>{children}</Animated.View>;
}

export function Sparkle({ size = 16, color = '#FFF7C2' }: { size?: number; color?: string }) {
  return (
    <View>
      <Svg width={size} height={size} viewBox="0 0 20 20">
        <Path d="M10 0 L12.5 7.5 L20 10 L12.5 12.5 L10 20 L7.5 12.5 L0 10 L7.5 7.5 Z" fill={color} />
      </Svg>
    </View>
  );
}
