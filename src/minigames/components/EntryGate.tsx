import React, { useState } from 'react';
import { ActivityIndicator, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { showRewarded, useRewardedReady } from '@/ads';
import { CandyButton, Panel } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';

import { consumeFreePlay, freePlaysLeft, type MiniGameId } from '../common';

export interface EntryGateProps {
  game: MiniGameId;
  emoji: string;
  title: string;
  rules: string[];
  /** label for the start button */
  startLabel?: string;
  onStart: () => void;
}

/**
 * Pre-game panel. First play each day is free, after that the player can OPT IN to a
 * rewarded video for another play (clear value exchange → AdMob compliant).
 */
export function EntryGate({ game, emoji, title, rules, startLabel = 'Play', onStart }: EntryGateProps) {
  const free = useGameStore((s) => freePlaysLeft(s.adProgress, game));
  const ready = useRewardedReady();
  const [busy, setBusy] = useState(false);

  const start = async () => {
    if (busy) return;
    if (free > 0) {
      consumeFreePlay(game);
      onStart();
      return;
    }
    setBusy(true);
    const ok = await showRewarded('rewarded_minigame');
    setBusy(false);
    if (ok) onStart();
  };

  return (
    <Animated.View entering={FadeIn} className="flex-1 items-center justify-center px-6">
      <Animated.View entering={ZoomIn.springify().damping(12)} style={{ width: '100%', maxWidth: 420 }}>
        <Panel className="items-center">
          <Text style={{ fontSize: 72 }}>{emoji}</Text>
          <Text className="mt-1 text-2xl font-candy-black text-candy-deep">{title}</Text>
          <View className="mt-3 w-full gap-1.5">
            {rules.map((r) => (
              <Text key={r} className="text-center text-sm font-candy-medium text-candy-deep/80">
                • {r}
              </Text>
            ))}
          </View>
          <View className="mt-5 w-full">
            {busy ? (
              <ActivityIndicator color="#8B5CF6" />
            ) : free > 0 ? (
              <CandyButton variant="gold" title={`${startLabel} — FREE today`} icon="🎉" onPress={start} />
            ) : (
              <CandyButton variant="ad" title={ready ? `Watch ad to ${startLabel.toLowerCase()}` : 'Loading video…'} disabled={!ready} onPress={start} />
            )}
          </View>
          {free <= 0 && <Text className="mt-2 text-center text-xs font-candy-medium text-candy-deep/60">Free play used today — come back tomorrow, or watch a short video.</Text>}
        </Panel>
      </Animated.View>
    </Animated.View>
  );
}
