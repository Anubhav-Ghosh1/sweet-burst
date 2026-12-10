import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withDelay, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import { showRewarded, useRewardedReady } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyButton } from '@/components/ui';
import { haptic } from '@/theme';

import { grantPrize, prizeEmoji, prizeLabel, shuffle, type Prize } from './common';
import { EntryGate } from './components/EntryGate';
import { PrizeModal } from './components/PrizeModal';

const PRIZE_POOL: Prize[] = [
  { kind: 'coins', amount: 50 },
  { kind: 'coins', amount: 120 },
  { kind: 'coins', amount: 300 },
  { kind: 'lives', amount: 2 },
  { kind: 'booster', id: 'hammer', amount: 1 },
  { kind: 'booster', id: 'startLine', amount: 1 },
  { kind: 'booster', id: 'shuffle', amount: 1 },
  { kind: 'booster', id: 'startRainbow', amount: 1 },
];
const BIG_PRIZES: Prize[] = [
  { kind: 'coins', amount: 600 },
  { kind: 'booster', id: 'plusFive', amount: 2 },
];

function dealChests(): Prize[] {
  const picks = shuffle(PRIZE_POOL).slice(0, 2);
  return shuffle([...picks, shuffle(BIG_PRIZES)[0]]);
}

type Phase = 'shuffling' | 'pick' | 'picked' | 'done';
const SHUFFLE_STEPS = 5;
const STEP_MS = 260;

function Chest({
  index,
  spacing,
  prize,
  open,
  dim,
  shuffleKey,
  enabled,
  onPress,
}: {
  index: number;
  spacing: number;
  prize: Prize;
  open: boolean;
  dim: boolean;
  shuffleKey: number;
  enabled: boolean;
  onPress: () => void;
}) {
  const tx = useSharedValue(0);
  const ty = useSharedValue(0);
  const scale = useSharedValue(1);

  useEffect(() => {
    // visual shuffle: hop between random slots, end back at own slot
    const steps: number[] = [];
    for (let s = 0; s < SHUFFLE_STEPS; s++) steps.push((Math.floor(Math.random() * 3) - index) * spacing);
    steps.push(0);
    tx.value = withDelay(400, withSequence(...steps.map((v) => withTiming(v, { duration: STEP_MS }))));
    ty.value = withDelay(400, withSequence(...Array.from({ length: SHUFFLE_STEPS + 1 }, () => withSequence(withTiming(-18, { duration: STEP_MS / 2 }), withTiming(0, { duration: STEP_MS / 2 })))));
  }, [shuffleKey, index, spacing, tx, ty]);

  useEffect(() => {
    if (open) scale.value = withSequence(withSpring(1.25, { stiffness: 400 }), withSpring(1.05));
  }, [open, scale]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateX: tx.value }, { translateY: ty.value }, { scale: scale.value }] }));
  const size = spacing - 14;

  return (
    <Animated.View style={[{ width: spacing, alignItems: 'center', zIndex: open ? 2 : 1 }, style]}>
      <Pressable
        disabled={!enabled}
        onPress={onPress}
        accessibilityLabel={`Chest ${index + 1}`}
        style={{ width: size, height: size * 1.1, opacity: dim ? 0.55 : 1 }}
      >
        <LinearGradient
          colors={open ? ['#FFF7CC', '#FFC83D'] : ['#F59E0B', '#B45309']}
          style={{ flex: 1, borderRadius: 18, borderWidth: 4, borderColor: open ? '#FFFFFF' : '#78350F', alignItems: 'center', justifyContent: 'center' }}
        >
          {open ? (
            <Animated.View entering={ZoomIn.springify()} style={{ alignItems: 'center' }}>
              <Text style={{ fontSize: size * 0.38 }}>{prizeEmoji(prize)}</Text>
              <Text numberOfLines={2} style={{ fontSize: 11, fontFamily: 'Fredoka_700Bold', color: '#6B2E00', textAlign: 'center', paddingHorizontal: 4 }}>
                {prizeLabel(prize)}
              </Text>
            </Animated.View>
          ) : (
            <>
              <View style={{ position: 'absolute', top: size * 0.42, left: 0, right: 0, height: 8, backgroundColor: '#78350F' }} />
              <View style={{ width: 22, height: 26, borderRadius: 6, backgroundColor: '#FFC83D', borderWidth: 3, borderColor: '#78350F' }} />
              <Text style={{ position: 'absolute', bottom: 6, fontSize: 16 }}>✨</Text>
            </>
          )}
        </LinearGradient>
      </Pressable>
    </Animated.View>
  );
}

