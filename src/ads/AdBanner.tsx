import React, { useState } from 'react';
import { Platform, Text, View, useWindowDimensions, type StyleProp, type ViewStyle } from 'react-native';

import { AD_UNITS, REQUEST_OPTIONS } from './config';
import { getGMA } from './gma';
import { useAdsStatus } from './hooks';

export interface AdBannerProps {
  /** analytics / debugging label only */
  placement?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Anchored adaptive banner. Render it IN-FLOW (e.g. at the bottom of a screen, below all
 * buttons) — never absolutely positioned over interactive content.
 * Height is reserved up-front so the layout doesn't jump; collapses if the ad fails.
 */
export function AdBanner({ placement, style }: AdBannerProps) {
  const status = useAdsStatus();
  const { width } = useWindowDimensions();
  const [height, setHeight] = useState(width >= 728 ? 90 : 56);
  const [failed, setFailed] = useState(false);
  const g = getGMA();

  if (!g || status === 'unavailable' || failed) {
    if (__DEV__ && !failed && Platform.OS !== 'web' && !g) {
      return (
        <View style={[{ height, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.25)' }, style]}>
          <Text style={{ color: 'rgba(255,255,255,0.7)', fontSize: 11 }}>Ad banner placeholder ({placement ?? 'default'})</Text>
        </View>
      );
    }
    return null;
  }

  const { BannerAd, BannerAdSize } = g;
  return (
    <View
      accessibilityLabel="Advertisement"
      style={[{ height, width: '100%', alignItems: 'center', justifyContent: 'center', marginTop: 6, overflow: 'hidden' }, style]}
    >
      {status === 'ready' && (
        <BannerAd
          unitId={AD_UNITS.banner}
          size={BannerAdSize.ANCHORED_ADAPTIVE_BANNER}
          requestOptions={REQUEST_OPTIONS}
          onAdLoaded={(dim) => {
            if (dim?.height) setHeight(dim.height);
          }}
          onSizeChange={(dim) => {
            if (dim?.height) setHeight(dim.height);
          }}
          onAdFailedToLoad={(e) => {
            if (__DEV__) console.log('[ads] banner failed', placement, e?.message);
            setFailed(true);
          }}
        />
      )}
    </View>
  );
}
