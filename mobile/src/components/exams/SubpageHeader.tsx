/**
 * SubpageHeader — the header of a pushed screen in the Examens area (app-wide
 * style sweep, 2026-12-29). Same shape as the redesigned chapter page
 * (CourseDetailScreen's chapter bar): a 44pt back arrow, then a 13pt muted
 * crumb naming where the student came from, an optional right node; under it
 * an optional compact title (22, the pushed-screen size) and a 13pt muted line.
 * Replaces bd BackLink (17pt blue label) + PageTitle (28) on subpages, which
 * Ted found oversized.
 *
 *   crumb   string     "Examens", "Bac SMP / Mathématiques" — "/" separators.
 *   onBack  () => void
 *   title?  string     22 / 28 semibold, 2 lines max.
 *   sub?    string     13 / 18 muted, one line under the title.
 *   right?  ReactNode  Icon buttons on the bar's right edge.
 *
 * The header does not pad the top safe area; place it inside the screen's
 * SafeAreaView (edges top). Its own horizontal padding is the 20pt gutter, so
 * pass `inset={false}` when the parent already pads.
 */
import React from 'react';
import { View, Text, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import { ArrowLeft } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import AppIcon from '../ui/Icon';

export const SUBPAGE_GUTTER = 20;
export const SUBPAGE_TITLE = { size: 22, lineHeight: 28, tracking: -0.35 } as const;

export interface SubpageHeaderProps {
  crumb?: string | null;
  onBack: () => void;
  title?: string | null;
  sub?: string | null;
  right?: React.ReactNode;
  /** false when the parent already pads 20pt (ScrollView content). */
  inset?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

export default function SubpageHeader({ crumb, onBack, title, sub, right, inset = true, style, children }: SubpageHeaderProps) {
  const { colors } = useTheme();
  const isCreole = useStore((s) => s.language) === 'ht';
  const back = isCreole ? 'Retounen' : 'Retour';
  return (
    <View style={[inset ? { paddingHorizontal: SUBPAGE_GUTTER } : null, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, marginLeft: -12, gap: 2 }}>
        <Pressable
          onPress={onBack}
          accessibilityRole="button"
          accessibilityLabel={crumb ? `${back}, ${crumb}` : back}
          hitSlop={4}
          style={{ width: 44, height: 44 }}
        >
          {({ pressed }) => (
            // Static Pressable style (NativeWind drops function styles); press feedback on the inner view.
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.55 : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }}>
              <AppIcon as={ArrowLeft} color={colors.ink} size="lg" />
            </View>
          )}
        </Pressable>
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
          {crumb ?? ''}
        </Text>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -10 }}>{right}</View> : null}
      </View>
      {title ? (
        <Text accessibilityRole="header" numberOfLines={2} style={{ marginTop: 4, fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: SUBPAGE_TITLE.tracking, color: colors.ink }}>
          {title}
        </Text>
      ) : null}
      {sub ? (
        <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{sub}</Text>
      ) : null}
      {children}
    </View>
  );
}
