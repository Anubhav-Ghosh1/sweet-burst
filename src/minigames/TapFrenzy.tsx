import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, Text, useWindowDimensions, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring, withTiming, ZoomIn } from 'react-native-reanimated';

import { playSfx } from '@/audio/sfx';
import { haptic } from '@/theme';

import { EntryGate } from './components/EntryGate';
import { ScoreResult } from './components/ScoreResult';

const DURATION_S = 15;
const COLS = 3;
const ROWS = 4;
const CANDIES = ['🍬', '🍭', '🍫', '🍩', '🧁', '🍪'];
const MAX_COINS = 100;
const COINS_PER_POINT = 3;
const TARGET_EVERY = 6;

let uid = 1;
interface Cell {
  id: number;
  c: number;
}

const rnd = (n: number) => Math.floor(Math.random() * n);

function makeGrid(target: number): Cell[] {
  const g = Array.from({ length: COLS * ROWS }, () => ({ id: uid++, c: rnd(CANDIES.length) }));
  ensureTargets(g, target);
  return g;
}

/** Keep 2–4 targets on the board so there's always something to tap. */
function ensureTargets(g: Cell[], target: number) {
  let count = g.filter((x) => x.c === target).length;
  while (count < 2) {
    const i = rnd(g.length);
    if (g[i].c !== target) {
      g[i] = { id: uid++, c: target };
      count++;
    }
  }
}

function TapCell({ cell, size, onPress }: { cell: Cell; size: number; onPress: () => void }) {
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      onPressIn={() => {
        scale.value = withSequence(withTiming(0.82, { duration: 50 }), withSpring(1));
        onPress();
      }}
      style={{ width: size, height: size, padding: 5 }}
    >
      <Animated.View
        key={cell.id}
        entering={ZoomIn.duration(160)}
        style={[{ flex: 1, borderRadius: 20, backgroundColor: 'rgba(255,255,255,0.9)', borderWidth: 3, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }, style]}
      >
        <Text style={{ fontSize: size * 0.5 }}>{CANDIES[cell.c]}</Text>
      </Animated.View>
    </Pressable>
  );
}

function TapGame({ onEnd }: { onEnd: (score: number) => void }) {
  const { width } = useWindowDimensions();
  const size = Math.min((width - 40) / COLS, 112);
  const [target, setTarget] = useState(() => rnd(CANDIES.length));
  const [grid, setGrid] = useState<Cell[]>(() => makeGrid(target));
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION_S);
  const [countdown, setCountdown] = useState(3);
  const scoreRef = useRef(0);
  const hitsRef = useRef(0);
  const ended = useRef(false);
  const flash = useSharedValue(0);
  const targetPop = useSharedValue(1);

  useEffect(() => {
    if (countdown <= 0) return;
    const t = setTimeout(() => setCountdown((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [countdown]);

  useEffect(() => {
    if (countdown > 0) return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      const left = Math.max(0, DURATION_S - (Date.now() - startedAt) / 1000);
      setTimeLeft(Math.ceil(left));
      if (left <= 0 && !ended.current) {
        ended.current = true;
        clearInterval(id);
        setTimeout(() => onEnd(scoreRef.current), 300);
      }
    }, 100);
    return () => clearInterval(id);
  }, [countdown, onEnd]);

  const tap = useCallback(
    (index: number) => {
      if (countdown > 0 || ended.current) return;
      const cell = grid[index];
      if (cell.c === target) {
        const nextStreak = streak + 1;
        const gain = nextStreak % 5 === 0 ? 3 : 1;
        scoreRef.current += gain;
        hitsRef.current++;
        setScore(scoreRef.current);
        setStreak(nextStreak);
        haptic(gain > 1 ? 'medium' : 'light');
        playSfx(gain > 1 ? 'combo' : 'match');

        let nextTarget = target;
        if (hitsRef.current % TARGET_EVERY === 0) {
          do nextTarget = rnd(CANDIES.length);
          while (nextTarget === target);
          setTarget(nextTarget);
          targetPop.value = withSequence(withTiming(1.4, { duration: 90 }), withSpring(1));
        }
        const g = grid.slice();
        g[index] = { id: uid++, c: rnd(CANDIES.length) };
        ensureTargets(g, nextTarget);
        setGrid(g);
      } else {
        scoreRef.current = Math.max(0, scoreRef.current - 1);
        setScore(scoreRef.current);
        setStreak(0);
        haptic('error');
        playSfx('invalid');
        flash.value = withSequence(withTiming(1, { duration: 60 }), withTiming(0, { duration: 260 }));
      }
    },
    [countdown, grid, target, streak, flash, targetPop],
  );

  const flashStyle = useAnimatedStyle(() => ({ opacity: flash.value * 0.45 }));
  const targetStyle = useAnimatedStyle(() => ({ transform: [{ scale: targetPop.value }] }));

  return (
    <View className="flex-1 items-center px-4">
      <View className="w-full flex-row items-center justify-between px-2">
        <View className="rounded-2xl bg-black/25 px-4 py-1.5">
          <Text className="text-lg font-candy-black text-white">⭐ {score}</Text>
        </View>
        <View className="rounded-2xl px-4 py-1.5" style={{ backgroundColor: timeLeft <= 5 ? '#FF4D6D' : 'rgba(0,0,0,0.25)' }}>
          <Text className="text-lg font-candy-black text-white">⏱ {timeLeft}s</Text>
        </View>
      </View>

      <View className="my-4 items-center">
        <Text className="text-sm font-candy-bold uppercase tracking-widest text-white/90">Tap every</Text>
        <Animated.View style={targetStyle} className="mt-1 h-20 w-20 items-center justify-center rounded-3xl border-4 border-white bg-candy-gold">
          <Text style={{ fontSize: 46 }}>{CANDIES[target]}</Text>
        </Animated.View>
        <Text className="mt-1 h-5 text-sm font-candy-black text-candy-gold">{streak >= 3 ? `🔥 Streak ${streak}` : ' '}</Text>
      </View>

      <View style={{ width: size * COLS, flexDirection: 'row', flexWrap: 'wrap' }}>
        {grid.map((cell, i) => (
          <TapCell key={i} cell={cell} size={size} onPress={() => tap(i)} />
        ))}
      </View>

      <Animated.View pointerEvents="none" style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: '#FF4D6D' }, flashStyle]} />
      {countdown > 0 && (
        <View pointerEvents="none" className="absolute inset-0 items-center justify-center bg-black/30">
          <Text className="text-8xl font-candy-black text-white">{countdown}</Text>
          <Text className="mt-2 text-base font-candy-bold text-white">Tap only the matching candy!</Text>
        </View>
      )}
    </View>
  );
}

export function TapFrenzy() {
  const [round, setRound] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const onEnd = useCallback((s: number) => setFinalScore(s), []);

  return (
    <View className="flex-1">
      {playing ? (
        <TapGame key={round} onEnd={onEnd} />
      ) : (
        <EntryGate
          game="tap"
          emoji="👆"
          title="Tap Frenzy"
          rules={[`${DURATION_S} seconds of pure speed`, 'Tap the candy shown at the top · wrong tap −1', `Every 5-streak = bonus · ${COINS_PER_POINT} coins per point (max ${MAX_COINS})`]}
          onStart={() => {
            setRound((r) => r + 1);
            setPlaying(true);
          }}
        />
      )}
      <ScoreResult
        score={finalScore}
        coinsPerPoint={COINS_PER_POINT}
        maxCoins={MAX_COINS}
        onDone={() => {
          setFinalScore(null);
          setPlaying(false);
        }}
      />
    </View>
  );
}
