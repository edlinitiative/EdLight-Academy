import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet } from 'react-native';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withRepeat,
  withTiming,
  cancelAnimation,
  Easing,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { AlertCircle, Inbox, WifiOff } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, useColorScheme, typeScale, fonts } from '../theme/theme';
import { useReduceMotion } from '../utils/motion';
import LoadingSpinner from './ui/LoadingSpinner';
import Button from './ui/Button';
import { useOnline } from './journey/practice/useOnline';

/**
 * A single placeholder block for skeleton screens. A soft highlight sweeps
 * across it (premium "loading" feel); when the OS asks for reduced motion it
 * falls back to a calm static block. Decorative — hidden from screen readers so
 * the loading announcement lives on the container (see `ListSkeleton`).
 *
 * Signature is backward-compatible: `width` / `height` / `radius` / `style`
 * behave exactly as before; the sweep is automatic.
 */
export function Skeleton({
  width,
  height = 14,
  radius: blockRadius = 0,
  style,
}: {
  width?: number | string;
  height?: number;
  radius?: number;
  style?: object;
}) {
  const colors = useColors();
  const isDark = useColorScheme() === 'dark';
  const reduce = useReduceMotion();
  const [w, setW] = useState(0);
  const x = useSharedValue(-1);

  useEffect(() => {
    if (reduce || w === 0) return;
    x.value = -1;
    x.value = withRepeat(
      withTiming(1, { duration: 1150, easing: Easing.inOut(Easing.ease) }),
      -1,
      false,
    );
    return () => cancelAnimation(x);
  }, [reduce, w, x]);

  const sweep = useAnimatedStyle(() => ({ transform: [{ translateX: x.value * w }] }));
  const highlight = isDark ? 'rgba(255,255,255,0.09)' : 'rgba(255,255,255,0.72)';

  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      onLayout={(e) => setW(e.nativeEvent.layout.width)}
      style={[
        {
          width: (width as any) ?? '100%',
          height,
          borderRadius: blockRadius,
          backgroundColor: colors.surfaceAlt,
          overflow: 'hidden',
        },
        style,
      ]}
    >
      {!reduce && w > 0 ? (
        <Animated.View style={[StyleSheet.absoluteFill, sweep]}>
          <LinearGradient
            colors={['transparent', highlight, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ flex: 1 }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

/**
 * A list skeleton for browse/detail screens on slow connections. Boards: one
 * sheet of hairline rows (square thumb + two lines), the same shape as the
 * real `Sheet`/`Row` lists, so nothing jumps when content arrives. Optionally
 * a title block on top. Announces "Chargement…" while the blocks stay
 * decorative.
 */
export function ListSkeleton({
  rows = 5,
  showHeader = true,
  label,
}: {
  rows?: number;
  showHeader?: boolean;
  /** Custom loading announcement; defaults to the localized "Chargement…". */
  label?: string;
}) {
  const { language } = useStore();
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  return (
    <View
      style={{ flex: 1, paddingHorizontal: 16, paddingTop: 20, backgroundColor: colors.bg }}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? t('Chargement…', 'Ap chaje…')}
      accessibilityState={{ busy: true }}
      accessibilityLiveRegion="polite"
    >
      {showHeader && (
        <View style={{ gap: 8, marginBottom: 24 }}>
          <Skeleton width={200} height={26} />
          <Skeleton width={150} height={14} />
        </View>
      )}
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
        {Array.from({ length: rows }).map((_, i) => (
          <View
            key={i}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 14,
              paddingVertical: 14,
              borderBottomWidth: 1,
              borderBottomColor: colors.border,
            }}
          >
            <Skeleton width={72} height={40} />
            <View style={{ flex: 1, gap: 8 }}>
              <Skeleton width="70%" height={14} />
              <Skeleton width="40%" height={11} />
            </View>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * The icon above a state's title: a bare line glyph, no disc or tile behind it
 * (Boards: no decorative surfaces). Decorative, hidden from assistive tech.
 */
function Medallion({ children }: { tint?: string; children: React.ReactNode }) {
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {children}
    </View>
  );
}

export function LoadingState({ message }: { message?: string }) {
  const { language } = useStore();
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const label = message ?? t('Chargement…', 'Ap chaje…');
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
      <Text style={[typeScale.status, { color: colors.muted, textAlign: 'center' }]}>
        {label}
      </Text>
    </View>
  );
}

/**
 * The one error state. Always offers a way forward: `onRetry` (keeps the
 * student's place and refetches) and/or a secondary "way back"
 * (`secondaryLabel` + `onSecondary`, e.g. "Retour aux cours"). When the device
 * is offline it says so plainly (WifiOff + "Tu es hors ligne") instead of a
 * generic failure, because the fix is different: reconnect, not retry.
 */
export function ErrorState({
  message,
  onRetry,
  title,
  description,
  secondaryLabel,
  onSecondary,
  offline: offlineProp,
  offlineTitle,
  offlineDescription,
}: {
  message?: string;
  onRetry?: () => void;
  /** Optional heading; falls back to `message` then a localized default. */
  title?: string;
  /** Optional supportive line under the title. */
  description?: string;
  /** A way back / out ("Retour", "Voir les cours"). Ghost button under Retry. */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Force the offline variant; by default it follows NetInfo. */
  offline?: boolean;
  /** Screen-specific offline copy (e.g. what stays available offline). */
  offlineTitle?: string;
  offlineDescription?: string;
}) {
  const { language } = useStore();
  const colors = useColors();
  const online = useOnline();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const offline = offlineProp ?? online === false;
  const heading = offline
    ? offlineTitle ?? t('Tu es hors ligne', 'Ou pa sou entènèt')
    : title ?? message ?? t('Une erreur est survenue.', 'Gen yon erè ki rive.');
  const sub = offline
    ? offlineDescription ?? t('Reconnecte-toi, puis réessaie.', 'Rekonekte, epi eseye ankò.')
    : description ?? t('Vérifie ta connexion et réessaie.', 'Tcheke koneksyon ou epi eseye ankò.');
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 64, paddingHorizontal: 32, backgroundColor: colors.bg }}>
      <Medallion tint={colors.danger}>
        {offline
          ? <WifiOff color={colors.muted} size={30} strokeWidth={1.6} />
          : <AlertCircle color={colors.danger} size={30} strokeWidth={1.6} />}
      </Medallion>
      {/* The message is announced as it appears (an error replaces content the
          student was waiting for), heading + explanation read as one alert. */}
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        accessibilityLabel={sub ? `${heading}. ${sub}` : heading}
        style={{ alignItems: 'center' }}
      >
        <Text style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink, textAlign: 'center', marginTop: 14 }}>
          {heading}
        </Text>
        {sub ? (
          <Text style={[typeScale.instruction, { color: colors.muted, textAlign: 'center', marginTop: 8, maxWidth: 320 }]}>
            {sub}
          </Text>
        ) : null}
      </View>
      {onRetry || (secondaryLabel && onSecondary) ? (
        <View style={{ marginTop: 16, gap: 10, alignItems: 'center' }}>
          {onRetry ? (
            <Button
              label={t('Réessayer', 'Eseye ankò')}
              onPress={onRetry}
              accessibilityLabel={t('Réessayer', 'Eseye ankò')}
            />
          ) : null}
          {secondaryLabel && onSecondary ? (
            <Button
              label={secondaryLabel}
              onPress={onSecondary}
              variant={onRetry ? 'ghost' : 'primary'}
              accessibilityLabel={secondaryLabel}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/**
 * Error for ONE section inside a screen (a card, a board, a rail) — the rest
 * of the screen stays usable, so this must not take over the page the way
 * `ErrorState` does. Same contract: says what failed, offers Retry, switches
 * to an offline line when NetInfo reports no connection.
 */
export function InlineError({
  message,
  onRetry,
  offline: offlineProp,
}: {
  message?: string;
  onRetry?: () => void;
  offline?: boolean;
}) {
  const { language } = useStore();
  const colors = useColors();
  const online = useOnline();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const offline = offlineProp ?? online === false;
  const text = offline
    ? t('Hors ligne : reconnecte-toi pour charger cette section.', 'Ou pa sou entènèt : rekonekte pou chaje pati sa a.')
    : message ?? t('Cette section n’a pas pu être chargée.', 'Pati sa a pa t ka chaje.');
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 16 }}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={text}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }}
      >
        {offline
          ? <WifiOff color={colors.muted} size={18} />
          : <AlertCircle color={colors.danger} size={18} />}
        <Text style={[typeScale.status, { color: colors.muted, flexShrink: 1, textAlign: 'center' }]}>{text}</Text>
      </View>
      {onRetry ? (
        <Button
          label={t('Réessayer', 'Eseye ankò')}
          onPress={onRetry}
          variant="ghost"
          size="sm"
          accessibilityLabel={t('Réessayer', 'Eseye ankò')}
        />
      ) : null}
    </View>
  );
}

