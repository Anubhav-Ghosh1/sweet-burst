import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';

import { AdBanner, WatchAdsToUnlock } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { ScreenBackground, TopBar } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';
import { haptic } from '@/theme';
import type { BoosterId } from '@/types/contracts';

import { cleanupOldFreePlayKeys, fmtDuration, freePlaysLeft, MINI_GAMES, msUntilFreeSpin, type MiniGameId, type MiniGameInfo } from './common';

const ROUTES = {
  spin: '/minigames/spin',
  scratch: '/minigames/scratch',
  chests: '/minigames/chests',
  catch: '/minigames/catch',
  tap: '/minigames/tap',
} as const satisfies Record<MiniGameId, string>;

const ALL_BOOSTERS: BoosterId[] = ['hammer', 'shuffle', 'swapAny', 'plusFive', 'startBomb', 'startLine', 'startRainbow'];

function GameCard({ game, index, now }: { game: MiniGameInfo; index: number; now: number }) {
  const adProgress = useGameStore((s) => s.adProgress);
  const lastSpinAt = useGameStore((s) => s.lastSpinAt);

  let badge: string;
  let free: boolean;
  if (game.id === 'spin') {
    const wait = msUntilFreeSpin(lastSpinAt, now);
    free = wait <= 0;
    badge = free ? 'FREE SPIN' : `📺 1 ad · free in ${fmtDuration(wait)}`;
  } else {
    free = freePlaysLeft(adProgress, game.id) > 0;
    badge = free ? 'FREE today' : '📺 Watch 1 ad';
  }

  return (
    <Animated.View entering={FadeInDown.delay(index * 70).springify().damping(14)} style={{ width: '48%', marginBottom: 14 }}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={game.title}
        onPress={() => {
          haptic('light');
          playSfx('tap');
          router.push(ROUTES[game.id]);
        }}
        style={({ pressed }) => ({ transform: [{ scale: pressed ? 0.96 : 1 }] })}
      >
        <LinearGradient colors={game.colors} style={{ borderRadius: 24, borderWidth: 3, borderColor: '#FFFFFF', padding: 12, minHeight: 168, shadowColor: '#3B1D6E', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 5 }, elevation: 6 }}>
          <View pointerEvents="none" style={{ position: 'absolute', top: 4, left: 10, right: 10, height: 30, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.3)' }} />
          <Text style={{ fontSize: 44 }}>{game.emoji}</Text>
          <Text className="mt-1 text-lg font-candy-black text-white" numberOfLines={1} style={{ textShadowColor: 'rgba(0,0,0,0.25)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
            {game.title}
          </Text>
          <Text className="text-xs font-candy-medium text-white/90" numberOfLines={2}>
            {game.blurb}
          </Text>
          <View className="mt-auto pt-2">
            <View className="self-start rounded-full px-2.5 py-1" style={{ backgroundColor: free ? '#FFC83D' : 'rgba(59,29,110,0.75)' }}>
              <Text className="text-[11px] font-candy-black" style={{ color: free ? '#6B2E00' : '#FFFFFF' }} numberOfLines={1}>
                {badge}
              </Text>
            </View>
          </View>
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

export function MiniGamesHub() {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    cleanupOldFreePlayKeys();
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const store = () => useGameStore.getState();

  return (
    <ScreenBackground>
      <TopBar showBack showSettings={false} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 24 }} showsVerticalScrollIndicator={false}>
        <Text className="mb-1 mt-1 text-center text-3xl font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.5)', textShadowOffset: { width: 0, height: 3 }, textShadowRadius: 0 }}>
          Sweet Arcade 🎪
        </Text>
        <Text className="mb-4 text-center text-sm font-candy-medium text-white/90">One free play per game every day!</Text>

        <View className="flex-row flex-wrap justify-between">
          {MINI_GAMES.map((g, i) => (
            <GameCard key={g.id} game={g} index={i} now={now} />
          ))}
        </View>

        <Text className="mb-1 mt-4 text-2xl font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.5)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
          🛠️ Power-up Workshop
        </Text>
        <Text className="mb-3 text-sm font-candy-medium text-white/90">Watch short videos to build up big rewards. Progress is saved!</Text>

        <WatchAdsToUnlock
          rewardKey="workshop_rainbow"
          requiredAds={3}
          emoji="🌈"
          title="Rainbow Start x2"
          description="Begin two levels with a rainbow orb already on the board."
          onUnlocked={() => store().addBooster('startRainbow', 2)}
        />
        <WatchAdsToUnlock
          rewardKey="workshop_hammer"
          requiredAds={2}
          emoji="🍭"
          title="Lollipop Hammer x3"
          description="Smash any candy you like — three times."
          onUnlocked={() => store().addBooster('hammer', 3)}
        />
        <WatchAdsToUnlock
          rewardKey="workshop_mega"
          requiredAds={5}
          emoji="🎁"
          title="Mega Pack"
          description="Every booster x2 plus 1,000 coins!"
          onUnlocked={() => {
            const s = store();
            ALL_BOOSTERS.forEach((b) => s.addBooster(b, 2));
            s.addCoins(1000);
          }}
        />
        <WatchAdsToUnlock
          rewardKey="workshop_lives"
          requiredAds={4}
          emoji="♾️"
          title="Unlimited Lives 2h"
          description="Play as much as you want for two whole hours."
          placement="rewarded_life"
          onUnlocked={() => store().grantUnlimitedLives(2 * 60 * 60 * 1000)}
        />
      </ScrollView>
      {/* In-flow banner below all interactive content (never overlapping). */}
      <AdBanner placement="minigames_hub" />
    </ScreenBackground>
  );
}
