import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AdBanner } from '@/ads';
import { fetchLeaderboard, fetchMyRank, isApiConfigured, syncProgress, type LeaderboardEntry, type MyRank } from '@/api/client';
import { CandyButton, Panel, TopBar } from '@/components/ui';
import { useGameStore } from '@/store/useGameStore';
import { colors, gradients } from '@/theme';

type LoadState = 'loading' | 'ready' | 'offline';

const MEDALS = ['🥇', '🥈', '🥉'];
const PODIUM_COLORS: [string, string][] = [
  ['#FFE38A', '#F59E0B'],
  ['#E5E7EB', '#9CA3AF'],
  ['#FDBA74', '#C2410C'],
];
const PODIUM_HEIGHT = [118, 92, 76];

function initial(name: string) {
  return (name.trim()[0] ?? '?').toUpperCase();
}

function PodiumSpot({ entry, place }: { entry?: LeaderboardEntry; place: 0 | 1 | 2 }) {
  return (
    <Animated.View entering={FadeInUp.delay(120 * (place === 0 ? 1 : place === 1 ? 0 : 2)).springify()} style={styles.podiumCol}>
      {entry ? (
        <>
          {place === 0 && <Text style={styles.crown}>👑</Text>}
          <LinearGradient colors={PODIUM_COLORS[place]} style={[styles.avatar, place === 0 && styles.avatarBig, entry.isMe && styles.meRing]}>
            <Text style={[styles.avatarText, place === 0 && { fontSize: 30 }]}>{initial(entry.name)}</Text>
          </LinearGradient>
          <Text style={styles.podiumName} numberOfLines={1}>
            {entry.isMe ? 'You' : entry.name}
          </Text>
          <Text style={styles.podiumSub}>
            Lv {entry.unlockedLevel} · ⭐ {entry.totalStars}
          </Text>
        </>
      ) : (
        <View style={[styles.avatar, { backgroundColor: 'rgba(255,255,255,0.15)' }]} />
      )}
      <LinearGradient colors={PODIUM_COLORS[place]} style={[styles.podiumBlock, { height: PODIUM_HEIGHT[place] }]}>
        <Text style={styles.medal}>{MEDALS[place]}</Text>
        <Text style={styles.podiumRank}>{place + 1}</Text>
      </LinearGradient>
    </Animated.View>
  );
}

function Row({ item, index }: { item: LeaderboardEntry; index: number }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(index, 12) * 35)} style={[styles.row, item.isMe && styles.rowMe]}>
      <Text style={styles.rowRank}>{item.rank}</Text>
      <View style={styles.rowAvatar}>
        <Text style={styles.rowAvatarText}>{initial(item.name)}</Text>
      </View>
      <Text style={styles.rowName} numberOfLines={1}>
        {item.isMe ? `${item.name} (You)` : item.name}
      </Text>
      <View style={styles.rowStats}>
        <Text style={styles.rowLevel}>Lv {item.unlockedLevel}</Text>
        <Text style={styles.rowStars}>⭐ {item.totalStars}</Text>
      </View>
    </Animated.View>
  );
}

