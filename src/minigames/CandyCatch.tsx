import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Text, View, type LayoutChangeEvent } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useFrameCallback, useSharedValue, withSequence, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { playSfx } from '@/audio/sfx';
import { haptic } from '@/theme';

import { EntryGate } from './components/EntryGate';
import { ScoreResult } from './components/ScoreResult';

const DURATION_S = 30;
const MAX_ITEMS = 12;
const ITEM = 46;
const BASKET_W = 96;
const BASKET_H = 56;
const MAX_COINS = 150;
const COINS_PER_POINT = 2;

const EMOJI = ['🍬', '🍭', '🍫', '🧁', '🍩', '💣', '⭐'];
const BOMB = 5;
const STAR = 6;

interface Item {
  x: number;
  y: number;
  v: number;
  kind: number;
  active: boolean;
}

const emptyItems = (): Item[] => Array.from({ length: MAX_ITEMS }, () => ({ x: 0, y: -100, v: 0, kind: 0, active: false }));

function FallingItem({ index, items, kind }: { index: number; items: SharedValue<Item[]>; kind: number }) {
  const style = useAnimatedStyle(() => {
    const it = items.value[index];
    return {
      opacity: it.active ? 1 : 0,
      transform: [{ translateX: it.x - ITEM / 2 }, { translateY: it.y - ITEM / 2 }, { rotate: `${(it.y * 0.6) % 360}deg` }],
    };
  });
  return (
    <Animated.Text style={[{ position: 'absolute', left: 0, top: 0, width: ITEM, height: ITEM, fontSize: ITEM * 0.78, textAlign: 'center' }, style]}>
      {EMOJI[kind]}
    </Animated.Text>
  );
}

