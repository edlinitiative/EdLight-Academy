/**
 * The quiet connectivity bar (design pass 2026-12-28): a thin `surface` strip
 * under the status bar with a 14pt line icon and a 13pt muted label. No ink
 * band, no red, no slide-in banner drama: it is information, not an alarm.
 *
 *   [wifi-off] Hors ligne
 *
 * Presentational only. What to say comes from shared/syncStatus (the one
 * offline / reconnecting / synced message, web and app); components/
 * NetworkStatus feeds it from NetInfo and the write outbox.
 *
 * Motion: opacity fade, 200 ms; instant under Reduce Motion.
 */
import React, { useEffect, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WifiOff, RefreshCw, Check } from 'lucide-react-native';
import { useColors, fonts } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import type { SyncTone } from '../../../../shared/syncStatus';
import AppIcon from '../ui/Icon';

export const OFFLINE_BAR_FADE_MS = 200;

/** Which glyph a tone gets (pure, tested). */
export function offlineBarIcon(tone: SyncTone): 'offline' | 'sync' | 'done' {
  if (tone === 'offline') return 'offline';
  if (tone === 'synced') return 'done';
  return 'sync';
}

export default function OfflineBar({ message }: { message: { tone: SyncTone; text: string } | null }) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const opacity = useRef(new Animated.Value(message ? 1 : 0)).current;
  // Keep the last message on screen while fading out.
  const [shown, setShown] = useState(message);

  useEffect(() => {
    if (message) {
      setShown(message);
      Animated.timing(opacity, { toValue: 1, duration: reduce ? 0 : OFFLINE_BAR_FADE_MS, useNativeDriver: true }).start();
    } else {
      Animated.timing(opacity, { toValue: 0, duration: reduce ? 0 : OFFLINE_BAR_FADE_MS, useNativeDriver: true })
        .start(({ finished }) => { if (finished) setShown(null); });
    }
  }, [message, opacity, reduce]);

  if (!shown) return null;
  const kind = offlineBarIcon(shown.tone);
  const Icon = kind === 'offline' ? WifiOff : kind === 'done' ? Check : RefreshCw;
  // The check mark is the glyph; the trailing "✓" in the shared copy would say it twice.
  const text = shown.text.replace(/\s*✓\s*$/, '');

  return (
    <Animated.View
      pointerEvents="none"
      accessibilityLiveRegion="polite"
      accessibilityRole="text"
      accessibilityLabel={text}
      testID="offline-bar"
      style={{
        position: 'absolute', top: 0, left: 0, right: 0, zIndex: 999,
        // Sits mostly inside the status-bar band: it ends ~14pt under the safe
        // top, clear of every page title (which starts 12pt + leading below it).
        paddingTop: Math.max(4, insets.top - 6), paddingBottom: 4, paddingHorizontal: 16,
        backgroundColor: colors.surface,
        opacity,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
        <AppIcon as={Icon} color={colors.muted} size="xs" />
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 16, color: colors.muted }}>{text}</Text>
      </View>
    </Animated.View>
  );
}
