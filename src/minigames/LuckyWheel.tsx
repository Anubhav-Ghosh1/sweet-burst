import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Text, useWindowDimensions, View } from 'react-native';
import Animated, { Easing, useAnimatedReaction, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import Svg, { Circle, G, Path, Text as SvgText } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { showRewarded, useRewardedReady } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyButton } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';
import { haptic } from '@/theme';

import { fmtDuration, grantPrize, msUntilFreeSpin, weightedPick, type Prize } from './common';
import { PrizeModal } from './components/PrizeModal';

interface Segment {
  prize: Prize;
  label: string;
  sub: string;
  weight: number;
  color: string;
  textColor: string;
}

/** 8 segments, clockwise from 12 o'clock. Expected value ≈ 160 coins / spin. */
export const WHEEL_SEGMENTS: Segment[] = [
  { prize: { kind: 'coins', amount: 50 }, label: '🪙', sub: '50', weight: 24, color: '#FF6FB5', textColor: '#fff' },
  { prize: { kind: 'booster', id: 'hammer', amount: 1 }, label: '🍭', sub: 'x1', weight: 13, color: '#FFC83D', textColor: '#6B2E00' },
  { prize: { kind: 'coins', amount: 100 }, label: '🪙', sub: '100', weight: 18, color: '#38BDF8', textColor: '#fff' },
  { prize: { kind: 'lives', amount: 1 }, label: '❤️', sub: '+1', weight: 14, color: '#4ADE80', textColor: '#14532D' },
  { prize: { kind: 'coins', amount: 250 }, label: '🪙', sub: '250', weight: 9, color: '#8B5CF6', textColor: '#fff' },
  { prize: { kind: 'booster', id: 'startRainbow', amount: 1 }, label: '🌈', sub: 'x1', weight: 7, color: '#FF9F1C', textColor: '#fff' },
  { prize: { kind: 'booster', id: 'startBomb', amount: 1 }, label: '💣', sub: 'x1', weight: 12, color: '#FF4D6D', textColor: '#fff' },
  { prize: { kind: 'coins', amount: 1000 }, label: '💰', sub: 'JACKPOT', weight: 3, color: '#3B1D6E', textColor: '#FFC83D' },
];

const N = WHEEL_SEGMENTS.length;
const SEG = 360 / N;