function CatchGame({ onEnd }: { onEnd: (score: number) => void }) {
  const areaW = useSharedValue(0);
  const areaH = useSharedValue(0);
  const basketX = useSharedValue(0);
  const running = useSharedValue(false);
  const elapsed = useSharedValue(0);
  const spawnAcc = useSharedValue(0);
  const items = useSharedValue<Item[]>(emptyItems());
  const basketScale = useSharedValue(1);
  const shake = useSharedValue(0);

  const [kinds, setKinds] = useState<number[]>(() => Array(MAX_ITEMS).fill(0));
  const [score, setScore] = useState(0);
  const [timeLeft, setTimeLeft] = useState(DURATION_S);
  const [countdown, setCountdown] = useState(3);
  const scoreRef = useRef(0);
  const ended = useRef(false);

  const setKind = useCallback((i: number, k: number) => {
    setKinds((prev) => {
      if (prev[i] === k) return prev;
      const n = prev.slice();
      n[i] = k;
      return n;
    });
  }, []);

  const onCatch = useCallback((kind: number) => {
    if (kind === BOMB) {
      scoreRef.current = Math.max(0, scoreRef.current - 5);
      haptic('error');
      playSfx('invalid');
    } else if (kind === STAR) {
      scoreRef.current += 5;
      haptic('success');
      playSfx('special');
    } else {
      scoreRef.current += 1;
      haptic('light');
      playSfx('match');
    }
    setScore(scoreRef.current);
  }, []);

  // 3-2-1 then run
  useEffect(() => {
    if (countdown <= 0) {
      running.value = true;
      return;
    }
    const t = setTimeout(() => setCountdown((c) => c - 1), 700);
    return () => clearTimeout(t);
  }, [countdown, running]);

  // wall-clock timer
  useEffect(() => {
    if (countdown > 0) return;
    const startedAt = Date.now();
    const id = setInterval(() => {
      const left = Math.max(0, DURATION_S - (Date.now() - startedAt) / 1000);
      setTimeLeft(Math.ceil(left));
      if (left <= 0 && !ended.current) {
        ended.current = true;
        running.value = false;
        clearInterval(id);
        setTimeout(() => onEnd(scoreRef.current), 400);
      }
    }, 100);
    return () => clearInterval(id);
  }, [countdown, onEnd, running]);

  useFrameCallback((frame) => {
    'worklet';
    if (!running.value || areaW.value === 0) return;
    const dt = Math.min(0.05, (frame.timeSincePreviousFrame ?? 16) / 1000);
    elapsed.value += dt;
    spawnAcc.value += dt;
    const W = areaW.value;
    const H = areaH.value;
    const speed = 230 + elapsed.value * 9;
    const interval = Math.max(0.32, 0.75 - elapsed.value * 0.014);
    const bx = basketX.value;
    const basketTop = H - BASKET_H - 10;

    items.modify((arr) => {
      'worklet';
      if (spawnAcc.value >= interval) {
        spawnAcc.value = 0;
        for (let i = 0; i < arr.length; i++) {
          if (!arr[i].active) {
            const r = Math.random();
            const kind = r < 0.2 + Math.min(0.12, elapsed.value * 0.004) ? BOMB : r > 0.95 ? STAR : Math.floor(Math.random() * 5);
            arr[i].x = ITEM / 2 + Math.random() * (W - ITEM);
            arr[i].y = -ITEM;
            arr[i].v = speed * (0.85 + Math.random() * 0.35);
            arr[i].kind = kind;
            arr[i].active = true;
            scheduleOnRN(setKind, i, kind);
            break;
          }
        }
      }
      for (let i = 0; i < arr.length; i++) {
        const it = arr[i];
        if (!it.active) continue;
        it.y += it.v * dt;
        const bottom = it.y + ITEM * 0.35;
        if (bottom >= basketTop && it.y <= basketTop + 18 && Math.abs(it.x - bx) < BASKET_W / 2 + ITEM * 0.15) {
          it.active = false;
          if (it.kind === BOMB) {
            shake.value = withSequence(withTiming(10, { duration: 40 }), withTiming(-10, { duration: 60 }), withTiming(6, { duration: 50 }), withTiming(0, { duration: 40 }));
          } else {
            basketScale.value = withSequence(withTiming(1.15, { duration: 60 }), withSpring(1));
          }
          scheduleOnRN(onCatch, it.kind);
        } else if (it.y > H + ITEM) {
          it.active = false;
        }
      }
      return arr;
    });
  });

  const moveTo = (x: number) => {
    'worklet';
    const W = areaW.value;
    basketX.value = Math.min(W - BASKET_W / 2, Math.max(BASKET_W / 2, x));
  };
  const pan = usePanGesture({
    minDistance: 0,
    onBegin: (e) => {
      'worklet';
      moveTo(e.x);
    },
    onUpdate: (e) => {
      'worklet';
      moveTo(e.x);
    },
  });

  const onLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    areaW.value = width;
    areaH.value = height;
    if (basketX.value === 0) basketX.value = width / 2;
  };

  const basketStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: basketX.value - BASKET_W / 2 }, { scale: basketScale.value }],
  }));
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));

  return (
    <View className="flex-1 px-3">
      <View className="mb-2 flex-row items-center justify-between px-2">
        <View className="rounded-2xl bg-black/25 px-4 py-1.5">
          <Text className="text-lg font-candy-black text-white">⭐ {score}</Text>
        </View>
        <View className="rounded-2xl px-4 py-1.5" style={{ backgroundColor: timeLeft <= 5 ? '#FF4D6D' : 'rgba(0,0,0,0.25)' }}>
          <Text className="text-lg font-candy-black text-white">⏱ {timeLeft}s</Text>
        </View>
      </View>
      <GestureDetector gesture={pan}>
        <Animated.View
          onLayout={onLayout}
          style={[{ flex: 1, borderRadius: 26, overflow: 'hidden', backgroundColor: 'rgba(255,255,255,0.18)', borderWidth: 3, borderColor: 'rgba(255,255,255,0.6)' }, shakeStyle]}
        >
          {kinds.map((k, i) => (
            <FallingItem key={i} index={i} items={items} kind={k} />
          ))}
          <Animated.View style={[{ position: 'absolute', bottom: 10, left: 0, width: BASKET_W, height: BASKET_H, alignItems: 'center', justifyContent: 'flex-end' }, basketStyle]}>
            <Text style={{ fontSize: 54, lineHeight: 60 }}>🧺</Text>
          </Animated.View>
          {countdown > 0 && (
            <View pointerEvents="none" className="absolute inset-0 items-center justify-center">
              <Text className="text-8xl font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.5)', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 0 }}>
                {countdown}
              </Text>
              <Text className="mt-2 text-base font-candy-bold text-white">Drag to move the basket · avoid 💣</Text>
            </View>
          )}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

export function CandyCatch() {
  const [round, setRound] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [finalScore, setFinalScore] = useState<number | null>(null);
  const onEnd = useCallback((s: number) => setFinalScore(s), []);

  return (
    <View className="flex-1">
      {playing ? (
        <CatchGame key={round} onEnd={onEnd} />
      ) : (
        <EntryGate
          game="catch"
          emoji="🧺"
          title="Candy Catch"
          rules={[`${DURATION_S} seconds — drag the basket`, 'Candy +1 · Star +5 · Bomb −5', `Every point = ${COINS_PER_POINT} coins (max ${MAX_COINS})`]}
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
