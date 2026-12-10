import React, { useEffect } from 'react';
import { Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { CandyButton, GameModal } from '@/components/ui';

import { prizeEmoji, prizeLabel, type Prize } from '../common';

export interface PrizeModalProps {
  visible: boolean;
  title?: string;
  prizes: Prize[];
  /** optional message instead of / in addition to prizes */
  message?: string;
  onCollect: () => void;
  /** optional secondary action (e.g. "Play again") */
  secondary?: { title: string; variant?: 'ad' | 'secondary' | 'gold'; onPress: () => void; disabled?: boolean };
}

/** Celebration popup. The caller grants prizes in onCollect (or before showing). */
export function PrizeModal({ visible, title = 'You won!', prizes, message, onCollect, secondary }: PrizeModalProps) {
  const bounce = useSharedValue(0);
  const spin = useSharedValue(0);
  useEffect(() => {
    if (!visible) return;
    bounce.value = 0;
    bounce.value = withSequence(withSpring(1.25, { stiffness: 300 }), withSpring(1));
    spin.value = 0;
    spin.value = withRepeat(withTiming(360, { duration: 6000 }), -1);
  }, [visible, bounce, spin]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: bounce.value }] }));
  const rayStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${spin.value}deg` }] }));

  return (
    <GameModal visible={visible} title={title}>
      <View className="items-center">
        <View style={{ width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }}>
          <Animated.View style={[{ position: 'absolute', width: 150, height: 150, alignItems: 'center', justifyContent: 'center' }, rayStyle]}>
            {Array.from({ length: 8 }).map((_, i) => (
              <View
                key={i}
                style={{ position: 'absolute', width: 14, height: 150, borderRadius: 7, backgroundColor: 'rgba(255,200,61,0.35)', transform: [{ rotate: `${i * 22.5}deg` }] }}
              />
            ))}
          </Animated.View>
          <Animated.View style={iconStyle}>
            <Text style={{ fontSize: 64 }}>{prizes.length ? prizes.map(prizeEmoji).slice(0, 3).join('') : '🍬'}</Text>
          </Animated.View>
        </View>
        {prizes.map((p, i) => (
          <Text key={i} className="text-center text-xl font-candy-black text-candy-deep">
            {prizeLabel(p)}
          </Text>
        ))}
        {message ? <Text className="mt-1 text-center text-base font-candy-medium text-candy-deep/80">{message}</Text> : null}
        <View className="mt-5 w-full gap-3">
          <CandyButton variant="gold" title="Collect" icon="✨" onPress={onCollect} />
          {secondary && <CandyButton small variant={secondary.variant ?? 'secondary'} title={secondary.title} disabled={secondary.disabled} onPress={secondary.onPress} />}
        </View>
      </View>
    </GameModal>
  );
}
