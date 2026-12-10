import { router } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyBall, Cloud, Drift, Floaty, Sparkle, WrappedCandy } from '@/components/map/Decor';
import { CandyButton, ScreenBackground, TopBar } from '@/components/ui';
import { getDailyStatus, useGameStore } from '@/store/useGameStore';

const LETTER_COLORS = ['#FFFFFF', '#FFF4E6', '#FFE38A', '#FFFFFF', '#FFF4E6'];

function BouncyWord({ word, baseDelay, size, color }: { word: string; baseDelay: number; size: number; color?: string }) {
  return (
    <View className="flex-row">
      {word.split('').map((ch, i) => (
        <BouncyLetter key={i} ch={ch} delay={baseDelay + i * 70} size={size} color={color ?? LETTER_COLORS[i % LETTER_COLORS.length]} />
      ))}
    </View>
  );
}

function BouncyLetter({ ch, delay, size, color }: { ch: string; delay: number; size: number; color: string }) {
  const y = useSharedValue(-120);
  const s = useSharedValue(0.3);
  useEffect(() => {
    y.value = withDelay(delay, withSpring(0, { damping: 9, stiffness: 160 }));
    s.value = withDelay(delay, withSpring(1, { damping: 8 }));
    const loop = setTimeout(() => {
      y.value = withRepeat(withSequence(withTiming(-8, { duration: 260, easing: Easing.out(Easing.quad) }), withTiming(0, { duration: 260, easing: Easing.in(Easing.quad) }), withTiming(0, { duration: 2600 })), -1);
    }, delay + 1400);
    return () => clearTimeout(loop);
  }, [delay, y, s]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }, { scale: s.value }] }));
  return (
    <Animated.Text
      style={[
        {
          fontSize: size,
          fontFamily: 'Fredoka_700Bold',
          color,
          textShadowColor: '#A3195C',
          textShadowOffset: { width: 0, height: 5 },
          textShadowRadius: 0,
          marginHorizontal: 0.5,
        },
        style,
      ]}
    >
      {ch}
    </Animated.Text>
  );
}

function Logo() {
  const pulse = useSharedValue(1);
  useEffect(() => {
    pulse.value = withRepeat(withSequence(withTiming(1.04, { duration: 1200 }), withTiming(1, { duration: 1200 })), -1);
  }, [pulse]);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }, { rotate: '-4deg' }] }));
  return (
    <Animated.View style={[{ alignItems: 'center' }, style]}>
      <View className="absolute -left-6 -top-4">
        <Sparkle size={26} />
      </View>
      <View className="absolute -right-4 top-14">
        <Sparkle size={18} />
      </View>
      <BouncyWord word="Sweet" baseDelay={150} size={68} />
      <View className="-mt-4">
        <BouncyWord word="Burst" baseDelay={550} size={76} color="#FFC83D" />
      </View>
      <View className="mt-1 rounded-full bg-candy-deep/60 px-4 py-1">
        <Text className="text-sm font-candy-black tracking-widest text-white">MATCH · POP · CELEBRATE</Text>
      </View>
    </Animated.View>
  );
}

function MenuTile({ emoji, label, onPress, badge }: { emoji: string; label: string; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        playSfx('tap');
        onPress();
      }}
      className="m-1.5 w-[44%] items-center rounded-3xl border-[3px] border-white bg-white/25 py-3 active:opacity-80"
    >
      <Text style={{ fontSize: 34 }}>{emoji}</Text>
      <Text className="mt-1 text-base font-candy-black text-white">{label}</Text>
      {badge && (
        <View className="absolute -right-1 -top-1 h-6 w-6 items-center justify-center rounded-full border-2 border-white bg-candy-red">
          <Text className="text-xs font-candy-black text-white">!</Text>
        </View>
      )}
    </Pressable>
  );
}

export default function Home() {
  const insets = useSafeAreaInsets();
  const unlockedLevel = useGameStore((s) => s.unlockedLevel);
  const lastDailyClaim = useGameStore((s) => s.lastDailyClaim);
  const dailyStreak = useGameStore((s) => s.dailyStreak);
  const dailyReady = getDailyStatus({ lastDailyClaim, dailyStreak }).canClaim;

  return (
    <ScreenBackground>
      {/* background decorations */}
      <Drift style={{ position: 'absolute', top: 110, left: -20 }} range={40} duration={7000}>
        <Cloud width={140} opacity={0.7} />
      </Drift>
      <Drift style={{ position: 'absolute', top: 260, right: -30 }} range={50} duration={9000}>
        <Cloud width={110} opacity={0.6} />
      </Drift>
      <View style={{ position: 'absolute', top: 200, left: 22 }}>
        <Floaty delay={200}>
          <CandyBall size={44} color="#FF4D6D" id="h1" />
        </Floaty>
      </View>
      <View style={{ position: 'absolute', top: 175, right: 30 }}>
        <Floaty delay={700} distance={12}>
          <WrappedCandy size={64} color="#38BDF8" />
        </Floaty>
      </View>
      <View style={{ position: 'absolute', top: 380, left: 34 }}>
        <Floaty delay={1100}>
          <CandyBall size={32} color="#4ADE80" id="h2" />
        </Floaty>
      </View>
      <View style={{ position: 'absolute', top: 390, right: 40 }}>
        <Floaty delay={400} distance={10}>
          <CandyBall size={38} color="#FFC83D" id="h3" />
        </Floaty>
      </View>

      <TopBar />

      <ScrollView contentContainerStyle={{ flexGrow: 1, alignItems: 'center', paddingBottom: 16 }} showsVerticalScrollIndicator={false}>
        <View className="mt-6 mb-6">
          <Logo />
        </View>

        <Animated.View entering={FadeInDown.delay(900).springify()} style={{ width: '100%', alignItems: 'center', paddingHorizontal: 32 }}>
          <CandyButton title={`Play · Level ${unlockedLevel}`} icon="▶️" onPress={() => router.push('/map')} style={{ width: '100%' }} />
        </Animated.View>

        <Animated.View entering={FadeInDown.delay(1100).springify()} style={{ marginTop: 16, width: '100%', flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', paddingHorizontal: 16 }}>
          <MenuTile emoji="🎁" label="Daily Reward" onPress={() => router.push('/daily')} badge={dailyReady} />
          <MenuTile emoji="🛍️" label="Shop" onPress={() => router.push('/shop')} />
          <MenuTile emoji="🎡" label="Mini Games" onPress={() => router.push('/minigames')} />
          <MenuTile emoji="🏆" label="Leaderboard" onPress={() => router.push('/leaderboard')} />
        </Animated.View>
      </ScrollView>

      <View style={{ paddingBottom: insets.bottom }} className="items-center">
        <AdBanner />
      </View>
    </ScreenBackground>
  );
}
