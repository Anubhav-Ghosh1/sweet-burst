import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, type LayoutChangeEvent, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from 'expo-linear-gradient';
import { router, Stack, useLocalSearchParams } from 'expo-router';

import { AdBanner, setGameplayActive, showInterstitial, showRewarded } from '@/ads';
import { syncProgress } from '@/api/client';
import { GameBoard } from '@/components/game/Board';
import { BoosterBar } from '@/components/game/BoosterBar';
import { haptic, sfx } from '@/components/game/feedback';
import { GameHeader } from '@/components/game/GameHeader';
import {
  BoosterOfferModal,
  EXTRA_MOVES_PRICE,
  LevelFailedModal,
  NoLivesModal,
  OutOfMovesModal,
  PauseModal,
  WinModal,
} from '@/components/game/GameModals';
import { useBoardController } from '@/components/game/useBoardController';
import { createGame, generateLevel, getEpisodeTheme } from '@/engine';
import { hasUnlimitedLives, useGameStore } from '@/store/useGameStore';
import { BOOSTER_INFO, type BoosterId, type LevelConfig, TOTAL_LEVELS } from '@/types/contracts';

// Memoised so board animations (which re-render this screen every cascade step)
// don't also re-render hidden modals and the ad banner.
const MemoAdBanner = memo(AdBanner);
const MPauseModal = memo(PauseModal);
const MWinModal = memo(WinModal);
const MOutOfMovesModal = memo(OutOfMovesModal);
const MLevelFailedModal = memo(LevelFailedModal);
const MNoLivesModal = memo(NoLivesModal);
const MBoosterOfferModal = memo(BoosterOfferModal);
const DEFAULT_SETTINGS = { sound: true, music: true, haptics: true };

type Phase = 'playing' | 'paused' | 'won' | 'outOfMoves' | 'failed' | 'noLives';

function parseBoosters(raw: string | string[] | undefined): BoosterId[] {
  const s = Array.isArray(raw) ? raw.join(',') : raw ?? '';
  return s
    .split(',')
    .map((x) => x.trim())
    .filter((x): x is BoosterId => x in BOOSTER_INFO);
}

function outOfLives(): boolean {
  const s = useGameStore.getState();
  return s.lives <= 0 && !hasUnlimitedLives(s);
}

function goMap() {
  if (router.canGoBack()) router.back();
  else router.replace('/map');
}

export default function GameRoute() {
  const params = useLocalSearchParams<{ level: string; boosters?: string }>();
  const levelId = Math.min(TOTAL_LEVELS, Math.max(1, parseInt(String(params.level), 10) || 1));
  const startBoosters = useMemo(() => parseBoosters(params.boosters), [params.boosters]);
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false, gestureEnabled: false }} />
      <GameScreen key={levelId} levelId={levelId} startBoosters={startBoosters} />
    </GestureHandlerRootView>
  );
}

