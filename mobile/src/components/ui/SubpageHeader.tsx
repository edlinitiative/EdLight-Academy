/**
 * SubpageHeader — the one header of a PUSHED screen (P4 sweep, 2026-12-29).
 * ---------------------------------------------------------------------------
 * Matches the redesigned chapter / lesson pages: a 44pt back arrow at the left
 * edge, then either a compact title (22, SemiBold) or a crumb (13 muted), and
 * optional icon actions on the right. No oversized page title on subpages.
 *
 * Props
 *   title?     string   Compact title (22). Ignored when `crumb` is given.
 *   crumb?     string   A muted 13pt crumb instead of a title ("Profil / Réglages").
 *   onBack?    () => void  Default: navigation.goBack(). Hidden when `back` is false.
 *   back?      boolean  Default true. False on a root that cannot go back.
 *   backIcon?  'arrow' | 'close'   'close' for modals (Recherche, Sandra).
 *   backLabel? string   Accessibility label of the back button (default Retour / Retounen).
 *   right?     ReactNode  Icon buttons (use HeaderIconButton) after the title.
 *   rule?      boolean  Hairline under the bar (pass true once content scrolls under it).
 *   style?     ViewStyle
 *
 * The header does not handle the top safe area: place it inside a SafeAreaView
 * (edges top), as the screens already do.
 */
import React from 'react';
import { View, Text, Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { NavigationContext } from '@react-navigation/native';
import { ArrowLeft, X, type LucideIcon } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import AppIcon, { ICON_BUTTON } from './Icon';

const FALLBACK_NAV = React.createContext<any>(undefined);

export const SUBPAGE_GUTTER = 20;
export const SUBPAGE_TITLE = { size: 22, lineHeight: 28 } as const;

export function HeaderIconButton({ icon, onPress, accessibilityLabel, disabled, testID }: {
  icon: LucideIcon; onPress: () => void; accessibilityLabel: string; disabled?: boolean; testID?: string;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({
        width: ICON_BUTTON.hit, height: ICON_BUTTON.hit, alignItems: 'center', justifyContent: 'center',
        opacity: disabled ? ICON_BUTTON.disabledOpacity : pressed ? ICON_BUTTON.pressedOpacity : 1,
      })}
    >
      <AppIcon as={icon} color={colors.ink} size="md" />
    </Pressable>
  );
}

export interface SubpageHeaderProps {
  title?: string;
  crumb?: string;
  onBack?: () => void;
  back?: boolean;
  backIcon?: 'arrow' | 'close';
  backLabel?: string;
  right?: React.ReactNode;
  rule?: boolean;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function SubpageHeader({
  title, crumb, onBack, back = true, backIcon = 'arrow', backLabel, right, rule = false, style, testID,
}: SubpageHeaderProps) {
  const { colors } = useTheme();
  // Context, not useNavigation: renders outside a navigator too (modals, tests).
  // (A test may mock the module without the context: fall back to an empty one.)
  const navigation = React.useContext(NavigationContext ?? FALLBACK_NAV) as any;
  const ht = useStore((s: any) => s.language) === 'ht';
  const label = backLabel ?? (backIcon === 'close' ? (ht ? 'Fèmen' : 'Fermer') : (ht ? 'Retounen' : 'Retour'));
  const goBack = onBack ?? (() => { if (navigation?.canGoBack?.()) navigation.goBack(); });
  return (
    <View
      testID={testID}
      style={[{
        backgroundColor: colors.bg,
        borderBottomWidth: StyleSheet.hairlineWidth,
        borderBottomColor: rule ? colors.border : 'transparent',
      }, style]}
    >
      <View style={{
        flexDirection: 'row', alignItems: 'center', minHeight: 52, gap: 4,
        // The 44pt back target's glyph lands on the 20pt gutter.
        paddingLeft: back ? SUBPAGE_GUTTER - 12 : SUBPAGE_GUTTER,
        paddingRight: right ? SUBPAGE_GUTTER - 12 : SUBPAGE_GUTTER,
      }}>
        {back ? (
          <Pressable
            onPress={goBack}
            accessibilityRole="button"
            accessibilityLabel={label}
            hitSlop={4}
            style={({ pressed }) => ({ width: ICON_BUTTON.hit, height: ICON_BUTTON.hit, alignItems: 'center', justifyContent: 'center', opacity: pressed ? ICON_BUTTON.pressedOpacity : 1 })}
          >
            <AppIcon as={backIcon === 'close' ? X : ArrowLeft} color={colors.ink} size="lg" />
          </Pressable>
        ) : null}
        <View style={{ flex: 1, minWidth: 0 }}>
          {crumb ? (
            <Text numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
              {crumb}
            </Text>
          ) : title ? (
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: fonts.heading, fontSize: SUBPAGE_TITLE.size, lineHeight: SUBPAGE_TITLE.lineHeight, letterSpacing: -0.35, color: colors.ink }}
            >
              {title}
            </Text>
          ) : null}
        </View>
        {right ? <View style={{ flexDirection: 'row', alignItems: 'center' }}>{right}</View> : null}
      </View>
    </View>
  );
}
