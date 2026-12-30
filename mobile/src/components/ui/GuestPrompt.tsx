/**
 * GuestPrompt — the ONE sign-in ask a guest sees on a screen (R6, 2026-12-29).
 * Ted: the logged-out prompts looked odd, "Se connecter" everywhere. Learned
 * from Tikra: a guest browses freely; the account is asked for once, quietly,
 * where it matters (and in context when they tap something that needs it).
 *
 * A filled tonal row (no outline): the empty face, a short title and one
 * muted line, then the action. `variant`:
 *   'link'    an ink-blue text action (Accueil, where the screen's primary
 *             is something else),
 *   'button'  a compact filled button (Profil, where signing in IS the primary).
 */
import React from 'react';
import { View, Text, Pressable, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';

export interface GuestPromptProps {
  title?: string;
  line?: string;
  action?: string;
  variant?: 'link' | 'button';
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}

export default function GuestPrompt({ title, line, action, variant = 'link', onPress, style, testID }: GuestPromptProps) {
  const { colors } = useTheme();
  const language = useStore((s: any) => s.language);
  const setActiveTab = useStore((s: any) => s.setActiveTab);
  const toggleAuthModal = useStore((s: any) => s.toggleAuthModal);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const open = onPress ?? (() => { setActiveTab('signin'); toggleAuthModal(); });
  const head = title ?? t('Invité', 'Envite');
  const sub = line ?? t('Garde tes progrès.', 'Kenbe pwogrè ou.');
  const act = action ?? t('Se connecter', 'Konekte');
  return (
    <Pressable testID={testID} onPress={open} accessibilityRole="button" accessibilityLabel={`${head}. ${sub} ${act}`} style={style}>
      {({ pressed }) => (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: CORNER, backgroundColor: colors.surface, opacity: pressed && variant === 'link' ? 0.75 : 1 }}>
          {/* R7 (no outline-only glyphs, contrast): a tonal disc with a filled person. */}
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: colors.azureSoft, alignItems: 'center', justifyContent: 'center' }}>
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Circle cx={12} cy={8} r={4.2} fill={colors.azure} />
              <Path d="M3.8 20.2c.6-4 4-6.7 8.2-6.7s7.6 2.7 8.2 6.7c.1.5-.3.8-.8.8H4.6c-.5 0-.9-.3-.8-.8z" fill={colors.azure} />
            </Svg>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.15, color: colors.ink }}>{head}</Text>
            <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{sub}</Text>
          </View>
          {variant === 'button' ? (
            <View style={{ height: 40, paddingHorizontal: 16, borderRadius: CORNER, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.88 : 1 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, color: '#FFFFFF' }}>{act}</Text>
            </View>
          ) : (
            <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure }}>{act}</Text>
          )}
        </View>
      )}
    </Pressable>
  );
}
