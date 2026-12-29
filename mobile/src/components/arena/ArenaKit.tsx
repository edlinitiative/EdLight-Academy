/**
 * ArenaKit — the shared pieces every competition screen is built from, in the
 * Arène's night (theme/arenaTheme.ts).
 *
 *  - ArenaScreen      night background with the world art faded behind it
 *  - ArenaPanel       a card. No coloured edge stripes, ever: emphasis is a
 *                     wash, a badge or weight.
 *  - ArenaButton      flat coral primary (marine label) / quiet secondary
 *  - StatusPill       live · delayed · reconnecting · provisional · final ·
 *                     stale — the explicit labels the brief asks for
 *  - ArenaStateView   one full-screen state per failure (loading, unavailable,
 *                     denied, reconnecting) with its retry / return action
 */

import React from 'react';
import { ActivityIndicator, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { ArrowLeft, Check, CircleSlash, RefreshCw, ShieldAlert, WifiOff } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { arenaBoard as C, arenaType, arenaRadius, ARENA_TOUCH } from '../../theme/arenaTheme';
import { fonts, useColorScheme } from '../../theme/theme';
import type { Occasion } from './art/environment/ArenaWorld';
import type { EventStatus, LivePhase } from '../../utils/arenaViewState';
import useNightStatusBar from './useNightStatusBar';
import { statusLabelText, type StatusLabel } from '../../utils/arenaStatus';
import AppIcon from '../ui/Icon';
import { CORNER } from '../../theme/theme';

type T = (fr: string, ht: string) => string;

// ── Screen ──────────────────────────────────────────────────────────────────

export function ArenaScreen({
  children, occasion = 'everyday', world = true, edges = ['top'], style,
}: {
  children: React.ReactNode;
  occasion?: Occasion;
  /** Draw the venue art behind the content (faded so text stays readable). */
  world?: boolean;
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
}) {
  // Boards (2026-12-27): a white page that follows the app theme. The night
  // art no longer sits behind content: a screen shows it once, contained, as
  // a band (ArenaCity on the hub). `world` and `occasion` are kept so callers
  // compile; they no longer paint a backdrop.
  void world; void occasion;
  useNightStatusBar(false);
  useColorScheme();
  return (
    <View style={[{ flex: 1, backgroundColor: C.bg }, style]}>
      <SafeAreaView style={{ flex: 1 }} edges={edges}>{children}</SafeAreaView>
    </View>
  );
}

// ── Panel ───────────────────────────────────────────────────────────────────

/** Page gutter for every Arène pushed screen (sweep, Dec 29). */
export const ARENA_GUTTER = 20;

/**
 * The one pushed-screen header (sweep, Dec 29), the same shape as the
 * redesigned chapter page: a 44pt back arrow, a 13pt muted crumb on the same
 * row ("Arène / Salle d'attente"), an optional right slot, then an optional
 * compact 22pt title. No oversized PageTitle on subpages.
 */
export function ArenaHeader({
  onBack, backLabel, crumb, title, right, style,
}: {
  onBack?: () => void;
  backLabel: string;
  crumb?: string | null;
  title?: string | null;
  right?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ paddingBottom: title ? 8 : 0 }, style]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: ARENA_GUTTER - 12, gap: 4 }}>
        {onBack ? (
          <PressableScale
            onPress={onBack}
            pressedScale={0.94}
            accessibilityRole="button"
            accessibilityLabel={backLabel}
            hitSlop={4}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
          >
            <AppIcon as={ArrowLeft} color={C.ink} size="lg" />
          </PressableScale>
        ) : <View style={{ width: 12 }} />}
        <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: C.muted }}>
          {crumb ?? ''}
        </Text>
        {right}
      </View>
      {title ? (
        <Text
          accessibilityRole="header"
          numberOfLines={2}
          style={{ paddingHorizontal: ARENA_GUTTER, marginTop: 2, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: C.ink }}
        >
          {title}
        </Text>
      ) : null}
    </View>
  );
}

