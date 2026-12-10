import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';

import { playSfx } from '@/audio/sfx';
import { gradients } from '@/theme';

export interface GameModalProps {
  visible: boolean;
  title: string;
  children?: React.ReactNode;
  onClose?: () => void;
}

/** Candy-framed popup with a springy pop-in. Tapping the backdrop or ✕ calls onClose (if provided). */
export function GameModal({ visible, title, children, onClose }: GameModalProps) {
  const scale = useSharedValue(0.6);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (visible) {
      scale.value = 0.6;
      opacity.value = 0;
      scale.value = withSpring(1, { damping: 11, stiffness: 180 });
      opacity.value = withTiming(1, { duration: 160 });
    }
  }, [visible, scale, opacity]);

  const cardStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }], opacity: opacity.value }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <Modal visible={visible} transparent animationType="none" statusBarTranslucent onRequestClose={onClose}>
      <View className="flex-1 items-center justify-center px-5">
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(30,10,60,0.6)' }, backdropStyle]}>
          <Pressable style={{ flex: 1 }} onPress={onClose} disabled={!onClose} />
        </Animated.View>

        <Animated.View style={[{ width: '100%', maxWidth: 420 }, cardStyle]}>
          <LinearGradient colors={gradients.frame} style={{ borderRadius: 30, padding: 5 }}>
            <View className="overflow-hidden rounded-[26px] bg-candy-cream">
              <LinearGradient colors={gradients.primary} style={{ paddingVertical: 14, paddingHorizontal: 48, alignItems: 'center' }}>
                <View pointerEvents="none" className="absolute left-3 right-3 top-1 h-5 rounded-full bg-white/25" />
                <Text
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  style={{
                    color: 'white',
                    fontSize: 26,
                    fontFamily: 'Fredoka_700Bold',
                    textShadowColor: 'rgba(120,0,60,0.6)',
                    textShadowOffset: { width: 0, height: 3 },
                    textShadowRadius: 0,
                  }}
                >
                  {title}
                </Text>
              </LinearGradient>
              <View className="p-5">{children}</View>
            </View>
          </LinearGradient>

          {onClose && (
            <Pressable
              accessibilityLabel="Close"
              onPress={() => {
                playSfx('tap');
                onClose();
              }}
              className="absolute -right-2 -top-2 h-11 w-11 items-center justify-center rounded-full border-[3px] border-white bg-candy-red"
              style={{ backgroundColor: '#FF4D6D' }}
              hitSlop={10}
            >
              <Text className="text-xl font-candy-black text-white">✕</Text>
            </Pressable>
          )}
        </Animated.View>
      </View>
    </Modal>
  );
}
