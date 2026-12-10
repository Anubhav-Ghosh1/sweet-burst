import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { Pressable, Text, View, ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { playSfx } from '@/audio/sfx';
import { gradients, haptic } from '@/theme';

export type CandyButtonVariant = 'primary' | 'secondary' | 'gold' | 'ad';

export interface CandyButtonProps {
  title: string;
  onPress?: () => void;
  variant?: CandyButtonVariant;
  icon?: React.ReactNode | string;
  disabled?: boolean;
  small?: boolean;
  style?: ViewStyle;
}

const SHADOW: Record<CandyButtonVariant | 'disabled', string> = {
  primary: '#A3195C',
  secondary: '#075985',
  gold: '#B45309',
  ad: '#166534',
  disabled: '#52525B',
};

const TEXT: Record<CandyButtonVariant, string> = {
  primary: '#FFFFFF',
  secondary: '#FFFFFF',
  gold: '#6B2E00',
  ad: '#FFFFFF',
};

export function CandyButton({ title, onPress, variant = 'primary', icon, disabled, small, style }: CandyButtonProps) {
  const scale = useSharedValue(1);
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const key = disabled ? 'disabled' : variant;
  const h = small ? 44 : 58;
  const radius = small ? 16 : 22;

  return (
    <Animated.View style={[anim, style]}>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={title}
        disabled={disabled}
        onPressIn={() => {
          scale.value = withSpring(0.92, { damping: 14, stiffness: 400 });
        }}
        onPressOut={() => {
          scale.value = withSpring(1, { damping: 8, stiffness: 300 });
        }}
        onPress={() => {
          haptic('light');
          playSfx('tap');
          onPress?.();
        }}
      >
        <View style={{ borderRadius: radius, backgroundColor: SHADOW[key], paddingBottom: 5 }}>
          <LinearGradient
            colors={gradients[key]}
            start={{ x: 0, y: 0 }}
            end={{ x: 0, y: 1 }}
            style={{
              height: h,
              borderRadius: radius,
              paddingHorizontal: small ? 14 : 22,
              alignItems: 'center',
              justifyContent: 'center',
              flexDirection: 'row',
              borderWidth: 2,
              borderColor: 'rgba(255,255,255,0.55)',
              overflow: 'hidden',
            }}
          >
            {/* gloss */}
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                top: 3,
                left: 8,
                right: 8,
                height: h * 0.38,
                borderRadius: radius,
                backgroundColor: 'rgba(255,255,255,0.35)',
              }}
            />
            {icon != null &&
              (typeof icon === 'string' ? <Text style={{ fontSize: small ? 16 : 20, marginRight: 8 }}>{icon}</Text> : <View style={{ marginRight: 8 }}>{icon}</View>)}
            <Text
              numberOfLines={1}
              style={{
                color: disabled ? '#F4F4F5' : TEXT[variant],
                fontSize: small ? 15 : 20,
                fontFamily: 'Fredoka_700Bold',
                letterSpacing: 0.5,
                textShadowColor: 'rgba(0,0,0,0.25)',
                textShadowOffset: { width: 0, height: 2 },
                textShadowRadius: variant === 'gold' ? 0 : 2,
              }}
            >
              {title}
            </Text>
          </LinearGradient>
        </View>
        {variant === 'ad' && (
          <View className="absolute -right-2 -top-2 rounded-full border-2 border-white bg-candy-deep px-1.5 py-0.5">
            <Text style={{ fontSize: small ? 11 : 13 }}>📺</Text>
          </View>
        )}
      </Pressable>
    </Animated.View>
  );
}
