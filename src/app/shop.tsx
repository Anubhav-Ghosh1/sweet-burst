import React, { useEffect, useState } from 'react';
import { ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner, showRewarded, WatchAdsToUnlock } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyButton, Panel, ScreenBackground, TopBar } from '@/components/ui';
import { REFILL_LIVES_COST, useGameStore, useLives } from '@/store/useGameStore';
import { haptic } from '@/theme';
import { BOOSTER_INFO, BoosterId, MAX_LIVES } from '@/types/contracts';

const COIN_AD_REWARD = 100;
const COIN_AD_COOLDOWN_MS = 90 * 1000;
let lastCoinAdAt = 0; // session-level cooldown
const UNLIMITED_MS = 60 * 60 * 1000;

const BOOSTER_ORDER: BoosterId[] = ['hammer', 'shuffle', 'swapAny', 'plusFive', 'startBomb', 'startLine', 'startRainbow'];

function SectionTitle({ children }: { children: string }) {
  return (
    <Text className="mb-2 mt-5 px-1 text-lg font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.45)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
      {children}
    </Text>
  );
}

function useNow(intervalMs = 1000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(id);
  }, [intervalMs]);
  return now;
}

function CoinAdRow({ onToast }: { onToast: (s: string) => void }) {
  const now = useNow();
  const [busy, setBusy] = useState(false);
  const remaining = Math.max(0, lastCoinAdAt + COIN_AD_COOLDOWN_MS - now);

  const watch = async () => {
    if (busy || remaining > 0) return;
    setBusy(true);
    try {
      const ok = await showRewarded('rewarded_double_coins');
      if (ok) {
        lastCoinAdAt = Date.now();
        useGameStore.getState().addCoins(COIN_AD_REWARD);
        playSfx('coin');
        haptic('success');
        onToast(`+${COIN_AD_REWARD} coins!`);
      } else onToast('No ad available right now');
    } catch {
      onToast('No ad available right now');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Panel className="flex-row items-center">
      <Text style={{ fontSize: 40 }}>🪙</Text>
      <View className="ml-3 flex-1">
        <Text className="text-lg font-candy-black text-candy-deep">+{COIN_AD_REWARD} Coins</Text>
        <Text className="text-xs font-candy-medium text-candy-deep/60">Free · watch a short video</Text>
      </View>
      <CandyButton
        small
        variant="ad"
        title={busy ? '…' : remaining > 0 ? `${Math.ceil(remaining / 1000)}s` : 'Watch'}
        disabled={busy || remaining > 0}
        onPress={watch}
      />
    </Panel>
  );
}

function BoosterCard({ id, onToast }: { id: BoosterId; onToast: (s: string) => void }) {
  const info = BOOSTER_INFO[id];
  const owned = useGameStore((s) => s.boosters[id] ?? 0);
  const coins = useGameStore((s) => s.coins);
  const buy = () => {
    const st = useGameStore.getState();
    if (st.spendCoins(info.price)) {
      st.addBooster(id, 1);
      playSfx('coin');
      haptic('success');
      onToast(`${info.name} +1`);
    } else {
      playSfx('invalid');
      haptic('error');
      onToast('Not enough coins');
    }
  };
  return (
    <View className="w-1/2 p-1.5">
      <Panel className="items-center p-3">
        <View className="h-16 w-16 items-center justify-center rounded-2xl bg-candy-lilac">
          <Text style={{ fontSize: 34 }}>{info.emoji}</Text>
          <View className="absolute -right-2 -top-2 min-w-[24px] items-center rounded-full border-2 border-white bg-candy-purple px-1">
            <Text className="text-xs font-candy-black text-white">{owned}</Text>
          </View>
        </View>
        <Text className="mt-2 text-center text-sm font-candy-black text-candy-deep" numberOfLines={1}>
          {info.name}
        </Text>
        <Text className="mb-2 h-8 text-center text-[11px] font-candy-medium text-candy-deep/60" numberOfLines={2}>
          {info.desc}
        </Text>
        <CandyButton small variant="gold" title={`${info.price} 🪙`} onPress={buy} disabled={coins < info.price} style={{ alignSelf: 'stretch' }} />
      </Panel>
    </View>
  );
}

export default function ShopScreen() {
  const insets = useSafeAreaInsets();
  const coins = useGameStore((s) => s.coins);
  const { lives, unlimited, timerText } = useLives();
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 1800);
    return () => clearTimeout(t);
  }, [toast]);

  const refill = () => {
    const st = useGameStore.getState();
    if (st.spendCoins(REFILL_LIVES_COST)) {
      st.addLives(MAX_LIVES);
      playSfx('coin');
      setToast('Lives refilled!');
    } else {
      playSfx('invalid');
      setToast('Not enough coins');
    }
  };

  return (
    <ScreenBackground>
      <TopBar showBack />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 14, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <Text className="mt-1 text-center text-4xl font-candy-black text-white" style={{ textShadowColor: '#A3195C', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0 }}>
          Candy Shop
        </Text>

        <Animated.View entering={FadeInDown.delay(80)}>
          <SectionTitle>Free Coins</SectionTitle>
          <CoinAdRow onToast={setToast} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(160)}>
          <SectionTitle>Lives</SectionTitle>
          <Panel className="flex-row items-center">
            <Text style={{ fontSize: 40 }}>❤️</Text>
            <View className="ml-3 flex-1">
              <Text className="text-lg font-candy-black text-candy-deep">Refill Lives</Text>
              <Text className="text-xs font-candy-medium text-candy-deep/60">
                {unlimited ? `Unlimited · ${timerText}` : `${lives}/${MAX_LIVES} · ${timerText === 'Full' ? 'Full' : `next in ${timerText}`}`}
              </Text>
            </View>
            <CandyButton
              small
              variant="gold"
              title={`${REFILL_LIVES_COST} 🪙`}
              onPress={refill}
              disabled={unlimited || lives >= MAX_LIVES || coins < REFILL_LIVES_COST}
            />
          </Panel>
          <View className="mt-3">
            <WatchAdsToUnlock
              rewardKey="unlimited_lives_1h"
              requiredAds={3}
              title="Unlimited Lives · 1 Hour"
              description="Watch 3 videos to play without losing lives for a full hour!"
              onUnlocked={() => {
                useGameStore.getState().grantUnlimitedLives(UNLIMITED_MS);
                playSfx('win');
                setToast('Unlimited lives for 1 hour!');
              }}
            />
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(240)}>
          <SectionTitle>Boosters</SectionTitle>
          <View className="-mx-1.5 flex-row flex-wrap">
            {BOOSTER_ORDER.map((id) => (
              <BoosterCard key={id} id={id} onToast={setToast} />
            ))}
          </View>
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(320)}>
          <SectionTitle>Premium</SectionTitle>
          <Panel className="flex-row items-center opacity-80">
            <Text style={{ fontSize: 40 }}>🚫</Text>
            <View className="ml-3 flex-1">
              <Text className="text-lg font-candy-black text-candy-deep">Remove Ads</Text>
              <Text className="text-xs font-candy-medium text-candy-deep/60">Banner & interstitial free play</Text>
            </View>
            <View className="rounded-full bg-candy-purple px-3 py-1.5">
              <Text className="text-xs font-candy-black text-white">Coming soon</Text>
            </View>
          </Panel>
        </Animated.View>
      </ScrollView>

      {toast && (
        <Animated.View entering={FadeInDown} pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, alignItems: 'center', bottom: insets.bottom + 80 }}>
          <View className="rounded-full border-2 border-white bg-candy-deep px-5 py-2.5">
            <Text className="text-base font-candy-black text-white">{toast}</Text>
          </View>
        </Animated.View>
      )}

      <View style={{ paddingBottom: insets.bottom }} className="items-center">
        <AdBanner />
      </View>
    </ScreenBackground>
  );
}