function segmentPath(cx: number, cy: number, r: number, i: number): string {
  const a0 = ((i * SEG - 90) * Math.PI) / 180;
  const a1 = (((i + 1) * SEG - 90) * Math.PI) / 180;
  const x0 = cx + r * Math.cos(a0);
  const y0 = cy + r * Math.sin(a0);
  const x1 = cx + r * Math.cos(a1);
  const y1 = cy + r * Math.sin(a1);
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 0 1 ${x1} ${y1} Z`;
}

const WheelFace = React.memo(function WheelFace({ size }: { size: number }) {
  const c = size / 2;
  const r = c - 6;
  return (
    <Svg width={size} height={size}>
      <Circle cx={c} cy={c} r={c} fill="#FFFFFF" />
      <Circle cx={c} cy={c} r={c - 3} fill="#C026D3" />
      {WHEEL_SEGMENTS.map((s, i) => (
        <Path key={i} d={segmentPath(c, c, r, i)} fill={s.color} stroke="#FFFFFF" strokeWidth={2} />
      ))}
      {WHEEL_SEGMENTS.map((s, i) => (
        <G key={`t${i}`} rotation={i * SEG + SEG / 2} origin={`${c}, ${c}`}>
          <SvgText x={c} y={c - r * 0.66} fontSize={size * 0.085} textAnchor="middle">
            {s.label}
          </SvgText>
          <SvgText x={c} y={c - r * 0.43} fontSize={s.sub.length > 4 ? size * 0.04 : size * 0.055} fontWeight="900" fill={s.textColor} textAnchor="middle">
            {s.sub}
          </SvgText>
        </G>
      ))}
      {/* bulbs */}
      {Array.from({ length: N * 2 }).map((_, i) => {
        const a = ((i * (SEG / 2) - 90) * Math.PI) / 180;
        return <Circle key={`b${i}`} cx={c + (c - 3) * Math.cos(a)} cy={c + (c - 3) * Math.sin(a)} r={3.2} fill={i % 2 ? '#FFF4E6' : '#FFC83D'} />;
      })}
    </Svg>
  );
});

export function LuckyWheel() {
  const { width } = useWindowDimensions();
  const size = Math.min(width - 48, 340);
  const lastSpinAt = useGameStore((s) => s.lastSpinAt);
  const ready = useRewardedReady();
  const [now, setNow] = useState(Date.now());
  const [spinning, setSpinning] = useState(false);
  const [busy, setBusy] = useState(false);
  const [won, setWon] = useState<Prize | null>(null);
  const rotation = useSharedValue(0);

  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const waitMs = msUntilFreeSpin(lastSpinAt, now);
  const freeAvailable = waitMs <= 0;

  const tick = () => haptic('select');
  useAnimatedReaction(
    () => Math.floor(rotation.value / SEG),
    (cur, prev) => {
      if (prev !== null && cur !== prev) scheduleOnRN(tick);
    },
  );

  const onSpinEnd = (index: number) => {
    const prize = WHEEL_SEGMENTS[index].prize;
    grantPrize(prize);
    if (index === N - 1) playSfx('combo');
    setSpinning(false);
    setWon(prize);
  };

  const spin = () => {
    const { index } = weightedPick(WHEEL_SEGMENTS);
    const center = index * SEG + SEG / 2;
    const jitter = (Math.random() - 0.5) * (SEG * 0.7);
    const current = ((rotation.value % 360) + 360) % 360;
    const desired = (((360 - center + jitter) % 360) + 360) % 360;
    let delta = desired - current;
    if (delta < 0) delta += 360;
    setSpinning(true);
    playSfx('swap');
    haptic('medium');
    rotation.value = withTiming(rotation.value + 360 * 6 + delta, { duration: 5200, easing: Easing.bezier(0.12, 0.8, 0.18, 1) }, (finished) => {
      if (finished) scheduleOnRN(onSpinEnd, index);
    });
  };

  const onFreeSpin = () => {
    if (spinning || !freeAvailable) return;
    useGameStore.getState().markSpin();
    spin();
  };

  const onAdSpin = async () => {
    if (spinning || busy) return;
    setBusy(true);
    const ok = await showRewarded('rewarded_spin');
    setBusy(false);
    if (ok) spin();
  };

  const wheelStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const odds = useMemo(() => {
    const total = WHEEL_SEGMENTS.reduce((a, s) => a + s.weight, 0);
    return Math.round((WHEEL_SEGMENTS[N - 1].weight / total) * 1000) / 10;
  }, []);

  return (
    <View className="flex-1 items-center justify-center px-6">
      <View style={{ width: size, height: size + 24, alignItems: 'center' }}>
        <View style={{ marginTop: 18, width: size, height: size, borderRadius: size / 2, shadowColor: '#3B1D6E', shadowOpacity: 0.4, shadowRadius: 16, shadowOffset: { width: 0, height: 10 }, elevation: 10 }}>
          <Animated.View style={wheelStyle}>
            <WheelFace size={size} />
          </Animated.View>
          {/* hub */}
          <View pointerEvents="none" style={{ position: 'absolute', left: size / 2 - 34, top: size / 2 - 34, width: 68, height: 68 }}>
            <LinearGradient colors={['#FFE38A', '#F59E0B']} style={{ flex: 1, borderRadius: 34, borderWidth: 4, borderColor: '#fff', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 28 }}>🍬</Text>
            </LinearGradient>
          </View>
        </View>
        {/* pointer */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, alignItems: 'center' }}>
          <Svg width={44} height={48}>
            <Path d="M 22 46 L 4 8 Q 22 -4 40 8 Z" fill="#FF4D6D" stroke="#FFFFFF" strokeWidth={3} />
            <Circle cx={22} cy={14} r={5} fill="#FFFFFF" />
          </Svg>
        </View>
      </View>

      <View className="mt-6 w-full max-w-sm gap-3">
        {freeAvailable ? (
          <CandyButton variant="gold" title={spinning ? 'Spinning…' : 'FREE SPIN'} icon="🎡" disabled={spinning} onPress={onFreeSpin} />
        ) : (
          <>
            <View className="items-center rounded-2xl bg-black/20 py-2">
              <Text className="text-sm font-candy-bold text-white">Next free spin in {fmtDuration(waitMs)}</Text>
            </View>
            {busy ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <CandyButton variant="ad" title={ready ? 'Watch ad for a spin' : 'Loading video…'} disabled={!ready || spinning} onPress={onAdSpin} />
            )}
          </>
        )}
        <Text className="text-center text-xs font-candy-medium text-white/80">Jackpot chance: {odds}% · prizes are added instantly</Text>
      </View>

      <PrizeModal
        visible={won != null}
        title={won?.kind === 'coins' && won.amount >= 1000 ? 'JACKPOT!' : 'You won!'}
        prizes={won ? [won] : []}
        onCollect={() => setWon(null)}
      />
    </View>
  );
}