function GameScreen({ levelId, startBoosters }: { levelId: number; startBoosters: BoosterId[] }) {
  const insets = useSafeAreaInsets();
  const level = useMemo<LevelConfig>(() => generateLevel(levelId), [levelId]);
  const theme = useMemo(() => getEpisodeTheme(level.episode), [level.episode]);
  const initial = useMemo(() => createGame(level, { startBoosters }), [level, startBoosters]);

  const [area, setArea] = useState({ w: 0, h: 0 });
  const rows = level.rows;
  const cols = level.cols;
  const size = area.w > 0 ? Math.floor(Math.min((area.w - 12) / cols, (area.h - 12) / rows)) : 0;

  const ctl = useBoardController(initial, size);
  const { game, setLocked, setArmed, giveMoves, reset, shuffleNow, gameRef } = ctl;

  const lives = useGameStore((s) => s.lives);
  const coins = useGameStore((s) => s.coins);
  const boosters = useGameStore((s) => s.boosters);
  const settings = useGameStore((s) => s.settings);

  const [phase, setPhase] = useState<Phase>(() => (outOfLives() ? 'noLives' : 'playing'));
  const [offer, setOffer] = useState<BoosterId | null>(null);
  const [working, setWorking] = useState(false);
  const [adMovesUsed, setAdMovesUsed] = useState(false);
  const [win, setWin] = useState({ coins: 0, doubled: false });
  const wonRef = useRef(false);

  // Tell the ad manager when a level is being actively played (no interstitials then).
  useEffect(() => {
    setGameplayActive(phase === 'playing');
    return () => setGameplayActive(false);
  }, [phase]);

  // Lock board input whenever a modal is up.
  useEffect(() => {
    setLocked(phase !== 'playing' || offer !== null);
  }, [phase, offer, setLocked]);

  // React to end-of-move status once animations finish.
  useEffect(() => {
    if (ctl.busy || phase !== 'playing') return;
    if (game.status === 'won' && !wonRef.current) {
      wonRef.current = true;
      const store = useGameStore.getState();
      const res = store.completeLevel(level.id, game.stars, game.score);
      setWin({ coins: res?.coinsEarned ?? 0, doubled: false });
      syncProgress();
      sfx('win');
      haptic('success');
      setTimeout(() => setPhase('won'), 450);
    } else if (game.status === 'lost') {
      sfx('lose');
      haptic('error');
      setTimeout(() => setPhase('outOfMoves'), 350);
    }
  }, [ctl.busy, game.status, game.stars, game.score, level.id, phase]);

  // Android hardware back opens pause.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setPhase((p) => (p === 'playing' ? 'paused' : p));
      return true;
    });
    return () => sub.remove();
  }, []);

  const onLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    setArea((a) => (a.w === width && a.h === height ? a : { w: width, h: height }));
  }, []);

  // ----- boosters --------------------------------------------------------
  const latest = useRef({ busy: ctl.busy, armed: ctl.armed, phase });
  useEffect(() => {
    latest.current = { busy: ctl.busy, armed: ctl.armed, phase };
  }, [ctl.busy, ctl.armed, phase]);

  const onBooster = useCallback(
    (id: BoosterId) => {
      const { busy, armed, phase } = latest.current;
      if (busy || phase !== 'playing') return;
      sfx('tap');
      const count = useGameStore.getState().boosters?.[id] ?? 0;
      if (count <= 0) {
        setArmed(null);
        setOffer(id);
        return;
      }
      if (id === 'hammer' || id === 'swapAny') {
        setArmed(armed === id ? null : id);
        return;
      }
      const take = useGameStore.getState()['useBooster'];
      if (!take(id)) return;
      if (id === 'shuffle') void shuffleNow();
      else if (id === 'plusFive') giveMoves(5);
    },
    [giveMoves, setArmed, shuffleNow],
  );

  const offerAd = useCallback(async () => {
    if (!offer) return;
    setWorking(true);
    try {
      const ok = await showRewarded('rewarded_booster');
      if (ok) {
        useGameStore.getState().addBooster(offer, 1);
        sfx('coin');
        setOffer(null);
      }
    } finally {
      setWorking(false);
    }
  }, [offer]);

  const offerBuy = useCallback(() => {
    if (!offer) return;
    const st = useGameStore.getState();
    if (st.spendCoins(BOOSTER_INFO[offer].price)) {
      st.addBooster(offer, 1);
      sfx('coin');
      setOffer(null);
    }
  }, [offer]);

  // ----- win ---------------------------------------------------------------
  const doubleCoins = useCallback(async () => {
    setWorking(true);
    try {
      const ok = await showRewarded('rewarded_double_coins');
      if (ok) {
        useGameStore.getState().addCoins(win.coins);
        sfx('coin');
        setWin((w) => ({ ...w, doubled: true }));
      }
    } finally {
      setWorking(false);
    }
  }, [win.coins]);

  const leaveWin = useCallback(async (next: boolean) => {
    setWorking(true);
    try {
      await showInterstitial('level_complete');
    } catch {
      // ad failures never block navigation
    }
    setWorking(false);
    if (next && levelId < TOTAL_LEVELS) router.replace(`/game/${levelId + 1}`);
    else goMap();
  }, [levelId]);

  // ----- lose --------------------------------------------------------------
  const resume = useCallback(() => setPhase('playing'), []);

  const extraMovesAd = useCallback(async () => {
    setWorking(true);
    try {
      const ok = await showRewarded('rewarded_extra_moves');
      if (ok) {
        setAdMovesUsed(true);
        giveMoves(5);
        setPhase('playing');
      }
    } finally {
      setWorking(false);
    }
  }, [giveMoves]);

  const extraMovesBuy = useCallback(() => {
    if (useGameStore.getState().spendCoins(EXTRA_MOVES_PRICE)) {
      giveMoves(5);
      setPhase('playing');
    }
  }, [giveMoves]);

  const giveUp = useCallback(async () => {
    setWorking(true);
    useGameStore.getState().loseLife();
    try {
      await showInterstitial('level_fail');
    } catch {
      // ignore
    }
    setWorking(false);
    setPhase('failed');
  }, []);

  const retry = useCallback(() => {
    if (outOfLives()) {
      setPhase('noLives');
      return;
    }
    wonRef.current = false;
    setAdMovesUsed(false);
    reset(createGame(level, {}));
    setPhase('playing');
  }, [reset, level]);

  // ----- pause / lives -------------------------------------------------------
  const toggleSetting = useCallback((k: 'sound' | 'music' | 'haptics', v: boolean) => {
    useGameStore.getState().setSetting(k, v);
  }, []);

  const quit = useCallback(() => {
    useGameStore.getState().loseLife();
    goMap();
  }, []);

  const watchForLife = useCallback(async () => {
    setWorking(true);
    try {
      const ok = await showRewarded('rewarded_life');
      if (ok) {
        useGameStore.getState().addLives(1);
        sfx('coin');
        if (gameRef.current.status !== 'playing') {
          wonRef.current = false;
          setAdMovesUsed(false);
          reset(createGame(level, {}));
        }
        setPhase('playing');
      }
    } finally {
      setWorking(false);
    }
  }, [gameRef, reset, level]);

  const onPause = useCallback(() => setPhase((p) => (p === 'playing' ? 'paused' : p)), []);
  const onWinNext = useCallback(() => void leaveWin(true), [leaveWin]);
  const onWinMap = useCallback(() => void leaveWin(false), [leaveWin]);
  const closeOffer = useCallback(() => setOffer(null), []);

  const armedHint =
    ctl.armed === 'hammer' ? 'Tap any candy to smash it!' : ctl.armed === 'swapAny' ? 'Swipe any two neighbours!' : null;

  return (
    <View style={styles.root}>
      <LinearGradient colors={theme.bg} style={StyleSheet.absoluteFill} />
      <BackgroundDots />
      <View style={{ paddingTop: insets.top + 4, flex: 1 }}>
        <GameHeader
          levelId={level.id}
          movesLeft={ctl.movesLeft}
          score={ctl.displayScore}
          thresholds={level.starThresholds}
          progress={game.progress}
          accent={theme.accent}
          onPause={onPause}
        />

        <View className="flex-1 items-center justify-center px-1 py-2" onLayout={onLayout}>
          {size > 0 ? (
            <GameBoard
              board={ctl.board}
              size={size}
              enter={ctl.enter}
              selected={ctl.selected}
              hint={ctl.hint}
              effects={ctl.effects}
              combo={ctl.combo}
              comboCount={ctl.comboCount}
              shakeX={ctl.shakeX}
              onTap={ctl.onTap}
              onSwipe={ctl.onSwipe}
            />
          ) : null}
          {ctl.banner || armedHint ? (
            <Animated.View entering={FadeIn} exiting={FadeOut} pointerEvents="none" style={styles.bannerWrap}>
              <View className="rounded-full bg-black/60 px-5 py-2">
                <Text className="text-base font-candy-black text-white">{ctl.banner ?? armedHint}</Text>
              </View>
            </Animated.View>
          ) : null}
        </View>

        <BoosterBar counts={boosters ?? {}} armed={ctl.armed} disabled={ctl.busy || phase !== 'playing'} onPress={onBooster} />
        <View style={{ height: 8 }} />
        <View style={{ paddingBottom: insets.bottom }} className="items-center">
          <MemoAdBanner placement="game" />
        </View>
      </View>

      <MPauseModal
        visible={phase === 'paused'}
        settings={settings ?? DEFAULT_SETTINGS}
        onToggle={toggleSetting}
        onResume={resume}
        onQuit={quit}
      />
      <MWinModal
        visible={phase === 'won'}
        stars={game.stars}
        score={game.score}
        coinsEarned={win.coins}
        doubled={win.doubled}
        working={working}
        onDouble={doubleCoins}
        onNext={onWinNext}
        onMap={onWinMap}
      />
      <MOutOfMovesModal
        visible={phase === 'outOfMoves'}
        progress={game.progress}
        adUsed={adMovesUsed}
        coins={coins}
        working={working}
        onAd={extraMovesAd}
        onBuy={extraMovesBuy}
        onGiveUp={giveUp}
      />
      <MLevelFailedModal visible={phase === 'failed'} lives={lives} onRetry={retry} onMap={goMap} />
      <MNoLivesModal visible={phase === 'noLives'} working={working} onWatch={watchForLife} onBack={goMap} />
      <MBoosterOfferModal
        booster={offer}
        coins={coins}
        working={working}
        onAd={offerAd}
        onBuy={offerBuy}
        onClose={closeOffer}
      />
    </View>
  );
}

/** Soft decorative bokeh dots behind the board. Static, rendered once. */
const BackgroundDots = memo(function BackgroundDots() {
  const dots = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => ({
        left: `${(i * 37) % 100}%` as const,
        top: `${(i * 53 + 11) % 100}%` as const,
        s: 20 + ((i * 29) % 60),
        o: 0.06 + ((i * 7) % 10) / 100,
      })),
    [],
  );
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {dots.map((d, i) => (
        <View
          key={i}
          style={{
            position: 'absolute',
            left: d.left,
            top: d.top,
            width: d.s,
            height: d.s,
            borderRadius: d.s / 2,
            backgroundColor: `rgba(255,255,255,${d.o})`,
          }}
        />
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#3B1D6E' },
  bannerWrap: { position: 'absolute', top: 12, left: 0, right: 0, alignItems: 'center' },
});
