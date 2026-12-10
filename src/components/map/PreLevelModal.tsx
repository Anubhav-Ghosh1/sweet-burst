import { router } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';

import { showRewarded } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CandyButton, GameModal, StarIcon } from '@/components/ui';
import { generateLevel } from '@/engine';
import { useGameStore, useLives } from '@/store/useGameStore';
import { haptic } from '@/theme';
import { BOOSTER_INFO, BoosterId, CandyColor, LevelConfig, Objective } from '@/types/contracts';

const PRE_BOOSTERS: BoosterId[] = ['startBomb', 'startLine', 'startRainbow'];

export const COLOR_EMOJI: Record<CandyColor, string> = {
  red: '🔴',
  orange: '🟠',
  yellow: '🟡',
  green: '🟢',
  blue: '🔵',
  purple: '🟣',
};

export function objectiveText(o: Objective): { icon: string; text: string } {
  switch (o.kind) {
    case 'score':
      return { icon: '⭐', text: `Score ${o.target.toLocaleString()} points` };
    case 'jelly':
      return { icon: '🟪', text: `Clear ${o.target} jelly tiles` };
    case 'collect':
      return { icon: COLOR_EMOJI[o.color], text: `Collect ${o.target} ${o.color} candies` };
    case 'ingredients':
      return { icon: '🍒', text: `Drop ${o.target} cherries to the bottom` };
    case 'ice':
      return { icon: '🧊', text: `Break ${o.target} ice blocks` };
    case 'chocolate':
      return { icon: '🍫', text: `Clear ${o.target} chocolate` };
  }
}

const DIFF_STYLE: Record<LevelConfig['difficulty'], { label: string; color: string }> = {
  easy: { label: 'Easy', color: '#16A34A' },
  medium: { label: 'Medium', color: '#2563EB' },
  hard: { label: 'Hard', color: '#EA580C' },
  superhard: { label: 'Super Hard', color: '#DC2626' },
};

function BoosterToggle({ id, selected, onToggle }: { id: BoosterId; selected: boolean; onToggle: () => void }) {
  const count = useGameStore((s) => s.boosters[id] ?? 0);
  const [loading, setLoading] = useState(false);
  const info = BOOSTER_INFO[id];

  const press = async () => {
    if (count > 0) {
      haptic('select');
      playSfx('tap');
      onToggle();
      return;
    }
    if (loading) return;
    setLoading(true);
    try {
      const ok = await showRewarded('rewarded_booster');
      if (ok) {
        useGameStore.getState().addBooster(id, 1);
        playSfx('coin');
      }
    } catch {
    } finally {
      setLoading(false);
    }
  };

  return (
    <Pressable onPress={press} className="mx-1 flex-1 items-center" accessibilityLabel={info.name}>
      <View
        className={`h-16 w-16 items-center justify-center rounded-2xl border-[3px] ${selected ? 'border-candy-mint bg-candy-mint/30' : 'border-candy-purple/30 bg-white'}`}
      >
        <Text style={{ fontSize: 30 }}>{info.emoji}</Text>
        <View className={`absolute -bottom-2 -right-2 min-w-[24px] items-center rounded-full border-2 border-white px-1 ${count > 0 ? 'bg-candy-purple' : 'bg-candy-mint'}`}>
          <Text className="text-xs font-candy-black text-white">{count > 0 ? (selected ? '✓' : count) : loading ? '…' : '📺'}</Text>
        </View>
      </View>
      <Text className="mt-2 text-center text-[11px] font-candy-bold text-candy-deep" numberOfLines={1}>
        {info.name}
      </Text>
    </Pressable>
  );
}

export interface PreLevelModalProps {
  level: number | null;
  onClose: () => void;
  onOutOfLives: () => void;
}

export function PreLevelModal({ level, onClose, onOutOfLives }: PreLevelModalProps) {
  const [selected, setSelected] = useState<BoosterId[]>([]);
  const best = useGameStore((s) => (level ? s.highScores[level] ?? 0 : 0));
  const starsEarned = useGameStore((s) => (level ? s.stars[level] ?? 0 : 0));
  const { lives, unlimited } = useLives();

  useEffect(() => setSelected([]), [level]);

  const cfg = useMemo<LevelConfig | null>(() => {
    if (!level) return null;
    try {
      return generateLevel(level);
    } catch {
      return null;
    }
  }, [level]);

  const play = () => {
    if (!level) return;
    if (!unlimited && lives <= 0) {
      playSfx('invalid');
      onOutOfLives();
      return;
    }
    const store = useGameStore.getState();
    const used = selected.filter((id) => store.useBooster(id));
    haptic('medium');
    onClose();
    const q = used.length ? `?boosters=${used.join(',')}` : '';
    router.push(`/game/${level}${q}`);
  };

  const diff = cfg ? DIFF_STYLE[cfg.difficulty] : null;

  return (
    <GameModal visible={level != null} title={`Level ${level ?? ''}`} onClose={onClose}>
      <View className="items-center">
        <View className="flex-row items-end">
          {[0, 1, 2].map((i) => (
            <View key={i} style={{ marginHorizontal: 2, transform: [{ translateY: i === 1 ? -8 : 0 }] }}>
              <StarIcon size={i === 1 ? 46 : 38} filled={i < starsEarned} />
            </View>
          ))}
        </View>
        {diff && (
          <View style={{ backgroundColor: diff.color }} className="mt-2 rounded-full px-3 py-0.5">
            <Text className="text-xs font-candy-black uppercase tracking-wider text-white">{diff.label}</Text>
          </View>
        )}
      </View>

      <View className="mt-3 rounded-2xl bg-white p-3">
        <Text className="mb-1 text-xs font-candy-black uppercase tracking-wider text-candy-purple">Goals</Text>
        {cfg ? (
          cfg.objectives.map((o, i) => {
            const t = objectiveText(o);
            return (
              <View key={i} className="flex-row items-center py-0.5">
                <Text style={{ fontSize: 18, width: 28 }}>{t.icon}</Text>
                <Text className="flex-1 text-[15px] font-candy-bold text-candy-deep">{t.text}</Text>
              </View>
            );
          })
        ) : (
          <Text className="text-sm font-candy-medium text-candy-deep/60">Reach the target score!</Text>
        )}
        {cfg && (
          <View className="mt-2 flex-row justify-between border-t border-candy-lilac pt-2">
            <Text className="text-xs font-candy-bold text-candy-deep/70">🎯 {cfg.moves} moves</Text>
            <Text className="text-xs font-candy-bold text-candy-deep/70">
              ⭐ {cfg.starThresholds.map((n) => n.toLocaleString()).join(' / ')}
            </Text>
          </View>
        )}
        {best > 0 && <Text className="mt-1 text-xs font-candy-bold text-candy-pink">Best: {best.toLocaleString()}</Text>}
      </View>

      <Text className="mb-2 mt-4 text-center text-xs font-candy-black uppercase tracking-wider text-candy-purple">Pre-game boosters</Text>
      <View className="mb-5 flex-row">
        {PRE_BOOSTERS.map((id) => (
          <BoosterToggle
            key={id}
            id={id}
            selected={selected.includes(id)}
            onToggle={() => setSelected((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]))}
          />
        ))}
      </View>

      <CandyButton title="Play!" icon="▶️" variant="primary" onPress={play} />
      <Text className="mt-2 text-center text-xs font-candy-bold text-candy-deep/60">{unlimited ? '❤️ Unlimited lives active' : `❤️ ${lives} lives left`}</Text>
    </GameModal>
  );
}
