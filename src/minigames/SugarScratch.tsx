import { LinearGradient } from 'expo-linear-gradient';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { Text, useWindowDimensions, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { playSfx } from '@/audio/sfx';
import { CandyButton } from '@/components/ui';
import { haptic } from '@/theme';

import { grantPrize, shuffle, weightedPick, type Prize } from './common';
import { EntryGate } from './components/EntryGate';
import { PrizeModal } from './components/PrizeModal';

interface Sym {
  sym: string;
  prize: Prize;
  weight: number;
}

const SYMBOLS: Sym[] = [
  { sym: '🪙', prize: { kind: 'coins', amount: 100 }, weight: 30 },
  { sym: '🍭', prize: { kind: 'booster', id: 'hammer', amount: 1 }, weight: 20 },
  { sym: '❤️', prize: { kind: 'lives', amount: 1 }, weight: 20 },
  { sym: '⭐', prize: { kind: 'coins', amount: 300 }, weight: 12 },
  { sym: '🌈', prize: { kind: 'booster', id: 'startRainbow', amount: 1 }, weight: 10 },
  { sym: '💎', prize: { kind: 'coins', amount: 750 }, weight: 8 },
];
const WIN_CHANCE = 0.45;
const CONSOLATION: Prize = { kind: 'coins', amount: 20 };
const HITS_TO_REVEAL = 6;
const GAP = 8;

/** Build a 3x3 card. Winner: exactly 3 of one symbol. Loser: no symbol appears 3+ times. */
function makeCard(): { cells: number[]; winner: number | null } {
  const win = Math.random() < WIN_CHANCE;
  const winner = win ? weightedPick(SYMBOLS).index : null;
  const pool: number[] = [];
  SYMBOLS.forEach((_, i) => {
    if (i !== winner) pool.push(i, i); // at most two of every other symbol
  });
  const fill = shuffle(pool).slice(0, win ? 6 : 9);
  const cells = shuffle(win && winner != null ? [winner, winner, winner, ...fill] : fill);
  return { cells, winner };
}

function ScratchBoard({ onDone }: { onDone: (prize: Prize, won: boolean) => void }) {
  const { width } = useWindowDimensions();
  const boardSize = Math.min(width - 56, 340);
  const cell = (boardSize - GAP * 4) / 3;
  const card = useMemo(makeCard, []);
  const hits = useRef<number[]>(Array(9).fill(0));
  const [levels, setLevels] = useState<number[]>(Array(9).fill(0)); // 0..3 (3 = revealed)
  const levelsRef = useRef<number[]>(Array(9).fill(0));
  const finished = useRef(false);

  const finish = useCallback(
    (lv: number[]) => {
      if (finished.current || lv.some((l) => l < 3)) return;
      finished.current = true;
      const won = card.winner != null;
      const prize = won ? SYMBOLS[card.winner!].prize : CONSOLATION;
      setTimeout(() => onDone(prize, won), 700);
    },
    [card, onDone],
  );

  const scratchAt = useCallback(
    (x: number, y: number) => {
      const col = Math.floor((x - GAP) / (cell + GAP));
      const row = Math.floor((y - GAP) / (cell + GAP));
      if (col < 0 || col > 2 || row < 0 || row > 2) return;
      const i = row * 3 + col;
      if (hits.current[i] >= HITS_TO_REVEAL) return;
      hits.current[i]++;
      const lvl = hits.current[i] >= HITS_TO_REVEAL ? 3 : Math.floor((hits.current[i] / HITS_TO_REVEAL) * 3);
      if (levelsRef.current[i] === lvl) return;
      const next = levelsRef.current.slice();
      next[i] = lvl;
      levelsRef.current = next;
      setLevels(next);
      if (lvl === 3) {
        haptic('light');
        playSfx('tap');
        finish(next);
      }
    },
    [cell, finish],
  );

  const pan = usePanGesture({
    runOnJS: true,
    minDistance: 0,
    onBegin: (e) => scratchAt(e.x, e.y),
    onUpdate: (e) => scratchAt(e.x, e.y),
  });

  const revealAll = () => {
    hits.current = Array(9).fill(HITS_TO_REVEAL);
    const all = Array(9).fill(3);
    levelsRef.current = all;
    setLevels(all);
    playSfx('special');
    finish(all);
  };

  const allRevealed = levels.every((l) => l === 3);

  return (
    <View className="flex-1 items-center justify-center px-6">
      <Text className="mb-3 text-center text-base font-candy-black text-white">Scratch with your finger! Match 3 to win 🍬</Text>
      <LinearGradient colors={['#FF9BCB', '#C026D3']} style={{ padding: 6, borderRadius: 28 }}>
        <GestureDetector gesture={pan}>
          <View style={{ width: boardSize, height: boardSize, borderRadius: 22, backgroundColor: '#FFF4E6', flexDirection: 'row', flexWrap: 'wrap', padding: GAP, gap: GAP }}>
            {card.cells.map((symIdx, i) => {
              const lv = levels[i];
              const highlight = allRevealed && symIdx === card.winner;
              return (
                <View
                  key={i}
                  style={{
                    width: cell,
                    height: cell,
                    borderRadius: 16,
                    backgroundColor: highlight ? '#FEF08A' : '#FFFFFF',
                    borderWidth: highlight ? 3 : 2,
                    borderColor: highlight ? '#F59E0B' : '#F5D0FE',
                    alignItems: 'center',
                    justifyContent: 'center',
                    overflow: 'hidden',
                  }}
                >
                  {lv >= 1 && (
                    <Animated.Text entering={lv === 3 ? ZoomIn.springify() : undefined} style={{ fontSize: cell * 0.5 }}>
                      {SYMBOLS[symIdx].sym}
                    </Animated.Text>
                  )}
                  {lv < 3 && (
                    <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 1 - lv * 0.3 }}>
                      <LinearGradient colors={['#E5E7EB', '#A1A1AA', '#D4D4D8']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
                        <Text style={{ fontSize: cell * 0.32, color: '#71717A', fontFamily: 'Fredoka_700Bold' }}>?</Text>
                      </LinearGradient>
                    </View>
                  )}
                </View>
              );
            })}
          </View>
        </GestureDetector>
      </LinearGradient>
      <View className="mt-5 w-full max-w-sm">{!allRevealed && <CandyButton small variant="secondary" title="Reveal all" icon="✨" onPress={revealAll} />}</View>
    </View>
  );
}

export function SugarScratch() {
  const [round, setRound] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [result, setResult] = useState<{ prize: Prize; won: boolean } | null>(null);

  return (
    <View className="flex-1">
      {playing ? (
        <ScratchBoard
          key={round}
          onDone={(prize, won) => {
            grantPrize(prize);
            if (!won) playSfx('lose');
            setResult({ prize, won });
          }}
        />
      ) : (
        <EntryGate
          game="scratch"
          emoji="🎟️"
          title="Sugar Scratch"
          rules={['Scratch all 9 sugar spots', 'Find 3 matching symbols to win that prize', 'No match? You still get a sweet consolation']}
          startLabel="Scratch"
          onStart={() => {
            setRound((r) => r + 1);
            setPlaying(true);
          }}
        />
      )}
      <PrizeModal
        visible={result != null}
        title={result?.won ? 'Sweet win!' : 'So close!'}
        prizes={result ? [result.prize] : []}
        message={result?.won ? undefined : 'No match this time — here’s a little something.'}
        onCollect={() => {
          setResult(null);
          setPlaying(false);
        }}
      />
    </View>
  );
}
