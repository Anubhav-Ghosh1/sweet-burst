import '../../global.css';

import { Fredoka_400Regular, Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold, useFonts } from '@expo-google-fonts/fredoka';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { initAds } from '@/ads';
import { syncOnLaunch } from '@/api/client';
import { preloadSfx, setMusicEnabled } from '@/audio/sfx';
import { useGameStore, useHasHydrated } from '@/store/useGameStore';
import { colors } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const storeHydrated = useHasHydrated();
  const [fontsLoaded, fontError] = useFonts({ Fredoka_400Regular, Fredoka_500Medium, Fredoka_600SemiBold, Fredoka_700Bold });
  // Never block the app on a font failure: fall back to the system font.
  const hydrated = storeHydrated && (fontsLoaded || !!fontError);
  const musicOn = useGameStore((s) => s.settings.music);
  const booted = useRef(false);

  // One-time boot once the save is loaded.
  useEffect(() => {
    if (!hydrated || booted.current) return;
    booted.current = true;
    SplashScreen.hideAsync().catch(() => {});
    useGameStore.getState().refreshLives();
    preloadSfx();
    // Ad SDK init + cloud sync are heavy; run them after the home intro has played
    // so they don't stall the first animation frames.
    setTimeout(() => {
      initAds().catch(() => {});
      syncOnLaunch().catch(() => {});
    }, 2500);
  }, [hydrated]);

  // Music follows the setting, and pauses in background.
  useEffect(() => {
    if (!hydrated) return;
    setMusicEnabled(musicOn);
    const sub = AppState.addEventListener('change', (st) => {
      setMusicEnabled(st === 'active' && useGameStore.getState().settings.music);
      if (st === 'active') useGameStore.getState().refreshLives();
    });
    return () => sub.remove();
  }, [hydrated, musicOn]);

  // Life regeneration tick.
  useEffect(() => {
    const id = setInterval(() => useGameStore.getState().refreshLives(), 15_000);
    return () => clearInterval(id);
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <StatusBar style="light" />
        <View style={{ flex: 1, backgroundColor: colors.deep }}>
          {hydrated && (
            <Stack
              screenOptions={{
                headerShown: false,
                animation: 'slide_from_right',
                contentStyle: { backgroundColor: colors.deep },
                gestureEnabled: true,
              }}
            >
              <Stack.Screen name="index" options={{ animation: 'fade' }} />
              <Stack.Screen name="map" options={{ animation: 'fade' }} />
              <Stack.Screen name="settings" options={{ animation: 'slide_from_bottom' }} />
              <Stack.Screen name="daily" options={{ animation: 'slide_from_bottom' }} />
            </Stack>
          )}
        </View>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
