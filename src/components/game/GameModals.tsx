import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';
import Svg, { Defs, LinearGradient as SvgGradient, Polygon, Stop } from 'react-native-svg';

import { CandyButton, GameModal } from '@/components/ui';
import { BOOSTER_INFO, type BoosterId, type ObjectiveProgress } from '@/types/contracts';

import { ObjectiveIcon } from './ObjectiveChip';

export const EXTRA_MOVES_PRICE = 900;

// ---------------------------------------------------------------------------
function BigStar({ filled, size }: { filled: boolean; size: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      <Defs>
        <SvgGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF3A0" />
          <Stop offset="1" stopColor="#FFB300" />
        </SvgGradient>
      </Defs>
      <Polygon
        points="50,6 63,36 95,38 70,59 78,92 50,74 22,92 30,59 5,38 37,36"
        fill={filled ? 'url(#sg)' : 'rgba(60,30,100,0.35)'}
        stroke={filled ? '#C07800' : 'rgba(255,255,255,0.5)'}
        strokeWidth={4}
        strokeLinejoin="round"
      />
    </Svg>
  );
}

export function AnimatedStars({ stars }: { stars: number }) {
  return (
    <View className="flex-row items-end justify-center">
      {[0, 1, 2].map((i) => {
        const size = i === 1 ? 78 : 62;
        return (
          <View key={i} style={{ width: size, height: size, marginHorizontal: 4, marginBottom: i === 1 ? 14 : 0 }}>
            <View style={StyleSheet.absoluteFill}>
              <BigStar filled={false} size={size} />
            </View>
            {i < stars ? (
              <Animated.View entering={ZoomIn.delay(350 + i * 350).springify().damping(9)} style={StyleSheet.absoluteFill}>
                <BigStar filled size={size} />
              </Animated.View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
export function WinModal(props: {
  visible: boolean;
  stars: number;
  score: number;
  coinsEarned: number;
  doubled: boolean;
  working: boolean;
  onDouble: () => void;
  onNext: () => void;
  onMap: () => void;
}) {
  return (
    <GameModal visible={props.visible} title="Level Complete!">
      <AnimatedStars stars={props.stars} />
      <Text className="mt-3 text-center text-3xl font-candy-black text-candy-deep">{props.score.toLocaleString()}</Text>
      <View className="mt-2 flex-row items-center justify-center">
        <Text className="text-lg font-candy-bold text-candy-deep">🪙 +{props.coinsEarned * (props.doubled ? 2 : 1)}</Text>
        {props.doubled ? <Text className="ml-2 text-sm font-candy-black text-green-600">x2!</Text> : null}
      </View>
      <View className="mt-4 gap-3">
        {!props.doubled && props.coinsEarned > 0 ? (
          <CandyButton title="Double coins 📺" variant="ad" onPress={props.onDouble} disabled={props.working} />
        ) : null}
        <CandyButton title="Next Level ▶" variant="primary" onPress={props.onNext} disabled={props.working} />
        <CandyButton title="Map" variant="secondary" onPress={props.onMap} disabled={props.working} />
      </View>
    </GameModal>
  );
}

// ---------------------------------------------------------------------------
export function OutOfMovesModal(props: {
  visible: boolean;
  progress: ObjectiveProgress[];
  adUsed: boolean;
  coins: number;
  working: boolean;
  onAd: () => void;
  onBuy: () => void;
  onGiveUp: () => void;
}) {
  const missing = props.progress.filter((p) => !p.done);
  return (
    <GameModal visible={props.visible} title="Out of moves!">
      <Text className="text-center text-base font-candy-medium text-candy-deep">So close! You still need:</Text>
      <View className="my-3 flex-row flex-wrap justify-center">
        {missing.map((p, i) => (
          <View key={i} className="mx-2 items-center">
            <ObjectiveIcon progress={p} size={36} />
            <Text className="mt-1 font-candy-black text-candy-deep">
              {p.objective.kind === 'score' ? (p.objective.target - p.current).toLocaleString() : Math.max(0, p.objective.target - p.current)}
            </Text>
          </View>
        ))}
      </View>
      <View className="gap-3">
        {!props.adUsed ? (
          <CandyButton title="+5 moves 📺 (watch ad)" variant="ad" onPress={props.onAd} disabled={props.working} />
        ) : null}
        <CandyButton
          title={`+5 moves for ${EXTRA_MOVES_PRICE} 🪙`}
          variant="gold"
          onPress={props.onBuy}
          disabled={props.working || props.coins < EXTRA_MOVES_PRICE}
        />
        <CandyButton title="Give up" variant="secondary" onPress={props.onGiveUp} disabled={props.working} />
      </View>
    </GameModal>
  );
}

export function LevelFailedModal(props: { visible: boolean; lives: number; onRetry: () => void; onMap: () => void }) {
  return (
    <GameModal visible={props.visible} title="Level Failed">
      <Text className="text-center text-5xl">💔</Text>
      <Text className="mt-2 text-center text-base font-candy-medium text-candy-deep">
        You lost a life. Lives left: {props.lives}
      </Text>
      <View className="mt-4 gap-3">
        <CandyButton title="Try again" variant="primary" onPress={props.onRetry} />
        <CandyButton title="Map" variant="secondary" onPress={props.onMap} />
      </View>
    </GameModal>
  );
}

// ---------------------------------------------------------------------------
function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return (
    <Pressable onPress={() => onChange(!value)} className="flex-row items-center justify-between rounded-2xl bg-candy-cream px-4 py-3">
      <Text className="text-base font-candy-bold text-candy-deep">{label}</Text>
      <View className={`h-7 w-12 justify-center rounded-full px-1 ${value ? 'bg-candy-mint' : 'bg-gray-300'}`}>
        <View className={`h-5 w-5 rounded-full bg-white ${value ? 'self-end' : 'self-start'}`} />
      </View>
    </Pressable>
  );
}

export function PauseModal(props: {
  visible: boolean;
  settings: { sound: boolean; music: boolean; haptics: boolean };
  onToggle: (key: 'sound' | 'music' | 'haptics', v: boolean) => void;
  onResume: () => void;
  onQuit: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  useEffect(() => {
    if (!props.visible) setConfirm(false);
  }, [props.visible]);
  return (
    <GameModal visible={props.visible} title={confirm ? 'Quit level?' : 'Paused'} onClose={props.onResume}>
      {confirm ? (
        <View className="gap-3">
          <Text className="text-center text-base font-candy-medium text-candy-deep">Quitting now will cost you one life ❤️</Text>
          <CandyButton title="Quit (lose a life)" variant="primary" onPress={props.onQuit} />
          <CandyButton title="Keep playing" variant="secondary" onPress={() => setConfirm(false)} />
        </View>
      ) : (
        <View className="gap-3">
          <Toggle label="🔊 Sound" value={props.settings.sound} onChange={(v) => props.onToggle('sound', v)} />
          <Toggle label="🎵 Music" value={props.settings.music} onChange={(v) => props.onToggle('music', v)} />
          <Toggle label="📳 Haptics" value={props.settings.haptics} onChange={(v) => props.onToggle('haptics', v)} />
          <CandyButton title="Resume" variant="primary" onPress={props.onResume} />
          <CandyButton title="Quit level" variant="secondary" onPress={() => setConfirm(true)} />
        </View>
      )}
    </GameModal>
  );
}

// ---------------------------------------------------------------------------
export function NoLivesModal(props: { visible: boolean; working: boolean; onWatch: () => void; onBack: () => void }) {
  return (
    <GameModal visible={props.visible} title="Out of lives">
      <Text className="text-center text-5xl">🫙</Text>
      <Text className="mt-2 text-center text-base font-candy-medium text-candy-deep">
        Your sweet jar is empty. Watch a short video to refill one life!
      </Text>
      <View className="mt-4 gap-3">
        <CandyButton title="+1 life 📺 (watch ad)" variant="ad" onPress={props.onWatch} disabled={props.working} />
        <CandyButton title="Back to map" variant="secondary" onPress={props.onBack} disabled={props.working} />
      </View>
    </GameModal>
  );
}

export function BoosterOfferModal(props: {
  booster: BoosterId | null;
  coins: number;
  working: boolean;
  onAd: () => void;
  onBuy: () => void;
  onClose: () => void;
}) {
  const info = props.booster ? BOOSTER_INFO[props.booster] : null;
  return (
    <GameModal visible={!!props.booster} title={info?.name ?? ''} onClose={props.onClose}>
      {info ? (
        <>
          <Text className="text-center text-6xl">{info.emoji}</Text>
          <Text className="mt-2 text-center text-base font-candy-medium text-candy-deep">{info.desc}</Text>
          <View className="mt-4 gap-3">
            <CandyButton title="Watch ad for 1 free 📺" variant="ad" onPress={props.onAd} disabled={props.working} />
            <CandyButton
              title={`Buy for ${info.price} 🪙`}
              variant="gold"
              onPress={props.onBuy}
              disabled={props.working || props.coins < info.price}
            />
            <CandyButton title="Not now" variant="secondary" onPress={props.onClose} disabled={props.working} />
          </View>
        </>
      ) : null}
    </GameModal>
  );
}
