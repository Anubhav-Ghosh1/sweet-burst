import { router } from 'expo-router';
import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef } from 'react';
import { Pressable, Text, View, ViewProps } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, Stop, LinearGradient as SvgGradient } from 'react-native-svg';

import { playSfx } from '@/audio/sfx';
import { useGameStore, useLives } from '@/store/useGameStore';
import { gradients } from '@/theme';

// ---------- Star ----------
const STAR_PATH =
  'M12 1.8l3.1 6.3 6.9 1-5 4.9 1.2 6.9L12 17.6l-6.2 3.3L7 14l-5-4.9 6.9-1z';

export function StarIcon({ size = 24, filled = true }: { size?: number; filled?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Defs>
        <SvgGradient id="starG" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#FFF3A3" />
          <Stop offset="0.5" stopColor="#FFC83D" />
          <Stop offset="1" stopColor="#F59E0B" />
        </SvgGradient>
      </Defs>
      <Path
        d={STAR_PATH}
        fill={filled ? 'url(#starG)' : 'rgba(60,20,90,0.35)'}
        stroke={filled ? '#B45309' : 'rgba(255,255,255,0.6)'}
        strokeWidth={1.4}
        strokeLinejoin="round"
      />
      {filled && <Path d="M9 7.5l1.5-2.6" stroke="#fff" strokeWidth={1.6} strokeLinecap="round" opacity={0.8} />}
    </Svg>
  );
}

export function StarRow({ stars, size = 22, max = 3 }: { stars: number; size?: number; max?: number }) {
  return (
    <View className="flex-row items-end justify-center">
      {Array.from({ length: max }, (_, i) => (
        <View key={i} style={{ marginHorizontal: 1, transform: [{ translateY: max === 3 && i === 1 ? -size * 0.18 : 0 }] }}>
          <StarIcon size={size} filled={i < stars} />
        </View>
      ))}
    </View>
  );
}

// ---------- Pills ----------
function Pill({ icon, text, onPlus, children }: { icon: string; text: string; onPlus?: () => void; children?: React.ReactNode }) {
  return (
    <View className="flex-row items-center rounded-full border-2 border-white/70 bg-candy-deep/80 py-1 pl-1 pr-2" style={{ minWidth: 92 }}>
      <View className="h-8 w-8 items-center justify-center rounded-full bg-white/20">
        <Text style={{ fontSize: 18 }}>{icon}</Text>
      </View>
      <View className="ml-1.5 flex-1">
        <Text className="text-base font-candy-black text-white" numberOfLines={1}>
          {text}
        </Text>
        {children}
      </View>
      {onPlus && (
        <Pressable
          hitSlop={8}
          onPress={() => {
            playSfx('tap');
            onPlus();
          }}
          className="ml-1 h-6 w-6 items-center justify-center rounded-full bg-candy-mint"
        >
          <Text className="text-base font-candy-black leading-5 text-white">+</Text>
        </Pressable>
      )}
    </View>
  );
}

export function CoinBadge({ onPlus }: { onPlus?: () => void }) {
  const coins = useGameStore((s) => s.coins);
  const scale = useSharedValue(1);
  const prev = useRef(coins);
  useEffect(() => {
    if (coins !== prev.current) {
      scale.value = withSequence(withSpring(1.18, { stiffness: 500 }), withSpring(1));
      prev.current = coins;
    }
  }, [coins, scale]);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View style={anim}>
      <Pill icon="🪙" text={coins.toLocaleString()} onPlus={onPlus} />
    </Animated.View>
  );
}

export function LivesBadge({ onPlus }: { onPlus?: () => void }) {
  const { lives, timerText, unlimited } = useLives();
  return (
    <Pill icon="❤️" text={unlimited ? '∞' : String(lives)} onPlus={onPlus}>
      <Text className="-mt-0.5 text-[10px] font-candy-bold text-candy-gold" numberOfLines={1}>
        {timerText}
      </Text>
    </Pill>
  );
}

// ---------- TopBar ----------
export interface TopBarProps {
  showBack?: boolean;
  title?: string;
  onBack?: () => void;
  showSettings?: boolean;
}

export function TopBar({ showBack, title, onBack, showSettings = true }: TopBarProps) {
  const insets = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: insets.top + 6 }} className="flex-row items-center px-3 pb-2">
      {showBack && (
        <RoundIconButton
          icon="‹"
          label="Back"
          onPress={() => (onBack ? onBack() : router.canGoBack() ? router.back() : router.replace('/'))}
        />
      )}
      <View className="flex-1 flex-row items-center justify-center gap-2 px-2">
        {title ? (
          <Text className="text-2xl font-candy-black text-white" style={{ textShadowColor: 'rgba(60,0,60,0.5)', textShadowOffset: { width: 0, height: 2 }, textShadowRadius: 0 }}>
            {title}
          </Text>
        ) : (
          <>
            <CoinBadge onPlus={() => router.push('/shop')} />
            <LivesBadge onPlus={() => router.push('/shop')} />
          </>
        )}
      </View>
      {showSettings ? <RoundIconButton icon="⚙️" label="Settings" onPress={() => router.push('/settings')} /> : showBack ? <View className="w-11" /> : null}
    </View>
  );
}

export function RoundIconButton({ icon, label, onPress, size = 44 }: { icon: string; label: string; onPress: () => void; size?: number }) {
  return (
    <Pressable
      accessibilityLabel={label}
      hitSlop={6}
      onPress={() => {
        playSfx('tap');
        onPress();
      }}
      style={{ width: size, height: size, borderRadius: size / 2 }}
      className="items-center justify-center border-2 border-white/80 bg-candy-deep/70"
    >
      <Text style={{ fontSize: icon.length === 1 ? size * 0.6 : size * 0.45, color: 'white', fontFamily: 'Fredoka_700Bold', lineHeight: size * 0.7 }}>{icon}</Text>
    </Pressable>
  );
}

// ---------- Panel ----------
export function Panel({ children, className, style, ...rest }: ViewProps & { className?: string }) {
  return (
    <View
      {...rest}
      style={[{ shadowColor: '#3B1D6E', shadowOpacity: 0.25, shadowRadius: 10, shadowOffset: { width: 0, height: 6 }, elevation: 6 }, style]}
      className={`rounded-3xl border-[3px] border-white bg-candy-cream p-4 ${className ?? ''}`}
    >
      {children}
    </View>
  );
}

/** Full-screen candy gradient background. */
export function ScreenBackground({ children, variant = 'screen' }: { children?: React.ReactNode; variant?: 'screen' | 'night' }) {
  return (
    <LinearGradient colors={gradients[variant]} style={{ flex: 1 }} start={{ x: 0.2, y: 0 }} end={{ x: 0.8, y: 1 }}>
      {children}
    </LinearGradient>
  );
}
