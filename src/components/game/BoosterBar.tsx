import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { cancelAnimation, useAnimatedStyle, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import { BOOSTER_INFO, type BoosterId } from '@/types/contracts';

export const IN_GAME_BOOSTERS: BoosterId[] = ['hammer', 'shuffle', 'swapAny', 'plusFive'];

const BoosterButton = memo(function BoosterButton({
  id,
  count,
  active,
  disabled,
  onPress,
}: {
  id: BoosterId;
  count: number;
  active: boolean;
  disabled: boolean;
  onPress: (id: BoosterId) => void;
}) {
  const info = BOOSTER_INFO[id];
  const wob = useSharedValue(0);
  useEffect(() => {
    if (active) wob.value = withRepeat(withTiming(1, { duration: 380 }), -1, true);
    else {
      cancelAnimation(wob);
      wob.value = withTiming(0, { duration: 120 });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active]);
  const st = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + wob.value * 0.1 }, { rotate: `${(wob.value - 0.5) * (active ? 14 : 0)}deg` }],
  }));
  return (
    <Pressable onPress={() => onPress(id)} disabled={disabled} accessibilityLabel={info.name} style={{ opacity: disabled ? 0.5 : 1 }}>
      <Animated.View style={[styles.btn, active && styles.btnActive, st]}>
        <LinearGradient
          colors={active ? ['#FFE14D', '#FF9F1C'] : ['#FFFFFF', '#FFD9F0']}
          style={[StyleSheet.absoluteFill, { borderRadius: 20 }]}
        />
        <Text style={styles.emoji}>{info.emoji}</Text>
        <View style={[styles.badge, count === 0 && styles.badgePlus]}>
          <Text style={styles.badgeText}>{count > 0 ? count : '+'}</Text>
        </View>
      </Animated.View>
    </Pressable>
  );
});

export const BoosterBar = memo(function BoosterBar({
  counts,
  armed,
  disabled,
  onPress,
}: {
  counts: Partial<Record<BoosterId, number>>;
  armed: BoosterId | null;
  disabled: boolean;
  onPress: (id: BoosterId) => void;
}) {
  return (
    <View className="mx-4 flex-row items-center justify-around rounded-3xl bg-black/25 px-2 py-2">
      {IN_GAME_BOOSTERS.map((id) => (
        <BoosterButton key={id} id={id} count={counts[id] ?? 0} active={armed === id} disabled={disabled} onPress={onPress} />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  btn: {
    width: 60,
    height: 60,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
  },
  btnActive: { borderColor: '#FFF6B0' },
  emoji: { fontSize: 28 },
  badge: {
    position: 'absolute',
    right: -8,
    top: -8,
    minWidth: 24,
    height: 24,
    paddingHorizontal: 5,
    borderRadius: 12,
    backgroundColor: '#8B5CF6',
    borderWidth: 2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgePlus: { backgroundColor: '#22C55E' },
  badgeText: { color: '#FFFFFF', fontSize: 12, fontFamily: 'Fredoka_700Bold' },
});
