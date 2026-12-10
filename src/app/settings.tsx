import { isPrivacyOptionsRequired, showPrivacyOptions } from '@/ads';
import Constants from 'expo-constants';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Linking, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { playSfx } from '@/audio/sfx';
import { CandyButton, GameModal, Panel, ScreenBackground, TopBar } from '@/components/ui';
import { SettingKey, useGameStore } from '@/store/useGameStore';
import { colors, haptic } from '@/theme';

const PRIVACY_URL = 'https://example.com/sweet-burst/privacy';

const TOGGLES: { key: SettingKey; label: string; icon: string }[] = [
  { key: 'sound', label: 'Sound Effects', icon: '🔊' },
  { key: 'music', label: 'Music', icon: '🎵' },
  { key: 'haptics', label: 'Vibration', icon: '📳' },
];

export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  const settings = useGameStore((s) => s.settings);
  const playerName = useGameStore((s) => s.playerName);
  const deviceId = useGameStore((s) => s.deviceId);
  const [name, setName] = useState(playerName);
  const [confirmReset, setConfirmReset] = useState(false);
  const [saved, setSaved] = useState(false);

  const version = Constants.expoConfig?.version ?? '1.0.0';

  const saveName = () => {
    useGameStore.getState().setPlayerName(name);
    setName(useGameStore.getState().playerName);
    playSfx('coin');
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <ScreenBackground>
      <TopBar showBack title="Settings" showSettings={false} />
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: insets.bottom + 24, gap: 14 }} keyboardShouldPersistTaps="handled">
        <Panel>
          {TOGGLES.map((t, i) => (
            <View key={t.key} className={`flex-row items-center py-2.5 ${i > 0 ? 'border-t border-candy-lilac' : ''}`}>
              <Text style={{ fontSize: 24, width: 36 }}>{t.icon}</Text>
              <Text className="flex-1 text-base font-candy-black text-candy-deep">{t.label}</Text>
              <Switch
                value={settings[t.key]}
                onValueChange={(v) => {
                  useGameStore.getState().setSetting(t.key, v);
                  if (t.key === 'haptics' && v) haptic('medium');
                  if (t.key === 'sound' && v) playSfx('tap');
                }}
                trackColor={{ false: '#D4D4D8', true: colors.mint }}
                thumbColor="#FFFFFF"
              />
            </View>
          ))}
        </Panel>

        <Panel>
          <Text className="mb-2 text-xs font-candy-black uppercase tracking-wider text-candy-purple">Player name</Text>
          <View className="flex-row items-center gap-2">
            <TextInput
              value={name}
              onChangeText={setName}
              maxLength={20}
              placeholder="Your name"
              placeholderTextColor="#A1A1AA"
              autoCorrect={false}
              returnKeyType="done"
              onSubmitEditing={saveName}
              className="h-12 flex-1 rounded-2xl border-2 border-candy-lilac bg-white px-4 text-base font-candy-bold text-candy-deep"
            />
            <CandyButton small title={saved ? 'Saved!' : 'Save'} variant="secondary" onPress={saveName} disabled={!name.trim() || name.trim() === playerName} />
          </View>
          <Text className="mt-2 text-[11px] font-candy-medium text-candy-deep/50">Shown on the leaderboard.</Text>
        </Panel>

        <Panel>
          <CandyButton small title="Privacy Policy" variant="secondary" icon="🔒" onPress={() => Linking.openURL(PRIVACY_URL).catch(() => {})} />
          {isPrivacyOptionsRequired() ? (
            <>
              <View className="h-3" />
              <CandyButton small title="Ad Privacy Settings" variant="secondary" icon="🛡️" onPress={() => { showPrivacyOptions().catch(() => {}); }} />
            </>
          ) : null}
          <View className="h-3" />
          <CandyButton small title="Leaderboard" variant="secondary" icon="🏆" onPress={() => router.push('/leaderboard')} />
        </Panel>

        <Panel>
          <CandyButton small title="Reset Progress" variant="primary" icon="⚠️" onPress={() => setConfirmReset(true)} />
          <Text className="mt-3 text-center text-[11px] font-candy-medium text-candy-deep/50">
            Sweet Burst v{version}
            {'\n'}ID {deviceId.slice(0, 8)}
          </Text>
        </Panel>
      </ScrollView>

      <GameModal visible={confirmReset} title="Reset Progress?" onClose={() => setConfirmReset(false)}>
        <Text className="mb-5 text-center text-base font-candy-bold text-candy-deep">
          All levels, stars, coins and boosters will be lost. This cannot be undone.
        </Text>
        <View className="gap-3">
          <CandyButton
            title="Yes, reset"
            variant="primary"
            onPress={() => {
              useGameStore.getState().resetProgress();
              haptic('heavy');
              setConfirmReset(false);
              router.replace('/');
            }}
          />
          <CandyButton title="Cancel" variant="secondary" onPress={() => setConfirmReset(false)} />
        </View>
      </GameModal>
    </ScreenBackground>
  );
}