export function EmptyState({
  message,
  icon,
  ctaLabel,
  onCta,
  title,
  description,
  tone,
}: {
  message?: string;
  icon?: React.ReactNode;
  /** Optional action so an empty screen isn't a dead end. */
  ctaLabel?: string;
  onCta?: () => void;
  /** Optional heading; falls back to `message` then a localized default. */
  title?: string;
  /** Optional supportive line under the title (typeScale.body, muted). */
  description?: string;
  /** Accent tint for the medallion + default icon. Defaults to brand azure. */
  tone?: string;
}) {
  const { language } = useStore();
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const tint = tone ?? colors.azure;
  const heading = title ?? message ?? t("Rien ici pour l'instant.", 'Pa gen anyen la pou kounye a.');
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 64, paddingHorizontal: 32, backgroundColor: colors.bg }}>
      <Medallion tint={tint}>
        {icon ?? <Inbox color={tint} size={30} strokeWidth={1.6} />}
      </Medallion>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink, textAlign: 'center', marginTop: 14 }}>
        {heading}
      </Text>
      {description ? (
        <Text style={[typeScale.instruction, { color: colors.muted, textAlign: 'center', marginTop: 8, maxWidth: 320 }]}>
          {description}
        </Text>
      ) : null}
      {ctaLabel && onCta ? (
        <Button label={ctaLabel} onPress={onCta} accessibilityLabel={ctaLabel} style={{ marginTop: 16 }} />
      ) : null}
    </View>
  );
}