export default function LeaderboardScreen() {
  const playerName = useGameStore((s) => s.playerName);
  const unlockedLevel = useGameStore((s) => s.unlockedLevel);
  const [state, setState] = useState<LoadState>(isApiConfigured() ? 'loading' : 'offline');
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [total, setTotal] = useState(0);
  const [me, setMe] = useState<MyRank | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    if (!isApiConfigured()) {
      setState('offline');
      return;
    }
    const [board, rank] = await Promise.all([fetchLeaderboard(50), fetchMyRank()]);
    if (!board) {
      setState('offline');
      return;
    }
    setEntries(board.entries);
    setTotal(board.total);
    setMe(rank);
    setState('ready');
  }, []);

  useEffect(() => {
    syncProgress();
    void load();
  }, [load]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    await load();
    setRefreshing(false);
  }, [load]);

  const podium = entries.slice(0, 3);
  const rest = useMemo(() => entries.slice(3), [entries]);
  const meVisibleInList = entries.some((e) => e.isMe);

  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  return (
    <LinearGradient colors={gradients.night} style={styles.flex}>
      <View style={styles.flex}>
        <TopBar showBack title="Leaderboard" onBack={goBack} />

        {state === 'loading' ? (
          <View style={styles.center}>
            <ActivityIndicator size="large" color={colors.gold} />
            <Text style={styles.muted}>Fetching the sweetest players…</Text>
          </View>
        ) : state === 'offline' ? (
          <View style={styles.center}>
            <Panel style={styles.offlinePanel}>
              <Text style={styles.offlineEmoji}>📡</Text>
              <Text style={styles.offlineTitle}>Leaderboard offline</Text>
              <Text style={styles.offlineBody}>
                {isApiConfigured()
                  ? "We couldn't reach the server. Check your connection and try again — your progress is safe on this device."
                  : 'Online rankings are not set up for this build. Your progress is saved on this device.'}
              </Text>
              {isApiConfigured() && (
                <CandyButton
                  title="Retry"
                  icon="🔄"
                  onPress={() => {
                    setState('loading');
                    void load();
                  }}
                />
              )}
            </Panel>
          </View>
        ) : (
          <FlatList
            data={rest}
            keyExtractor={(item) => `${item.rank}-${item.name}`}
            renderItem={({ item, index }) => <Row item={item} index={index} />}
            contentContainerStyle={styles.listContent}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.gold} colors={[colors.pink]} />}
            ListHeaderComponent={
              <View>
                <View style={styles.podium}>
                  <PodiumSpot entry={podium[1]} place={1} />
                  <PodiumSpot entry={podium[0]} place={0} />
                  <PodiumSpot entry={podium[2]} place={2} />
                </View>
                <Text style={styles.totalText}>{total.toLocaleString()} players worldwide</Text>
              </View>
            }
            ListEmptyComponent={
              entries.length === 0 ? <Text style={[styles.muted, { textAlign: 'center' }]}>Be the first on the board — finish a level!</Text> : undefined
            }
          />
        )}

        {state === 'ready' && (
          <Animated.View entering={FadeInUp} style={styles.meBar}>
            <LinearGradient colors={gradients.primary} style={styles.meInner}>
              <Text style={styles.meRank}>{me ? `#${me.rank.toLocaleString()}` : '—'}</Text>
              <View style={styles.flex}>
                <Text style={styles.meName} numberOfLines={1}>
                  {me?.name ?? playerName} (You)
                </Text>
                <Text style={styles.meSub}>
                  {me
                    ? `Level ${me.unlockedLevel} · ⭐ ${me.totalStars}${meVisibleInList ? '' : ` · top ${Math.max(1, Math.ceil((me.rank / Math.max(1, me.total)) * 100))}%`}`
                    : `Level ${unlockedLevel} · not ranked yet — sync pending`}
                </Text>
              </View>
            </LinearGradient>
          </Animated.View>
        )}

        <SafeAreaView edges={['bottom']}>
          <AdBanner />
        </SafeAreaView>
      </View>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 12 },
  muted: { color: 'rgba(255,255,255,0.75)', fontSize: 15, fontFamily: 'Fredoka_500Medium', marginTop: 8 },
  offlinePanel: { alignItems: 'center', gap: 10, padding: 24, maxWidth: 360 },
  offlineEmoji: { fontSize: 48 },
  offlineTitle: { fontSize: 22, fontFamily: 'Fredoka_700Bold', color: colors.deep },
  offlineBody: { fontSize: 15, color: '#5B4B7A', textAlign: 'center', marginBottom: 8, lineHeight: 21 },
  listContent: { paddingHorizontal: 16, paddingBottom: 16 },
  podium: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'center', marginTop: 8, gap: 8 },
  podiumCol: { flex: 1, alignItems: 'center', maxWidth: 120 },
  crown: { fontSize: 26, marginBottom: -4 },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: colors.white,
    marginBottom: 6,
  },
  avatarBig: { width: 72, height: 72, borderRadius: 36 },
  avatarText: { fontSize: 24, fontFamily: 'Fredoka_700Bold', color: colors.deep },
  meRing: { borderColor: colors.mint },
  podiumName: { color: colors.white, fontFamily: 'Fredoka_700Bold', fontSize: 14, maxWidth: 110 },
  podiumSub: { color: 'rgba(255,255,255,0.8)', fontSize: 11, fontFamily: 'Fredoka_600SemiBold', marginBottom: 6 },
  podiumBlock: {
    width: '100%',
    borderTopLeftRadius: 14,
    borderTopRightRadius: 14,
    alignItems: 'center',
    paddingTop: 8,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.5)',
  },
  medal: { fontSize: 24 },
  podiumRank: { fontSize: 26, fontFamily: 'Fredoka_700Bold', color: 'rgba(0,0,0,0.35)' },
  totalText: { textAlign: 'center', color: 'rgba(255,255,255,0.7)', fontFamily: 'Fredoka_600SemiBold', marginVertical: 12 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderRadius: 16,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
    borderBottomWidth: 3,
    borderBottomColor: '#E9D5FF',
  },
  rowMe: { backgroundColor: '#DCFCE7', borderBottomColor: colors.mint },
  rowRank: { width: 40, fontSize: 16, fontFamily: 'Fredoka_700Bold', color: colors.purple },
  rowAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.pink,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 10,
  },
  rowAvatarText: { color: colors.white, fontFamily: 'Fredoka_700Bold' },
  rowName: { flex: 1, fontSize: 15, fontFamily: 'Fredoka_700Bold', color: colors.deep },
  rowStats: { alignItems: 'flex-end' },
  rowLevel: { fontSize: 13, fontFamily: 'Fredoka_700Bold', color: colors.deep },
  rowStars: { fontSize: 12, fontFamily: 'Fredoka_600SemiBold', color: '#B45309' },
  meBar: { paddingHorizontal: 12, paddingTop: 6 },
  meInner: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 18,
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.6)',
    gap: 12,
  },
  meRank: { fontSize: 22, fontFamily: 'Fredoka_700Bold', color: colors.white, minWidth: 56 },
  meName: { color: colors.white, fontFamily: 'Fredoka_700Bold', fontSize: 16 },
  meSub: { color: 'rgba(255,255,255,0.9)', fontFamily: 'Fredoka_600SemiBold', fontSize: 12 },
});
