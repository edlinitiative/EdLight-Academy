/**
 * Shared state views. The kit lives in components/states (design pass
 * 2026-12-28): Skeleton, EmptyState, ErrorState, OfflineBar. This module keeps
 * the old import path working for every screen and adds LoadingState, the
 * spinner fallback for the few flows that have no content shape to skeleton
 * (a paper being assembled, a grade being computed).
 */
import React from 'react';
import { View, Text } from 'react-native';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import LoadingSpinner from './ui/LoadingSpinner';

export { Skeleton, SkeletonGroup, SkeletonRows, SkeletonGrid, SkeletonHeader, ListSkeleton } from './states/Skeleton';
export { default as EmptyState } from './states/EmptyState';
export { default as ErrorState, InlineError } from './states/ErrorState';
export { default as OfflineBar } from './states/OfflineBar';

export function LoadingState({ message }: { message?: string }) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const label = message ?? (language === 'ht' ? 'Ap chaje…' : 'Chargement…');
  return (
    <View
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 16, paddingVertical: 64, backgroundColor: colors.bg }}
      // One announcement for the whole state ("Chargement…, occupé") instead of
      // an unlabeled spinner followed by a separate text node.
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <LoadingSpinner color={colors.azure} />
      </View>
      <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center' }}>
        {label}
      </Text>
    </View>
  );
}