export function ArenaPanel({
  children, style, tone = 'plain', accessibilityLabel,
}: {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** `earned` = gold wash, only for a confirmed achievement. */
  tone?: 'plain' | 'raised' | 'earned' | 'signal' | 'warn';
  accessibilityLabel?: string;
}) {
  const bg = tone === 'earned' ? C.goldSoft
    : tone === 'signal' ? C.signalSoft
      : tone === 'warn' ? C.warnSoft
        : tone === 'raised' ? C.surfaceRaised : C.surface;
  return (
    <View
      accessible={!!accessibilityLabel}
      accessibilityLabel={accessibilityLabel}
      style={[{
        padding: 16, gap: 10, borderRadius: arenaRadius.card,
        backgroundColor: bg,
      }, style]}
    >
      {children}
    </View>
  );
}

// ── Buttons ─────────────────────────────────────────────────────────────────

export function ArenaButton({
  label, onPress, variant = 'primary', icon, disabled, busy, selected, accessibilityHint, style,
}: {
  label: string;
  onPress: () => void;
  /**
   * primary   the app's one square ink-blue button (azureFill, white label).
   * secondary an ink-blue TEXT action — no fill (round 5: no grey secondaries).
   * choice    an option in a set (answers, formats): the neutral filled tile.
   *           A secondary that passes `selected` is treated as a choice.
   */
  variant?: 'primary' | 'secondary' | 'choice';
  icon?: React.ReactNode;
  disabled?: boolean;
  busy?: boolean;
  /**
   * A choice in a set (an option, a format, an answer): announced as
   * selected and marked with a check, so the state is never colour alone.
   */
  selected?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const primary = variant === 'primary';
  const choice = variant === 'choice' || (variant === 'secondary' && selected !== undefined);
  const text = !primary && !choice;
  const off = !!disabled || !!busy;
  const fg = primary ? C.onCoral : text ? C.signal : C.ink;
  return (
    <PressableScale
      onPress={onPress}
      disabled={off}
      pressedScale={text ? 1 : 0.98}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{
        disabled: off,
        busy: !!busy,
        ...(selected === undefined ? null : { selected }),
      }}
      style={[{
        minHeight: ARENA_TOUCH,
        flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8,
        paddingHorizontal: 14, paddingVertical: 10,
        // Square, like every button in the app (round 5).
        borderRadius: CORNER,
        backgroundColor: primary ? C.coral : choice ? C.secondary : 'transparent',
        // Disabled primary: azureFill at 30% with its white label.
        opacity: off && !busy ? (primary ? 0.3 : 0.5) : 1,
      }, style, text ? { backgroundColor: 'transparent' } : null]}
    >
      {busy ? (
        <ActivityIndicator color={fg} size="small" />
      ) : selected ? (
        <AppIcon as={Check} color={fg} size="md" />
      ) : icon}
      {/* flexShrink: a long label (a 60-character tournament title, large
          text) wraps inside the button instead of pushing past its edge. */}
      <Text style={[arenaType.action, { color: fg, flexShrink: 1, textAlign: 'center' }]}>{label}</Text>
    </PressableScale>
  );
}

// ── Status labels ───────────────────────────────────────────────────────────

// The labels and the state → badge mapping are pure (utils/arenaStatus.ts);
// re-exported here so screens keep importing the kit.
export { statusLabelText, stateStatus, watchStatus } from '../../utils/arenaStatus';
export type { StatusLabel } from '../../utils/arenaStatus';

/** The dot colour for a badge. Gold only for the official result. */
export function statusTone(kind: StatusLabel): string {
  switch (kind) {
    case 'live': return C.live;
    case 'final': return C.gold;
    case 'reconnecting': case 'stale': case 'delayed': return C.warn;
    case 'provisional': case 'grading': case 'doors': return C.signal;
    case 'registration': return C.success;
    default: return C.muted;
  }
}

export function StatusPill({ kind, t, style }: { kind: StatusLabel; t: T; style?: StyleProp<ViewStyle> }) {
  const tone = statusTone(kind);
  const text = statusLabelText(kind, t);
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLabel={text}
      accessibilityLiveRegion={kind === 'reconnecting' ? 'polite' : 'none'}
      // A word in its colour after a dot — not a capsule (no pills).
      style={[{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start' }, style]}
    >
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: tone }} />
      <Text maxFontSizeMultiplier={1.5} style={[arenaType.status, { fontFamily: fonts.bold, color: C.inkSoft }]}>{text}</Text>
    </View>
  );
}

// ── Full-screen states ──────────────────────────────────────────────────────

/**
 * The explanation and the action for every state that is not the event
 * itself. Each failure says what happened and offers the one thing that can
 * help — never "nothing scheduled" for a connection that dropped.
 */
