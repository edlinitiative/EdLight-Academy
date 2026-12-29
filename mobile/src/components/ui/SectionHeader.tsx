/**
 * SectionHeader — the web's section row: PJS 800 22 title, an optional grey
 * pill badge ("Tes matières [NS I]"), and an optional "Voir tout ›" action in
 * azureInk. Sentence case; the caller passes translated strings.
 */

import React from 'react';
import { View, Text, StyleProp, ViewStyle } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import PressableScale from './PressableScale';
import { useTheme } from '../../theme/theme';
import Icon from './Icon';

export interface SectionHeaderProps {
  title: string;
  /** Short pill next to the title, e.g. "NS I". */
  badge?: string | null;
  actionLabel?: string | null;
  onAction?: () => void;
  /** Override the default rhythm (marginTop 24, marginBottom 10). */
  style?: StyleProp<ViewStyle>;
}

export default function SectionHeader({ title, badge, actionLabel, onAction, style }: SectionHeaderProps) {
  const { colors, typeScale, fonts, radius } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'center', marginTop: 24, marginBottom: 10, gap: 10 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, flexShrink: 1 }}>
        <Text accessibilityRole="header" numberOfLines={2} style={[typeScale.section, { color: colors.ink, flexShrink: 1 }]}>
          {title}
        </Text>
        {badge ? (
          <View style={{ }}>
            <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.headingBold, fontSize: 13, lineHeight: 17, color: colors.ink }}>
              {badge}
            </Text>
          </View>
        ) : null}
      </View>
      {actionLabel && onAction ? (
        <PressableScale
          onPress={onAction}
          haptic={false}
          pressedScale={0.97}
          accessibilityRole="link"
          accessibilityLabel={actionLabel}
          hitSlop={{ top: 12, bottom: 12, left: 12, right: 8 }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 32 }}
        >
          <Text maxFontSizeMultiplier={1.5} style={[typeScale.bodyMd, { color: colors.azureInk }]}>{actionLabel}</Text>
          <Icon as={ChevronRight} color={colors.azureInk} size="sm" />
        </PressableScale>
      ) : null}
    </View>
  );
}
