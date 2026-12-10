import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withRepeat, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner, showRewarded } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyButton, GameModal, Panel, ScreenBackground, TopBar } from '@/components/ui';
import { DAILY_REWARDS, DailyReward, getDailyStatus, useGameStore } from '@/store/useGameStore';
import { haptic } from '@/theme';
import { BOOSTER_INFO } from '@/types/contracts';

function rewardLabel(r: DailyReward): string {
  const parts = [`${r.coins} 🪙`];
  if (r.booster) parts.push(`${r.booster.count}× ${BOOSTER_INFO[r.booster.id].emoji}`);
  if (r.lives) parts.push(`${r.lives} ❤️`);
  return parts.join(' + ');
}

function DayCell({ day, state }: { day: number; state: 'claimed' | 'today' | 'future' }) {
  const r = DAILY_REWARDS[day - 1];
  const big = day === 7;
  const pulse = useSharedValue(1);
  useEffect(() => {
    if (state === 'today') pulse.value = withRepeat(withSequence(withTiming(1.06, { duration: 600 }), withTiming(1, { duration: 600 })), -1);
    else pulse.value = 1;
  }, [state, pulse]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }] }));

  const bg = state === 'claimed' ? 'bg-candy-mint' : state === 'today' ? 'bg-candy-gold' : 'bg-white';
  return (
    <Animated.View style={[anim, { width: big ? '96%' : '30%', margin: '1.5%' }]}>
      <View className={`items-center rounded-2xl border-[3px] border-white px-1 py-2 ${bg}`} style={{ elevation: 3, shadowColor: '#3B1D6E', shadowOpacity: 0.2, shadowRadius: 4, shadowOffset: { width: 0, height: 3 } }}>
        <Text className="text-xs font-candy-black uppercase text-candy-deep/70">Day {day}</Text>
        <Text style={{ fontSize: big ? 44 : 30 }}>{big ? '🎁' : r.booster ? BOOSTER_INFO[r.booster.id].emoji : '🪙'}</Text>
        <Text className="text-center text-[11px] font-candy-black text-candy-deep" numberOfLines={2}>
          {rewardLabel(r)}
        </Text>
        {state === 'claimed' && (
          <View className="absolute inset-0 items-center justify-center rounded-2xl bg-white/40">
            <Text style={{ fontSize: 30 }}>✅</Text>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

export default function DailyScreen() {
  const insets = useSafeAreaInsets();
  const lastDailyClaim = useGameStore((s) => s.lastDailyClaim);
  const dailyStreak = useGameStore((s) => s.dailyStreak);
  const { canClaim, nextDay, currentStreak } = getDailyStatus({ lastDailyClaim, dailyStreak });
  const [claimed, setClaimed] = useState<{ day: number; reward: DailyReward } | null>(null);
  const [doubled, setDoubled] = useState(false);
  const [busy, setBusy] = useState(false);

  const claim = () => {
    const res = useGameStore.getState().claimDaily();
    if (!res) return;
    playSfx('win');
    haptic('success');
    setDoubled(false);
    setClaimed(res);
  };

  const double = async () => {
    if (!claimed || doubled || busy) return;
    setBusy(true);
    try {
      const ok = await showRewarded('rewarded_daily_double');
      if (ok) {
        const st = useGameStore.getState();
        st.addCoins(claimed.reward.coins);
        if (claimed.reward.booster) st.addBooster(claimed.reward.booster.id, claimed.reward.booster.count);
        playSfx('coin');
        setDoubled(true);
      }
    } catch {
    } finally {
      setBusy(false);
    }
  };

  // Which days in the 7-day cycle are already claimed in the current streak.
  const claimedUpTo = canClaim ? currentStreak % DAILY_REWARDS.length : dailyStreak;

  return (
    <ScreenBackground>
      <TopBar showBack />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }}>
        <Text className="text-center text-4xl font-candy-black text-white" style={{ textShadowColor: '#A3195C', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0 }}>
          Daily Treats
        </Text>
        <Text className="mb-4 text-center text-sm font-candy-bold text-white/90">Come back every day — rewards grow until day 7!</Text>

        <Panel>
          <View className="flex-row flex-wrap justify-center">
            {DAILY_REWARDS.map((_, i) => {
              const day = i + 1;
              const state = day <= claimedUpTo ? 'claimed' : canClaim && day === nextDay ? 'today' : 'future';
              return <DayCell key={day} day={day} state={state} />;
            })}
          </View>
        </Panel>

        <View className="mt-5">
          {canClaim ? (
            <CandyButton title={`Claim Day ${nextDay}`} variant="gold" icon="🎁" onPress={claim} />
          ) : (
            <Panel className="items-center">
              <Text className="text-base font-candy-black text-candy-deep">Already claimed today 🎉</Text>
              <Text className="text-xs font-candy-medium text-candy-deep/60">Streak: {dailyStreak} day{dailyStreak === 1 ? '' : 's'} · come back tomorrow</Text>
            </Panel>
          )}
        </View>
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom }} className="items-center">
        <AdBanner />
      </View>

      <GameModal visible={claimed != null} title={`Day ${claimed?.day ?? ''} Reward!`} onClose={() => setClaimed(null)}>
        {claimed && (
          <View className="items-center">
            <Animated.Text entering={ZoomIn.springify()} style={{ fontSize: 72 }}>
              🎁
            </Animated.Text>
            <Text className="mt-2 text-2xl font-candy-black text-candy-deep">
              {doubled ? '2× ' : ''}
              {rewardLabel(claimed.reward)}
            </Text>
            {claimed.reward.lives ? <Text className="text-xs font-candy-medium text-candy-deep/60">Lives refilled!</Text> : null}
            <View className="mt-5 w-full gap-3">
              {!doubled && <CandyButton title={busy ? 'Loading…' : 'Double with ad'} variant="ad" onPress={double} disabled={busy} />}
              <CandyButton title={doubled ? 'Awesome!' : 'Collect'} variant="primary" onPress={() => setClaimed(null)} />
            </View>
          </View>
        )}
      </GameModal>
    </ScreenBackground>
  );
}