function ChestRound({ onFinish }: { onFinish: (won: Prize[]) => void }) {
  const { width } = useWindowDimensions();
  const spacing = Math.min((width - 32) / 3, 130);
  const [prizes] = useState(dealChests);
  const [opened, setOpened] = useState<number[]>([]);
  const [phase, setPhase] = useState<Phase>('shuffling');
  const [extraUsed, setExtraUsed] = useState(false);
  const [busy, setBusy] = useState(false);
  const ready = useRewardedReady();

  useEffect(() => {
    playSfx('swap');
    const t = setTimeout(() => setPhase('pick'), 400 + STEP_MS * (SHUFFLE_STEPS + 1) + 100);
    return () => clearTimeout(t);
  }, []);

  const pick = (i: number) => {
    if (phase !== 'pick' || opened.includes(i)) return;
    haptic('heavy');
    grantPrize(prizes[i]);
    setOpened((o) => [...o, i]);
    setPhase('picked');
  };

  const extra = async () => {
    if (busy || extraUsed) return;
    setBusy(true);
    const ok = await showRewarded('rewarded_minigame');
    setBusy(false);
    if (ok) {
      setExtraUsed(true);
      setPhase('pick');
    }
  };

  const done = () => {
    setPhase('done');
    setTimeout(() => onFinish(opened.map((i) => prizes[i])), 900);
  };

  const revealAll = phase === 'done';

  return (
    <View className="flex-1 items-center justify-center">
      <Text className="mb-8 text-center text-2xl font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.5)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
        {phase === 'shuffling' ? 'Shuffling…' : phase === 'pick' ? (opened.length ? 'Pick another chest!' : 'Pick a chest!') : phase === 'done' ? 'Here’s what you missed' : 'Nice!'}
      </Text>
      <View style={{ flexDirection: 'row' }}>
        {prizes.map((p, i) => (
          <Chest
            key={i}
            index={i}
            spacing={spacing}
            prize={p}
            shuffleKey={0}
            open={opened.includes(i) || revealAll}
            dim={revealAll && !opened.includes(i)}
            enabled={phase === 'pick' && !opened.includes(i)}
            onPress={() => pick(i)}
          />
        ))}
      </View>
      <View className="mt-10 w-full max-w-sm gap-3 px-6">
        {phase === 'picked' &&
          (busy ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              {!extraUsed && <CandyButton variant="ad" title={ready ? 'Watch ad to open another' : 'Loading video…'} disabled={!ready} onPress={extra} />}
              <CandyButton variant={extraUsed ? 'gold' : 'secondary'} small={!extraUsed} title="Collect & finish" onPress={done} />
            </>
          ))}
      </View>
    </View>
  );
}

export function TreasureChests() {
  const [round, setRound] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [won, setWon] = useState<Prize[] | null>(null);

  return (
    <View className="flex-1">
      {playing ? (
        <ChestRound key={round} onFinish={(p) => setWon(p)} />
      ) : (
        <EntryGate
          game="chests"
          emoji="🧰"
          title="Treasure Chests"
          rules={['Watch the chests shuffle', 'Pick one to keep its prize', 'Want more? Open a second chest with a video']}
          startLabel="Play"
          onStart={() => {
            setRound((r) => r + 1);
            setPlaying(true);
          }}
        />
      )}
      <PrizeModal
        visible={won != null}
        title="Treasure!"
        prizes={won ?? []}
        onCollect={() => {
          setWon(null);
          setPlaying(false);
        }}
      />
    </View>
  );
}
