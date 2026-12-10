import React, { useEffect, useRef, useState } from 'react';

import { showRewarded, useRewardedReady } from '@/ads';

import { grantPrize, type Prize } from '../common';
import { PrizeModal } from './PrizeModal';

export interface ScoreResultProps {
  /** null = hidden */
  score: number | null;
  coinsPerPoint: number;
  maxCoins: number;
  onDone: () => void;
}

/** End-of-arcade popup: grants coins once, offers an OPT-IN rewarded video to double them. */
export function ScoreResult({ score, coinsPerPoint, maxCoins, onDone }: ScoreResultProps) {
  const ready = useRewardedReady();
  const [doubled, setDoubled] = useState(false);
  const [busy, setBusy] = useState(false);
  const granted = useRef<number | null>(null);
  const coins = score == null ? 0 : Math.min(maxCoins, Math.max(0, Math.round(score * coinsPerPoint)));

  useEffect(() => {
    if (score == null) {
      granted.current = null;
      setDoubled(false);
      return;
    }
    if (granted.current == null && coins > 0) {
      granted.current = coins;
      grantPrize({ kind: 'coins', amount: coins });
    }
  }, [score, coins]);

  const prize: Prize[] = coins > 0 ? [{ kind: 'coins', amount: doubled ? coins * 2 : coins }] : [];

  const double = async () => {
    if (busy || doubled || coins <= 0) return;
    setBusy(true);
    const ok = await showRewarded('rewarded_double_coins');
    setBusy(false);
    if (ok) {
      grantPrize({ kind: 'coins', amount: coins });
      setDoubled(true);
    }
  };

  return (
    <PrizeModal
      visible={score != null}
      title={coins > 0 ? `Score ${score}!` : 'Time’s up!'}
      prizes={prize}
      message={coins > 0 ? (doubled ? 'Doubled! 🎉' : undefined) : 'No points this time — try again!'}
      onCollect={onDone}
      secondary={
        coins > 0 && !doubled
          ? { title: busy ? 'Loading…' : ready ? 'Watch ad: double coins' : 'Loading video…', variant: 'ad', disabled: !ready || busy, onPress: double }
          : undefined
      }
    />
  );
}
