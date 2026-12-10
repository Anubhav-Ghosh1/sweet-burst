import { memo, useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path, Rect } from 'react-native-svg';

import type { ObjectiveProgress } from '@/types/contracts';

import { Candy } from './Candy';

function JellyIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={8} y={8} width={84} height={84} rx={20} fill="#FF78BE" stroke="#FFD0E8" strokeWidth={6} />
      <Rect x={20} y={18} width={34} height={14} rx={7} fill="#FFFFFF" opacity={0.5} />
    </Svg>
  );
}

function IceIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={8} y={8} width={84} height={84} rx={16} fill="#BFE8FF" stroke="#FFFFFF" strokeWidth={6} />
      <Path d="M22 44 L44 22 M22 62 L62 22" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" opacity={0.8} />
    </Svg>
  );
}

function ChocoIcon({ size }: { size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Rect x={8} y={8} width={84} height={84} rx={14} fill="#5A2E17" />
      <Rect x={16} y={16} width={30} height={30} rx={5} fill="#8A4A28" />
      <Rect x={54} y={16} width={30} height={30} rx={5} fill="#8A4A28" />
      <Rect x={16} y={54} width={30} height={30} rx={5} fill="#8A4A28" />
      <Rect x={54} y={54} width={30} height={30} rx={5} fill="#8A4A28" />
    </Svg>
  );
}

export const ObjectiveIcon = memo(function ObjectiveIcon({ progress, size }: { progress: ObjectiveProgress; size: number }) {
  const o = progress.objective;
  switch (o.kind) {
    case 'collect':
      return <Candy color={o.color} special="none" size={size} />;
    case 'jelly':
      return <JellyIcon size={size} />;
    case 'ice':
      return <IceIcon size={size} />;
    case 'chocolate':
      return <ChocoIcon size={size} />;
    case 'ingredients':
      return <Candy color={null} special="none" ingredient size={size} />;
    case 'score':
      return <Text style={{ fontSize: size * 0.7 }}>⭐</Text>;
  }
});

export const ObjectiveChip = memo(function ObjectiveChip({ progress }: { progress: ObjectiveProgress }) {
  const target = progress.objective.target;
  const remaining = Math.max(0, target - progress.current);
  const bump = useSharedValue(1);
  useEffect(() => {
    bump.value = withSequence(withTiming(1.25, { duration: 90 }), withSpring(1, { damping: 8 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [progress.current]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: bump.value }] }));
  const isScore = progress.objective.kind === 'score';
  return (
    <Animated.View style={st}>
      <View className="mx-1 flex-row items-center rounded-full bg-black/25 px-2 py-1">
      <ObjectiveIcon progress={progress} size={22} />
      <View className="ml-1 min-w-[18px] items-center">
        {progress.done ? (
          <Text className="text-base font-candy-black text-green-300">✓</Text>
        ) : (
          <Text className="text-sm font-candy-black text-white">{isScore ? target.toLocaleString() : remaining}</Text>
        )}
      </View>
      </View>
    </Animated.View>
  );
});
