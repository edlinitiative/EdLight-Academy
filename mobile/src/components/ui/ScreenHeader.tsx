/**
 * ScreenHeader — the tab-root header from Ted's design pack (P4, 2026-12-28).
 * ---------------------------------------------------------------------------
 * One row: a large title on the left (or the "edlight." wordmark on Accueil),
 * optional icon buttons and the AvatarButton on the right; an optional muted
 * subtitle line below. It opens every tab root (Accueil, Cours, Arène,
 * Examens, Mon école). Profil is no longer a tab: the avatar opens it.
 *
 * Pack metrics (px → pt 1:1): page gutter 20, title 27 / heavy / -0.8
 * tracking (we use 28 for the type ramp; the ONE title size of every tab root), wordmark 27 / 800 / -1.7, subtitle
 * 12–13 muted, avatar 34 circle on the azure wash, right icons 20 line glyphs.
 *
 * Props
 *   title?       string     Large title ("Cours", "Arène"…). Ignored when `wordmark`.
 *   wordmark?    boolean    Show the "edlight." wordmark instead of a title (Accueil).
 *   subtitle?    string     One muted line under the row (13pt). Use "/" between details.
 *   actions?     HeaderAction[]  Icon buttons left of the avatar, in order.
 *                             { icon: LucideIcon, label: string (a11y), onPress, badge?: string | number }
 *   right?       ReactNode  Extra custom node placed before the avatar (e.g. a streak chip).
 *   showAvatar?  boolean    Default true. The avatar opens Profile.
 *   onAvatarPress?  () => void  Override; default navigates to the root 'Profile' route.
 *   children?    ReactNode  Rendered under the subtitle (e.g. a greeting block or search field).
 *   style?       ViewStyle  Outer container (default paddingHorizontal 20, paddingTop 8).
 *
 * The header does NOT handle the top safe area: put it inside the screen's
 * SafeAreaView (edges top) or ScrollView content, as the tab roots already do.
 *
 * AvatarButton (also exported) — 34pt circle: the student's photo, else their
 * chosen Arène face, else their initial on azureSoft (guest: a person glyph).
 * Pressing it opens the 'Profile' root stack screen.
 *
 * One rule on all five tab roots (P4-R2): signed in → the initial (or photo /
 * face); guest → the person glyph, which opens Profil (its GuestBar holds the
 * one "Se connecter"). No tab swaps the avatar for a text link.
 */
import React from 'react';
import { View, Text, Pressable, Image, type StyleProp, type ViewStyle } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { UserRound, type LucideIcon } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, fonts } from '../../theme/theme';
import { tapLight } from '../../utils/haptics';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import GeneratedFace from '../arena/art/avatars/Avatar';
import { cleanAvatar } from '../arena/art/avatars/avatarConfig';
import AppIcon, { ICON_BUTTON } from './Icon';

export const HEADER_GUTTER = 20;
export const AVATAR_BUTTON_SIZE = 34;

export interface HeaderAction {
  icon: LucideIcon;
  /** Accessibility label (FR/HT already resolved by the caller). */
  label: string;
  onPress: () => void;
  /** Small count/text after the glyph, like the pack's "🔥 7" streak. */
  badge?: string | number;
}

export interface ScreenHeaderProps {
  title?: string;
  wordmark?: boolean;
  subtitle?: string | null;
  actions?: HeaderAction[];
  right?: React.ReactNode;
  showAvatar?: boolean;
  onAvatarPress?: () => void;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Open Profil from anywhere inside the tree (tab roots and stack screens). */
export function useOpenProfile() {
  const navigation = useNavigation<any>();
  return React.useCallback(() => {
    tapLight();
    navigation.navigate('Profile');
  }, [navigation]);
}

/** The EdLight mark (the bulb) and name, top left on Accueil. */
export function Wordmark({ size = 20 }: { size?: number }) {
  const { colors, isDark } = useTheme();
  const mark = Math.round(size * 1.7);
  return (
    <View accessible accessibilityRole="header" accessibilityLabel="EdLight" style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
      <Image source={require('../../../assets/logo.png')} accessible={false} style={{ width: mark, height: mark, tintColor: isDark ? colors.ink : colors.azure }} />
      <Text numberOfLines={1} maxFontSizeMultiplier={1.2} style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: size, lineHeight: Math.round(size * 1.3), letterSpacing: -0.4, color: colors.ink }}>EdLight</Text>
    </View>
  );
}

