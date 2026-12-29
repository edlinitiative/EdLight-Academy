/**
 * SectionTitle — the ONE section heading used on every tab root (Accueil,
 * Cours, Examens, Arène, Mon école). Plus Jakarta 600 17/22, ink, sentence
 * case, with an optional right-aligned text link ("Tout voir") in 15 medium
 * azure. The link's hit area is 48pt tall even though the row is not.
 *
 * Rhythm: marginTop 28, marginBottom 12 by default (24–28 section spacing).
 * Pass `first` for the first section under a header (marginTop 8), or `style`
 * to override. Callers pass translated strings.
 */

import React from 'react';
import { View, Text, StyleProp, ViewStyle } from 'react-native';
import PressableScale from './PressableScale';
import { useTheme } from '../../theme/theme';

export interface SectionTitleProps {
  title: string;
  /** A quiet muted word after the title ("NS IV"): context, not a second heading. 15 regular. */
  note?: string | null;
  /** Right link label, e.g. "Tout voir". Rendered only with `onAction`. */
  actionLabel?: string | null;
  onAction?: () => void;
  /** Accessibility label for the link when the visible label is generic. */
  actionAccessibilityLabel?: string;
  /** First section under a header: smaller top margin (8). */
  first?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

/** Exposed so lists can align custom rows to the heading. */
export const SECTION_TITLE = { size: 17, lineHeight: 22, top: 28, bottom: 12, linkSize: 15 } as const;

export default function SectionTitle({
  title,
  note,
  actionLabel,
  onAction,
  actionAccessibilityLabel,
  first,
  style,
  testID,
}: SectionTitleProps) {
  const { colors, fonts } = useTheme();
  return (
    <View
      testID={testID}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          marginTop: first ? 8 : SECTION_TITLE.top,
          marginBottom: SECTION_TITLE.bottom,
          minHeight: SECTION_TITLE.lineHeight,
        },
        style,
      ]}
    >
      <Text
        accessibilityRole="header"
        numberOfLines={2}
        maxFontSizeMultiplier={1.6}
        style={{
          flex: 1,
          flexShrink: 1,
          fontFamily: fonts.heading,
          fontSize: SECTION_TITLE.size,
          lineHeight: SECTION_TITLE.lineHeight,
          letterSpacing: -0.2,
          color: colors.ink,
        }}
      >
        {title}
        {note ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, letterSpacing: 0, color: colors.muted }}>{`  ${note}`}</Text>
        ) : null}
      </Text>
      {actionLabel && onAction ? (
        <PressableScale
          onPress={onAction}
          haptic={false}
          pressedScale={0.97}
          accessibilityRole="link"
          accessibilityLabel={actionAccessibilityLabel ?? actionLabel}
          // 22pt line + 13 above + 13 below = 48pt target without moving the row.
          hitSlop={{ top: 13, bottom: 13, left: 12, right: 12 }}
          style={{ justifyContent: 'center', minHeight: SECTION_TITLE.lineHeight }}
        >
          <Text
            maxFontSizeMultiplier={1.5}
            style={{ fontFamily: fonts.medium, fontSize: SECTION_TITLE.linkSize, lineHeight: 20, color: colors.azure }}
          >
            {actionLabel}
          </Text>
        </PressableScale>
      ) : null}
    </View>
  );
}
