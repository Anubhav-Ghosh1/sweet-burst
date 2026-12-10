import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import Animated, {
  Easing,
  FadeInDown,
  type SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner } from '@/ads';
import { useFocusedLoop } from '@/components/anim/useFocusedLoop';
import { playSfx } from '@/audio/sfx';
import { CandyBall, Cloud, Drift, Floaty, Sparkle, WrappedCandy } from '@/components/map/Decor';
import { CandyButton, ScreenBackground, TopBar } from '@/components/ui';
import { getDailyStatus, useGameStore } from '@/store/useGameStore';

const LETTER_COLORS = ['#FFFFFF', '#FFF4E6', '#FFE38A', '#FFFFFF', '#FFF4E6'];

// Intro timing (ms). Both words are driven by ONE clock, so letters can never drift
// apart even if the UI thread hitches while the screen mounts.
const LETTER_STAGGER = 55;
const LETTER_DROP = 650;
const WORD2_OFFSET = 320;
const INTRO_TOTAL = WORD2_OFFSET + 4 * LETTER_STAGGER + LETTER_DROP;
const WAVE_PERIOD = 3400;
const WAVE_HOP = 520;

function easeOutBack(t: number) {
  'worklet';
  const c1 = 1.9;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function BouncyWord({
  word,
  startOffset,
  indexOffset,
  size,
  color,
  intro,
  wave,
}: {
  word: string;
  startOffset: number;
  indexOffset: number;
  size: number;
  color?: string;
  intro: SharedValue<number>;
  wave: SharedValue<number>;
}) {
  return (
    <View className="flex-row">
      {word.split('').map((ch, i) => (
        <BouncyLetter
          key={i}
          ch={ch}
          offset={startOffset + i * LETTER_STAGGER}
          waveIndex={indexOffset + i}
          size={size}
          color={color ?? LETTER_COLORS[i % LETTER_COLORS.length]}
          intro={intro}
          wave={wave}
        />
      ))}
    </View>
  );
}

function BouncyLetter({
  ch,
  offset,
  waveIndex,
  size,
  color,
  intro,
  wave,
}: {
  ch: string;
  offset: number;
  waveIndex: number;
  size: number;
  color: string;
  intro: SharedValue<number>;
  wave: SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const local = Math.min(1, Math.max(0, (intro.value * INTRO_TOTAL - offset) / LETTER_DROP));
    const e = easeOutBack(local);
    const tt = wave.value * WAVE_PERIOD - waveIndex * 90;
    const hop = tt > 0 && tt < WAVE_HOP ? -8 * Math.sin((Math.PI * tt) / WAVE_HOP) : 0;
    return {
      opacity: local > 0 ? 1 : 0,
      transform: [{ translateY: -120 * (1 - e) + hop }, { scale: 0.3 + 0.7 * e }],
    };
  });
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
  const intro = useSharedValue(0);
  const wave = useSharedValue(0);
  const [introDone, setIntroDone] = useState(false);

  // Start the intro only after the screen has painted and settled, so the first
  // letters don't run while the rest of the screen is still mounting.
  useEffect(() => {
    let raf2 = 0;
    let t: ReturnType<typeof setTimeout> | undefined;
    let done: ReturnType<typeof setTimeout> | undefined;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => {
        t = setTimeout(() => {
          intro.value = withTiming(1, { duration: INTRO_TOTAL, easing: Easing.linear });
          done = setTimeout(() => setIntroDone(true), INTRO_TOTAL + 600);
        }, 120);
      });
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
      if (t) clearTimeout(t);
      if (done) clearTimeout(done);
    };
  }, [intro]);

  useFocusedLoop(pulse, () => {
    pulse.value = withRepeat(withSequence(withTiming(1.04, { duration: 1200 }), withTiming(1, { duration: 1200 })), -1);
  }, true, 1);
  useFocusedLoop(wave, () => {
    wave.value = withRepeat(withTiming(1, { duration: WAVE_PERIOD, easing: Easing.linear }), -1);
  }, introDone);

  const style = useAnimatedStyle(() => ({ transform: [{ scale: pulse.value }, { rotate: '-4deg' }] }));
  return (
    <Animated.View style={[{ alignItems: 'center' }, style]}>
      <View className="absolute -left-6 -top-4">
        <Sparkle size={26} />
      </View>
      <View className="absolute -right-4 top-14">
        <Sparkle size={18} />
      </View>
      <BouncyWord word="Sweet" startOffset={0} indexOffset={0} size={68} intro={intro} wave={wave} />
      <View className="-mt-4">
        <BouncyWord word="Burst" startOffset={WORD2_OFFSET} indexOffset={5} size={76} color="#FFC83D" intro={intro} wave={wave} />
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