export function stateCopy(status: EventStatus | LivePhase, t: T): { title: string; body: string } | null {
  switch (status) {
    case 'unavailable':
      return {
        title: t('Cet événement n’est pas disponible', 'Evènman sa a pa disponib'),
        body: t(
          'Il a été retiré, annulé, ou le lien est incorrect. Les prochains événements sont dans l’Arène.',
          'Yo retire l, yo anile l, oswa lyen an pa bon. Pwochen evènman yo nan Arèn nan.',
        ),
      };
    case 'denied':
      return {
        title: t('Accès refusé', 'Aksè refize'),
        body: t(
          'Nous n’avons pas pu lire cet événement avec ton compte. Reconnecte-toi puis réessaie.',
          'Nou pa t ka li evènman sa a ak kont ou. Rekonekte epi eseye ankò.',
        ),
      };
    case 'reconnecting':
      return {
        title: t('Connexion perdue', 'Koneksyon an koupe'),
        body: t(
          'Nous essayons de nous reconnecter. Rien n’est perdu : les réponses déjà envoyées sont enregistrées par le serveur.',
          'N ap eseye rekonekte. Anyen pa pèdi : repons ou te deja voye yo anrejistre sou sèvè a.',
        ),
      };
    default:
      return null;
  }
}

export function ArenaStateView({
  status, t, onRetry, onReturn, returnLabel,
}: {
  status: EventStatus | LivePhase;
  t: T;
  onRetry?: () => void;
  onReturn?: () => void;
  returnLabel?: string;
}) {
  if (status === 'loading') {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 20 }}>
        <ActivityIndicator color={C.coral} />
        <Text style={[arenaType.status, { color: C.muted }]}>{t('Chargement…', 'N ap chaje…')}</Text>
      </View>
    );
  }
  const copy = stateCopy(status, t);
  if (!copy) return null;
  const Icon = status === 'denied' ? ShieldAlert : status === 'reconnecting' ? WifiOff : CircleSlash;
  return (
    <View
      style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20, gap: 12 }}
      accessibilityLiveRegion="polite"
    >
      <AppIcon as={Icon} color={status === 'reconnecting' ? C.warn : C.muted} size="xl" />
      <Text style={[arenaType.title, { color: C.ink, textAlign: 'center' }]}>{copy.title}</Text>
      <Text style={[arenaType.body, { color: C.muted, textAlign: 'center', maxWidth: 360 }]}>{copy.body}</Text>
      {status === 'reconnecting' ? <ActivityIndicator color={C.warn} style={{ marginTop: 4 }} /> : null}
      <View style={{ gap: 10, marginTop: 8, alignSelf: 'stretch', maxWidth: 360, width: '100%' }}>
        {onRetry && status !== 'unavailable' ? (
          <ArenaButton
            label={t('Réessayer', 'Eseye ankò')}
            onPress={onRetry}
            icon={<AppIcon as={RefreshCw} color={C.onCoral} size="sm" />}
          />
        ) : null}
        {onReturn ? (
          <ArenaButton
            label={returnLabel ?? t('Retour à l’Arène', 'Retounen nan Arèn nan')}
            onPress={onReturn}
            variant={status === 'unavailable' || !onRetry ? 'primary' : 'secondary'}
          />
        ) : null}
      </View>
    </View>
  );
}

/** A thin inline banner for "showing last-known data". */
export function StaleBanner({ t, onRetry }: { t: T; onRetry?: () => void }) {
  return (
    <View
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12,
        borderRadius: CORNER, backgroundColor: C.warnSoft,
      }}
    >
      <AppIcon as={WifiOff} color={C.warn} size="sm" />
      <Text style={[arenaType.status, { color: C.inkSoft, flex: 1 }]}>
        {t(
          'Reconnexion… ce que tu vois peut dater de quelques instants.',
          'N ap rekonekte… sa w wè a ka gen kèk segonn reta.',
        )}
      </Text>
      {onRetry ? (
        <PressableScale onPress={onRetry} accessibilityRole="button" hitSlop={10} pressedScale={0.96}>
          <Text style={[arenaType.status, { color: C.coral }]}>{t('Réessayer', 'Eseye ankò')}</Text>
        </PressableScale>
      ) : null}
    </View>
  );
}

export { C as arenaColors };
