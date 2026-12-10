import React from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ScreenBackground, TopBar } from '@/components/ui';

/** Common chrome for mini game screens: candy gradient + back/title bar. No banner here on purpose
 *  (fast-tap games + banners = accidental clicks → AdMob policy violation). */
export function MiniGameScreen({ title, children }: { title: string; children: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  return (
    <ScreenBackground>
      <TopBar showBack title={title} showSettings={false} />
      <View style={{ flex: 1, paddingBottom: insets.bottom + 8 }}>{children}</View>
    </ScreenBackground>
  );
}
