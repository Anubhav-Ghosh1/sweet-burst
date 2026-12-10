import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { FlatList, LayoutChangeEvent, ListRenderItemInfo, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AdBanner, showInterstitial } from '@/ads';
import { playSfx } from '@/audio/sfx';
import { CHUNK_H, MapChunk, nodeYFromBottom } from '@/components/map/MapChunk';
import { episodeOf, TOTAL_EPISODES } from '@/components/map/episodeStyle';
import { PreLevelModal } from '@/components/map/PreLevelModal';
import { OutOfLivesModal, TopBar } from '@/components/ui';
import { getDailyStatus, useGameStore } from '@/store/useGameStore';
import { TOTAL_LEVELS } from '@/types/contracts';

const EPISODES = Array.from({ length: TOTAL_EPISODES }, (_, i) => i + 1);

function FloatingButton({ emoji, label, onPress, badge }: { emoji: string; label: string; onPress: () => void; badge?: boolean }) {
  return (
    <Pressable
      onPress={() => {
        playSfx('tap');
        onPress();
      }}
      accessibilityLabel={label}
      className="mb-3 items-center"
    >
      <View className="h-14 w-14 items-center justify-center rounded-full border-[3px] border-white bg-candy-purple" style={{ elevation: 6, shadowColor: '#000', shadowOpacity: 0.3, shadowRadius: 4, shadowOffset: { width: 0, height: 3 } }}>
        <Text style={{ fontSize: 26 }}>{emoji}</Text>
        {badge && <View className="absolute -right-0.5 -top-0.5 h-4 w-4 rounded-full border-2 border-white bg-candy-red" />}
      </View>
      <Text className="mt-0.5 text-[11px] font-candy-black text-white" style={{ textShadowColor: 'rgba(0,0,0,0.5)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 2 }}>
        {label}
      </Text>
    </Pressable>
  );
}

export default function MapScreen() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const unlockedLevel = useGameStore((s) => s.unlockedLevel);
  const stars = useGameStore((s) => s.stars);
  const lastDailyClaim = useGameStore((s) => s.lastDailyClaim);
  const dailyStreak = useGameStore((s) => s.dailyStreak);
  const dailyReady = getDailyStatus({ lastDailyClaim, dailyStreak }).canClaim;
  const lastSpinAt = useGameStore((s) => s.lastSpinAt);
  const spinReady = lastSpinAt == null || Date.now() - lastSpinAt > 24 * 60 * 60 * 1000;

  const [selectedLevel, setSelectedLevel] = useState<number | null>(null);
  const [outOfLives, setOutOfLives] = useState(false);
  const listRef = useRef<FlatList<number>>(null);
  const viewportH = useRef(0);
  const focusCount = useRef(0);

  const currentLevel = Math.min(unlockedLevel, TOTAL_LEVELS);
  const currentEp = episodeOf(currentLevel);

  const offsetForLevel = useCallback(
    (level: number) => Math.max(0, (episodeOf(level) - 1) * CHUNK_H + nodeYFromBottom(level) - viewportH.current * 0.45),
    [],
  );

  const scrollToCurrent = useCallback(
    (animated: boolean) => {
      listRef.current?.scrollToOffset({ offset: offsetForLevel(currentLevel), animated });
    },
    [currentLevel, offsetForLevel],
  );

  // Interstitial when coming back to the map (frequency-capped inside @/ads), and re-center on progress.
  useFocusEffect(
    useCallback(() => {
      focusCount.current += 1;
      if (focusCount.current > 1) {
        try {
          void Promise.resolve(showInterstitial('map_return')).catch(() => {});
        } catch {}
        setTimeout(() => scrollToCurrent(true), 350);
      }
    }, [scrollToCurrent]),
  );

  const onLayout = (e: LayoutChangeEvent) => {
    const first = viewportH.current === 0;
    viewportH.current = e.nativeEvent.layout.height;
    if (first) requestAnimationFrame(() => scrollToCurrent(false));
  };

  const onPressLevel = useCallback((level: number) => {
    playSfx('tap');
    setSelectedLevel(level);
  }, []);

  const extra = useMemo(() => ({ unlockedLevel, stars, width }), [unlockedLevel, stars, width]);

  const renderItem = useCallback(
    ({ item }: ListRenderItemInfo<number>) => (
      <MapChunk episode={item} width={width} unlockedLevel={unlockedLevel} stars={stars} onPressLevel={onPressLevel} />
    ),
    [width, unlockedLevel, stars, onPressLevel],
  );

  return (
    <View className="flex-1 bg-candy-deep">
      <FlatList
        ref={listRef}
        data={EPISODES}
        inverted
        keyExtractor={(ep) => String(ep)}
        renderItem={renderItem}
        extraData={extra}
        getItemLayout={(_, index) => ({ length: CHUNK_H, offset: CHUNK_H * index, index })}
        initialScrollIndex={Math.max(0, currentEp - 1)}
        initialNumToRender={2}
        maxToRenderPerBatch={2}
        windowSize={5}
        removeClippedSubviews
        showsVerticalScrollIndicator={false}
        onLayout={onLayout}
        contentContainerStyle={{ paddingTop: 0 }}
        ListFooterComponent={<View style={{ height: 140 }} />}
      />

      {/* overlay top bar */}
      <View pointerEvents="box-none" className="absolute left-0 right-0 top-0" style={{ backgroundColor: 'rgba(59,29,110,0.55)' }}>
        <TopBar showBack onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
      </View>

      {/* floating actions */}
      <View pointerEvents="box-none" className="absolute right-3" style={{ top: insets.top + 80 }}>
        <FloatingButton emoji="🎡" label="Spin" onPress={() => router.push('/minigames/spin')} badge={spinReady} />
        <FloatingButton emoji="🎮" label="Games" onPress={() => router.push('/minigames')} />
        <FloatingButton emoji="🛍️" label="Shop" onPress={() => router.push('/shop')} />
        <FloatingButton emoji="🎁" label="Daily" onPress={() => router.push('/daily')} badge={dailyReady} />
      </View>
      <View pointerEvents="box-none" className="absolute left-3" style={{ bottom: insets.bottom + 70 }}>
        <FloatingButton emoji="📍" label="Current" onPress={() => scrollToCurrent(true)} />
      </View>

      <View className="absolute bottom-0 left-0 right-0 items-center" style={{ paddingBottom: insets.bottom }}>
        <AdBanner />
      </View>

      <PreLevelModal
        level={selectedLevel}
        onClose={() => setSelectedLevel(null)}
        onOutOfLives={() => {
          setSelectedLevel(null);
          setTimeout(() => setOutOfLives(true), 250);
        }}
      />
      <OutOfLivesModal visible={outOfLives} onClose={() => setOutOfLives(false)} />
    </View>
  );
}
