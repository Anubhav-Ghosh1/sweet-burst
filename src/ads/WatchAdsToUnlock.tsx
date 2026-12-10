import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming } from 'react-native-reanimated';

import { playSfx } from '@/audio/sfx';
import { CandyButton } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';
import { haptic } from '@/theme';
import type { AdPlacement } from '@/types/contracts';

import { useRewardedReady } from './hooks';
import { showRewarded } from './manager';

export interface WatchAdsToUnlockProps {
  /** progress key in store.adProgress */
  rewardKey: string;
  requiredAds: number;
  title: string;
  description: string;
  /** grant the reward here; progress is reset automatically afterwards */
  onUnlocked: () => void;
  /** big emoji shown on the card */
  emoji?: string;
  placement?: AdPlacement;
}

/** "Watch N ads → reward" card with progress pips. Each ad is user-initiated (opt-in). */
export function WatchAdsToUnlock({ rewardKey, requiredAds, title, description, onUnlocked, emoji = '🎁', placement = 'rewarded_booster' }: WatchAdsToUnlockProps) {
  const progress = useGameStore((s) => s.adProgress[rewardKey] ?? 0);
  const ready = useRewardedReady();
  const [busy, setBusy] = useState(false);
  const [justUnlocked, setJustUnlocked] = useState(false);
  const pop = useSharedValue(1);

  useEffect(() => {
    if (!justUnlocked) return;
    const t = setTimeout(() => setJustUnlocked(false), 2200);
    return () => clearTimeout(t);
  }, [justUnlocked]);

  const popStyle = useAnimatedStyle(() => ({ transform: [{ scale: pop.value }] }));

  const watch = async () => {
    if (busy) return;
    setBusy(true);
    try {
      const ok = await showRewarded(placement);
      if (!ok) return;
      const store = useGameStore.getState();
      const n = store.incrementAdProgress(rewardKey);
      pop.value = withSequence(withSpring(1.12, { stiffness: 500 }), withSpring(1));
      if (n >= requiredAds) {
        onUnlocked();
        store.resetAdProgress(rewardKey);
        haptic('success');
        playSfx('win');
        setJustUnlocked(true);
      } else {
        haptic('medium');
        playSfx('coin');
      }
    } finally {
      setBusy(false);
    }
  };

  const shown = Math.min(progress, requiredAds);

  return (
    <Animated.View style={[{ marginBottom: 14 }, popStyle]}>
      <LinearGradient
        colors={['#FFFFFF', '#FFF4E6']}
        style={{ borderRadius: 24, borderWidth: 3, borderColor: '#FFFFFF', padding: 14, shadowColor: '#3B1D6E', shadowOpacity: 0.25, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 5 }}
      >
        <View className="flex-row items-center">
          <LinearGradient colors={['#FFB3DA', '#C084FC']} style={{ width: 62, height: 62, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginRight: 12 }}>
            <Text style={{ fontSize: 34 }}>{justUnlocked ? '🎉' : emoji}</Text>
          </LinearGradient>
          <View className="flex-1">
            <Text className="text-lg font-candy-black text-candy-deep" numberOfLines={1}>
              {title}
            </Text>
            <Text className="text-xs font-candy-medium text-candy-deep/70" numberOfLines={2}>
              {description}
            </Text>
            <View className="mt-2 flex-row items-center">
              {Array.from({ length: requiredAds }).map((_, i) => (
                <View
                  key={i}
                  className="mr-1.5 h-3.5 flex-1 rounded-full border-2"
                  style={{ maxWidth: 34, borderColor: i < shown ? '#16A34A' : '#E9D5FF', backgroundColor: i < shown ? '#4ADE80' : '#F5F3FF' }}
                />
              ))}
              <Text className="ml-1 text-xs font-candy-black text-candy-purple">
                {shown}/{requiredAds} ads watched
              </Text>
            </View>
          </View>
        </View>
        <View className="mt-3">
          {justUnlocked ? (
            <View className="h-12 items-center justify-center rounded-2xl bg-candy-mint/30">
              <Text className="text-base font-candy-black text-green-700">Unlocked! Reward added 🎉</Text>
            </View>
          ) : busy ? (
            <View className="h-12 items-center justify-center">
              <ActivityIndicator color="#8B5CF6" />
            </View>
          ) : (
            <CandyButton small variant="ad" title={ready ? 'Watch ad 📺' : 'Loading video…'} disabled={!ready} onPress={watch} />
          )}
        </View>
      </LinearGradient>
    </Animated.View>
  );
}

export interface RewardedBonusIntroProps {
  visible: boolean;
  /** e.g. "Watch a short video to DOUBLE your coins" */
  rewardText: string;
  emoji?: string;
  /** seconds before the ad auto-starts (user can always skip) */
  countdown?: number;
  onStart: () => void;
  onSkip: () => void;
}

/**
 * POLICY-REQUIRED intro for rewarded interstitials: clearly states the reward and offers a
 * "No thanks" opt-out before the ad starts. Call showRewardedInterstitial() from onStart.
 */
export function RewardedBonusIntro({ visible, rewardText, emoji = '🎁', countdown = 5, onStart, onSkip }: RewardedBonusIntroProps) {
  const [left, setLeft] = useState(countdown);
  const bar = useSharedValue(1);

  useEffect(() => {
    if (!visible) return;
    setLeft(countdown);
    bar.value = 1;
    bar.value = withTiming(0, { duration: countdown * 1000 });
    const id = setInterval(() => setLeft((l) => l - 1), 1000);
    return () => clearInterval(id);
  }, [visible, countdown, bar]);

  useEffect(() => {
    if (visible && left <= 0) onStart();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [left, visible]);

  const barStyle = useAnimatedStyle(() => ({ width: `${bar.value * 100}%` }));
  if (!visible) return null;

  return (
    <View className="absolute inset-0 items-center justify-center bg-black/60 px-6" style={{ zIndex: 50 }}>
      <View className="w-full max-w-sm rounded-3xl border-4 border-white bg-candy-cream p-5">
        <Text className="text-center text-5xl">{emoji}</Text>
        <Text className="mt-2 text-center text-xl font-candy-black text-candy-deep">Bonus reward!</Text>
        <Text className="mt-1 text-center text-base font-candy-medium text-candy-deep/80">{rewardText}</Text>
        <Text className="mt-3 text-center text-xs font-candy-bold text-candy-purple">Video starts in {Math.max(0, left)}s</Text>
        <View className="mt-1 h-2 overflow-hidden rounded-full bg-purple-100">
          <Animated.View className="h-2 rounded-full bg-candy-purple" style={barStyle} />
        </View>
        <View className="mt-4 gap-3">
          <CandyButton variant="ad" title="Watch now" onPress={onStart} />
          <CandyButton variant="secondary" small title="No thanks" onPress={onSkip} />
        </View>
      </View>
    </View>
  );
}