export function AvatarButton({ size = AVATAR_BUTTON_SIZE, onPress }: { size?: number; onPress?: () => void }) {
  const { colors } = useTheme();
  const language = useStore((s: any) => s.language);
  const user = useStore((s: any) => s.user);
  const { avatar } = useMyAvatar();
  const openProfile = useOpenProfile();
  const [photoFailed, setPhotoFailed] = React.useState(false);

  // Signed in: the initial on every tab, from the name, else the e-mail (never the guest glyph).
  const name: string = String(user?.name || user?.displayName || user?.firstName || (user?.uid ? user?.email : '') || '').trim();
  const initial = name ? name[0].toLocaleUpperCase('fr-FR') : '';
  const rawPhoto: unknown = user?.picture || user?.photoURL;
  const chosen = cleanAvatar(avatar);
  const photo = !chosen && typeof rawPhoto === 'string' && /^https?:\/\//i.test(rawPhoto.trim()) ? rawPhoto.trim() : null;
  React.useEffect(() => setPhotoFailed(false), [photo]);

  let face: React.ReactNode;
  if (photo && !photoFailed) {
    face = <Image source={{ uri: photo }} style={{ width: size, height: size }} onError={() => setPhotoFailed(true)} />;
  } else if (chosen && user?.uid) {
    face = <GeneratedFace seed={user.uid} config={chosen} size={size} still framed={false} />;
  } else if (initial) {
    face = (
      <Text maxFontSizeMultiplier={1} style={{ fontFamily: fonts.headingBold, fontSize: Math.round(size * 0.44), color: colors.ink }}>
        {initial}
      </Text>
    );
  } else {
    face = <AppIcon as={UserRound} color={colors.ink} size={Math.round(size * 0.55)} />;
  }

  return (
    <Pressable
      onPress={onPress ?? openProfile}
      accessibilityRole="button"
      accessibilityLabel={language === 'ht' ? 'Pwofil' : 'Profil'}
      hitSlop={(44 - size) / 2 + 2}
      style={({ pressed }) => ({ opacity: pressed ? ICON_BUTTON.pressedOpacity : 1 })}
    >
      <View
        importantForAccessibility="no-hide-descendants"
        accessibilityElementsHidden
        style={{
          width: size, height: size, borderRadius: size / 2, overflow: 'hidden',
          backgroundColor: colors.azureSoft, alignItems: 'center', justifyContent: 'center',
        }}
      >
        {face}
      </View>
    </Pressable>
  );
}

function ActionButton({ action }: { action: HeaderAction }) {
  const { colors } = useTheme();
  const Icon = action.icon;
  return (
    <Pressable
      onPress={() => { tapLight(); action.onPress(); }}
      accessibilityRole="button"
      accessibilityLabel={action.badge != null ? `${action.label} ${action.badge}` : action.label}
      hitSlop={6}
      style={({ pressed }) => ({
        minWidth: 36, height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 3,
        opacity: pressed ? ICON_BUTTON.pressedOpacity : 1,
      })}
    >
      <AppIcon as={Icon} color={colors.ink} size="md" />
      {action.badge != null ? (
        <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>
          {action.badge}
        </Text>
      ) : null}
    </Pressable>
  );
}

export default function ScreenHeader({
  title, wordmark, subtitle, actions, right, showAvatar = true, onAvatarPress, children, style,
}: ScreenHeaderProps) {
  const { colors } = useTheme();
  return (
    <View style={[{ paddingHorizontal: HEADER_GUTTER, paddingTop: 8 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {wordmark ? <Wordmark /> : title ? (
            <Text
              accessibilityRole="header"
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
              style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.8, color: colors.ink }}
            >
              {title}
            </Text>
          ) : null}
        </View>
        {/* One cluster on every tab: secondary icons, then the avatar, always rightmost; 12pt apart. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          {actions?.map((a) => <ActionButton key={a.label} action={a} />)}
          {right}
          {showAvatar ? <AvatarButton onPress={onAvatarPress} /> : null}
        </View>
      </View>
      {subtitle ? (
        <Text numberOfLines={2} maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 2 }}>
          {subtitle}
        </Text>
      ) : null}
      {children}
    </View>
  );
}
