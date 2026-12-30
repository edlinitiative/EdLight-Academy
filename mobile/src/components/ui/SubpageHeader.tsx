/**
 * SubpageHeader — THE header of every pushed screen (R6, 2026-12-29).
 * ---------------------------------------------------------------------------
 * One component for the whole app. It replaces the three near-copies that had
 * drifted apart (ui/SubpageHeader, exams/SubpageHeader, ArenaKit ArenaHeader);
 * those paths now re-export this file so old imports keep working.
 *
 * Shape (premium spacing pass, Ted R6 item 10):
 *   ┌───────────────────────────────────────────────┐
 *   │ ←  crumb 13 muted                    [a]  [b] │  bar, 6pt air above
 *   │ Title 22 SemiBold, tracking -0.4 (2 lines)    │  when a crumb is given
 *   │ subtitle 13 muted (2 lines)                   │
 *   └───────────────────────────────────────────────┘
 *   Without a crumb the title sits in the bar, beside the back arrow.
 *
 * Props
 *   title?     Compact title (22 / 28, 2 lines max — never ellipsed).
 *   crumb?     13pt muted line in the bar ("Arène / Duel"). When given, the
 *              title moves under the bar.
 *   sub? / subtitle?  13pt muted line under the title.
 *   onBack?    Default: navigation.goBack().
 *   back?      Default true. False on a root that cannot go back.
 *   backIcon?  'arrow' | 'close' ('close' for modals).
 *   backLabel? Accessibility label of the back button.
 *   right?     Icon buttons (HeaderIconButton); laid out 12pt apart.
 *   rule?      Hairline under the header (pair with useScrollRule()).
 *   inset?     Default true (pads the 20pt gutter). false when the parent
 *              already pads 20pt.
 *   children?  Extra content under the title block (filters, a meter…).
 *
 * The header does not handle the top safe area: place it inside a SafeAreaView
 * (edges top), as every screen already does.
 */
import React from 'react';
import {
  View, Text, Pressable, StyleSheet,
  type StyleProp, type ViewStyle, type NativeSyntheticEvent, type NativeScrollEvent,
} from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { ArrowLeft, X, type LucideIcon } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import AppIcon, { ICON_BUTTON } from './Icon';

const FALLBACK_NAV = React.createContext<any>(undefined);

export const SUBPAGE_GUTTER = 20;
export const SUBPAGE_TITLE = { size: 22, lineHeight: 28, tracking: -0.4 } as const;
/** Space between two right-side actions (each a 44pt target). */
export const SUBPAGE_ACTION_GAP = 12;

export function HeaderIconButton({ icon, onPress, accessibilityLabel, disabled, testID, color }: {
  icon: LucideIcon; onPress: () => void; accessibilityLabel: string; disabled?: boolean; testID?: string; color?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={{ width: ICON_BUTTON.hit, height: ICON_BUTTON.hit }}
    >
      {({ pressed }) => (
        // Static Pressable style (NativeWind drops function styles); feedback on the inner view.
        <View style={{
          flex: 1, alignItems: 'center', justifyContent: 'center',
          opacity: disabled ? ICON_BUTTON.disabledOpacity : pressed ? ICON_BUTTON.pressedOpacity : 1,
        }}>
          <AppIcon as={icon} color={color ?? colors.ink} size="md" />
        </View>
      )}
    </Pressable>
  );
}

/** Hairline-on-scroll: spread `scrollProps` on the ScrollView, pass `rule` to the header. */
export function useScrollRule(threshold = 4) {
  const [rule, setRule] = React.useState(false);
  const onScroll = React.useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = e.nativeEvent.contentOffset.y > threshold;
    setRule((prev) => (prev === next ? prev : next));
  }, [threshold]);
  return { rule, scrollProps: { onScroll, scrollEventThrottle: 16 } } as const;
}

export interface SubpageHeaderProps {
  title?: string | null;
  crumb?: string | null;
  sub?: string | null;
  subtitle?: string | null;
  onBack?: () => void;
  back?: boolean;
  backIcon?: 'arrow' | 'close';
  backLabel?: string;
  right?: React.ReactNode;
  rule?: boolean;
  inset?: boolean;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
  testID?: string;
}

export default function SubpageHeader({
  title, crumb, sub, subtitle, onBack, back = true, backIcon = 'arrow', backLabel, right,
  rule = false, inset = true, style, children, testID,
}: SubpageHeaderProps) {
  const { colors } = useTheme();
  // Context, not useNavigation: renders outside a navigator too (modals, tests).
  const navigation = React.useContext(NavigationContext ?? FALLBACK_NAV) as any;
  const ht = useStore((s: any) => s.language) === 'ht';
  const baseLabel = backIcon === 'close' ? (ht ? 'Fèmen' : 'Fermer') : (ht ? 'Retounen' : 'Retour');
  const label = backLabel ?? (crumb ? `${baseLabel}, ${crumb}` : baseLabel);
  const goBack = onBack ?? (() => { if (navigation?.canGoBack?.()) navigation.goBack(); });
  const line = sub ?? subtitle;
  const titleInBar = !!title && !crumb;
  const below = (!!title && !titleInBar) || !!line || !!children;

  // The 44pt back target's glyph lands on the 20pt gutter; so does the last action's.
  const pad = inset ? SUBPAGE_GUTTER : 0;

  // Flatten a fragment so the 12pt gap applies between the real buttons.
  const rightNodes = React.Children.toArray(
    React.isValidElement(right) && right.type === React.Fragment ? (right.props as any).children : right,
  ).filter(Boolean);

  return (
    <View
      testID={testID}
      style={[{
        backgroundColor: colors.bg,
        paddingTop: 6,
        paddingBottom: below ? 12 : 4,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: rule ? colors.border : 'transparent',
      }, style]}
    >
      <View style={{
        flexDirection: 'row', alignItems: 'center', minHeight: 50, gap: 4,
        // Negative margins (not padding): the glyphs, not the 44pt targets, sit on the gutter.
        marginLeft: pad - (back ? 12 : 0),
        marginRight: pad - (rightNodes.length ? 12 : 0),
      }}>
        {back ? (
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={4}
            style={{ width: ICON_BUTTON.hit, height: ICON_BUTTON.hit }}
          >
            {({ pressed }) => (
              <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', opacity: pressed ? ICON_BUTTON.pressedOpacity : 1, transform: [{ scale: pressed ? 0.94 : 1 }] }}>
                <AppIcon as={backIcon === 'close' ? X : ArrowLeft} color={colors.ink} size="lg" />
              </View>
            )}
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          {crumb ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
              {crumb}
            </Text>
          ) : titleInBar ? (
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: SUBPAGE_TITLE.tracking, color: colors.ink }}
            >
              {title}
            </Text>
          ) : null}
        </View>
        {rightNodes.length ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: SUBPAGE_ACTION_GAP }}>{rightNodes}</View>
        ) : null}
      </View>
      {below ? (
        <View style={{ paddingHorizontal: pad }}>
          {title && !titleInBar ? (
            <Text
              accessibilityRole="header"
              numberOfLines={2}
              maxFontSizeMultiplier={1.3}
              style={{ marginTop: 6, fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: SUBPAGE_TITLE.tracking, color: colors.ink }}
            >
              {title}
            </Text>
          ) : null}
          {line ? (
            <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={{ marginTop: 4, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{line}</Text>
          ) : null}
          {children}
        </View>
      ) : null}
    </View>
  );
}
