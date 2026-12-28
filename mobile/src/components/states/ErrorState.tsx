/**
 * Friendly error states (design pass 2026-12-28). They say what failed in one
 * line and always offer a way forward. Errors don't apologise and don't
 * explain the network: when NetInfo says the device is offline the copy says
 * so ("Tu es hors ligne"), because the fix is to reconnect, not to retry.
 *
 *  - ErrorState   replaces a screen's content: icon, one line, Réessayer
 *                 (primary), an optional way back (text button).
 *  - InlineError  one section failed, the rest of the screen works: one muted
 *                 line with its icon, Réessayer as a text button.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { AlertCircle, WifiOff } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useColors, fonts } from '../../theme/theme';
import Button from '../ui/Button';
import { useOnline } from '../journey/practice/useOnline';

/** The copy an error state shows, from facts only (pure, tested). */
export function errorCopy({ offline, lang, title, description, offlineTitle, offlineDescription }: {
  offline: boolean;
  lang: string;
  title?: string;
  description?: string;
  offlineTitle?: string;
  offlineDescription?: string;
}): { heading: string; sub: string | null } {
  const t = (fr: string, ht: string) => (lang === 'ht' ? ht : fr);
  if (offline) {
    return {
      heading: offlineTitle ?? t('Tu es hors ligne', 'Ou pa sou entènèt'),
      sub: offlineDescription ?? t('Reconnecte-toi, puis réessaie.', 'Rekonekte, epi eseye ankò.'),
    };
  }
  return {
    heading: title ?? t('Le chargement a échoué', 'Chajman an pa mache'),
    sub: description ?? null,
  };
}

export default function ErrorState({
  message,
  onRetry,
  title,
  description,
  secondaryLabel,
  onSecondary,
  offline: offlineProp,
  offlineTitle,
  offlineDescription,
  inline = false,
}: {
  /** Alias of `title`. */
  message?: string;
  onRetry?: () => void;
  title?: string;
  /** Optional second line. Prefer none. */
  description?: string;
  /** A way back / out ("Retour aux cours"). */
  secondaryLabel?: string;
  onSecondary?: () => void;
  /** Force the offline variant; by default it follows NetInfo. */
  offline?: boolean;
  offlineTitle?: string;
  offlineDescription?: string;
  /** Inside a list (no flex:1, smaller padding). */
  inline?: boolean;
}) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const online = useOnline();
  const offline = offlineProp ?? online === false;
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { heading, sub } = errorCopy({
    offline, lang: language, title: title ?? message, description, offlineTitle, offlineDescription,
  });
  return (
    <View
      style={[
        { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
        inline ? { paddingVertical: 32 } : { flex: 1, paddingVertical: 64, backgroundColor: colors.bg },
      ]}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {offline
          ? <WifiOff color={colors.muted} size={28} strokeWidth={1.75} />
          : <AlertCircle color={colors.dangerInk} size={28} strokeWidth={1.75} />}
      </View>
      {/* Announced as it appears: it replaces what the student was waiting for. */}
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="assertive"
        accessibilityLabel={sub ? `${heading}. ${sub}` : heading}
        style={{ alignItems: 'center' }}
      >
        <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: 'center', marginTop: 12, maxWidth: 300 }}>
          {heading}
        </Text>
        {sub ? (
          <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: 4, maxWidth: 300 }}>
            {sub}
          </Text>
        ) : null}
      </View>
      {onRetry || (secondaryLabel && onSecondary) ? (
        <View style={{ marginTop: 16, gap: 4, alignItems: 'center' }}>
          {onRetry ? (
            <Button
              label={t('Réessayer', 'Eseye ankò')}
              onPress={onRetry}
              size={inline ? 'sm' : 'md'}
              accessibilityLabel={t('Réessayer', 'Eseye ankò')}
            />
          ) : null}
          {secondaryLabel && onSecondary ? (
            <Button
              label={secondaryLabel}
              onPress={onSecondary}
              variant={onRetry ? 'ghost' : 'primary'}
              size="sm"
              accessibilityLabel={secondaryLabel}
            />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

/** One section failed; the rest of the screen stays usable. */
export function InlineError({ message, onRetry, offline: offlineProp }: {
  message?: string;
  onRetry?: () => void;
  offline?: boolean;
}) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const online = useOnline();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const offline = offlineProp ?? online === false;
  const text = offline
    ? t('Hors ligne', 'San entènèt')
    : message ?? t('Cette section n’a pas pu être chargée.', 'Pati sa a pa t ka chaje.');
  return (
    <View style={{ alignItems: 'center', gap: 4, paddingVertical: 16 }}>
      <View
        accessible
        accessibilityRole="alert"
        accessibilityLiveRegion="polite"
        accessibilityLabel={text}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 8 }}
      >
        {offline
          ? <WifiOff color={colors.muted} size={18} strokeWidth={1.75} />
          : <AlertCircle color={colors.dangerInk} size={18} strokeWidth={1.75} />}
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, flexShrink: 1, textAlign: 'center' }}>{text}</Text>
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
