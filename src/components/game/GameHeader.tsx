import { memo, useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';

import type { ObjectiveProgress } from '@/types/contracts';

import { ObjectiveChip } from './ObjectiveChip';

interface Props {
  levelId: number;
  movesLeft: number;
  score: number;
  thresholds: [number, number, number];
  progress: ObjectiveProgress[];
  accent: string;
  onPause: () => void;
}

function MovesBubble({ moves, accent }: { moves: number; accent: string }) {
  const s = useSharedValue(1);
  useEffect(() => {
    s.value = withSequence(withTiming(1.2, { duration: 90 }), withSpring(1, { damping: 7 }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moves]);
  const st = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  const low = moves <= 5;
  return (
    <Animated.View style={[styles.moves, { borderColor: low ? '#FF4D6D' : accent }, st]}>
      <Text style={styles.movesNum}>{moves}</Text>
      <Text style={styles.movesLabel}>MOVES</Text>
    </Animated.View>
  );
}

function ScoreBar({ score, thresholds }: { score: number; thresholds: [number, number, number] }) {
  const max = Math.max(1, thresholds[2]);
  const pct = Math.min(1, score / max);
  const w = useSharedValue(0);
  useEffect(() => {
    w.value = withTiming(pct, { duration: 300 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pct]);
  const fill = useAnimatedStyle(() => ({ width: `${w.value * 100}%` }));
  return (
    <View>
      <Text style={styles.score}>{score.toLocaleString()}</Text>
      <View style={styles.barTrack}>
        <Animated.View style={[styles.barFill, fill]}>
          <LinearGradient colors={['#FFE14D', '#FF9F1C']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
        </Animated.View>
        {thresholds.map((t, i) => {
          const at = Math.min(1, t / max);
          const got = score >= t;
          return (
            <Text key={i} style={[styles.star, { left: `${at * 100}%`, opacity: got ? 1 : 0.45 }]}>
              {got ? '★' : '☆'}
            </Text>
          );
        })}
      </View>
    </View>
  );
}

export const GameHeader = memo(function GameHeader({ levelId, movesLeft, score, thresholds, progress, accent, onPause }: Props) {
  return (
    <View className="mx-3 mt-1 overflow-hidden rounded-3xl" style={styles.shadow}>
      <LinearGradient colors={['rgba(59,29,110,0.92)', 'rgba(110,40,140,0.88)']} style={StyleSheet.absoluteFill} />
      <View className="flex-row items-center px-3 py-2">
        <Pressable
          onPress={onPause}
          hitSlop={10}
          className="h-10 w-10 items-center justify-center rounded-full bg-white/20"
          accessibilityLabel="Pause"
        >
          <Text className="text-lg font-candy-black text-white">❚❚</Text>
        </Pressable>
        <View className="ml-3 flex-1">
          <Text className="text-xs font-candy-bold text-white/70">LEVEL {levelId}</Text>
          <ScoreBar score={score} thresholds={thresholds} />
        </View>
        <MovesBubble moves={movesLeft} accent={accent} />
      </View>
      <View className="flex-row flex-wrap items-center justify-center pb-2">
        {progress.map((p, i) => (
          <ObjectiveChip key={i} progress={p} />
        ))}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  shadow: { shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 8, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  moves: {
    marginLeft: 12,
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 4,
    backgroundColor: '#FFF4E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  movesNum: { fontSize: 30, fontFamily: 'Fredoka_700Bold', color: '#3B1D6E', lineHeight: 32 },
  movesLabel: { fontSize: 9, fontFamily: 'Fredoka_700Bold', color: '#8B5CF6', letterSpacing: 1 },
  score: { color: '#FFFFFF', fontSize: 20, fontFamily: 'Fredoka_700Bold' },
  barTrack: {
    marginTop: 4,
    marginRight: 10,
    height: 12,
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.35)',
    overflow: 'visible',
  },
  barFill: { height: 12, borderRadius: 6, overflow: 'hidden' },
  star: { position: 'absolute', top: -6, marginLeft: -10, fontSize: 18, color: '#FFE14D', fontFamily: 'Fredoka_700Bold' },
});
