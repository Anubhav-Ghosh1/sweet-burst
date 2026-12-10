import React, { useState } from 'react';
import { Text, View } from 'react-native';

import { showRewarded } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { REFILL_LIVES_COST, useGameStore, useLives } from '@/store/useGameStore';
import { MAX_LIVES } from '@/types/contracts';

import { CandyButton } from './CandyButton';
import { GameModal } from './GameModal';

export function OutOfLivesModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const { lives, timerText } = useLives();
  const coins = useGameStore((s) => s.coins);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const watchAd = async () => {
    if (busy) return;
    setBusy(true);
    setMsg(null);
    try {
      const ok = await showRewarded('rewarded_life');
      if (ok) {
        useGameStore.getState().addLives(1);
        playSfx('coin');
        onClose();
      } else setMsg('Ad not available right now — try again soon.');
    } catch {
      setMsg('Ad not available right now — try again soon.');
    } finally {
      setBusy(false);
    }
  };

  const refill = () => {
    if (useGameStore.getState().spendCoins(REFILL_LIVES_COST)) {
      useGameStore.getState().addLives(MAX_LIVES);
      playSfx('coin');
      onClose();
    } else {
      playSfx('invalid');
      setMsg('Not enough coins!');
    }
  };

  return (
    <GameModal visible={visible} title="Out of Lives" onClose={onClose}>
      <View className="items-center">
        <Text style={{ fontSize: 64 }}>💔</Text>
        <Text className="mt-1 text-lg font-candy-black text-candy-deep">
          {lives}/{MAX_LIVES} lives
        </Text>
        <Text className="mb-4 text-sm font-candy-medium text-candy-deep/70">Next life in {timerText}</Text>
        <View className="w-full gap-3">
          <CandyButton title={busy ? 'Loading…' : 'Watch Ad: +1 Life'} variant="ad" icon="❤️" onPress={watchAd} disabled={busy} />
          <CandyButton
            title={`Refill all · ${REFILL_LIVES_COST} 🪙`}
            variant="gold"
            onPress={refill}
            disabled={coins < REFILL_LIVES_COST}
          />
          <CandyButton title="I'll wait" variant="secondary" small onPress={onClose} />
        </View>
        {msg && <Text className="mt-3 text-center text-sm font-candy-bold text-candy-red">{msg}</Text>}
      </View>
    </GameModal>
  );
}
