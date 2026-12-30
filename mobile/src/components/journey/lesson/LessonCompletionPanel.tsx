import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Check, CheckCircle2, CloudOff, AlertCircle } from 'lucide-react-native';
import PressableScale from '../../ui/PressableScale';
import { useTheme } from '../../../theme/theme';
import { tapLight } from '../../../utils/haptics';
import type { CompletionEntry } from './completionController';
import type { ChapterPractice } from './chapterPractice';
import Icon from '../../ui/Icon';

/**
 * The lesson's completion line (PRD LJ-05), Boards style: the lesson page's
 * one solid action is "Faire les exercices" (or "Leçon suivante") in the
 * title row, so completing the lesson is a QUIET action here, as on the web
 * (LessonCompleteAction). It shows exactly what the persistence layer can
 * prove:
 *
 *   idle       "Terminer la leçon" (text action)
 *   saving     "Enregistrement…" — disabled, no celebration
 *   slow       still saving after 8 s — said plainly, still no celebration
 *   queued     offline: pending until the connection is back
 *   failed     not saved — the same action retries
 *   confirmed  check + "Terminée" (plus "this device only" for a local save)
 *
 * A lesson already recorded as done on arrival goes straight to confirmed.
 *
 * `compact` (the lesson page): the whole thing is one 44pt check icon button
 * that sits at the end of the lesson's meta line — an open circle to finish,
 * a solid green check once confirmed, a spinner while saving. Only the states
 * that need words (offline queue, failure, device-only) add a short line
 * before the icon.
 * `practice`, `nextTitle` and `onPractice`/`onNext` stay in the contract for
 * callers; the screen renders those actions in its title row.
 */
export default function LessonCompletionPanel({
  entry, alreadyDone, isGuest, isCreole, stepLine, onComplete, compact = false,
}: {
  /** Icon-only, for the lesson meta line. */
  compact?: boolean;
  entry: CompletionEntry;
  alreadyDone: boolean;
  isGuest: boolean;
  isCreole: boolean;
  practice?: ChapterPractice;
  nextTitle?: string | null;
  isLast: boolean;
  /** "Pratiquée, réussis 100% des exercices" — where the ladder stands; optional. */
  stepLine?: string | null;
  onComplete: () => void;
  onPractice?: () => void;
  onNext?: () => void;
}) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const confirmed = alreadyDone || entry.status === 'confirmed';
  const pending = entry.status === 'saving' || entry.status === 'slow' || entry.status === 'queued';
  const small = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted } as const;

  if (compact) {
    const local = confirmed && (entry.outcome === 'local' || (alreadyDone && isGuest));
    const note = confirmed
      ? (local ? t('Sur cet appareil', 'Sou aparèy sa a') : null)
      : entry.status === 'queued' ? t('Hors ligne', 'San koneksyon')
        : entry.status === 'failed' ? t('Pas enregistré', 'Pa anrejistre')
          : entry.status === 'slow' ? t('Pas encore confirmé', 'Poko konfime')
            : null;
    const label = confirmed
      ? `${t('Leçon terminée', 'Leson fini')}${local ? `. ${t('Sur cet appareil seulement.', 'Sou aparèy sa a sèlman.')}` : ''}${stepLine ? `. ${stepLine}` : ''}`
      : entry.status === 'failed'
        ? t('Réessayer d’enregistrer', 'Eseye anrejistre ankò')
        : pending ? t('Enregistrement…', 'N ap anrejistre…') : t('Terminer la leçon', 'Fini leson an');
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
        {note ? (
          <Text accessibilityLiveRegion="polite" numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: entry.status === 'failed' ? colors.dangerInk : colors.muted }}>
            {note}
          </Text>
        ) : null}
        <PressableScale
          onPress={() => { if (!pending && !confirmed) { tapLight(); onComplete(); } }}
          disabled={pending || confirmed}
          disabledOpacity={1}
          haptic={false}
          pressedScale={0.94}
          accessibilityRole="button"
          accessibilityState={{ disabled: pending || confirmed, busy: pending, checked: confirmed }}
          accessibilityLabel={label}
          hitSlop={4}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginRight: -6 }}
        >
          {pending
            ? <ActivityIndicator size="small" color={colors.azure} />
            : confirmed
              // Done: the plain check in ink blue on a soft tint (no outlined circle).
              // Direction A: a round mark — filled ink blue once done, a soft tint to finish.
              ? <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.azureFill }}><Icon as={Check} color="#FFFFFF" size="sm" /></View>
              : entry.status === 'failed'
                ? <Icon as={AlertCircle} color={colors.dangerInk} size="lg" />
                // R7 (no outline-only marks): to finish = a filled soft tint, ink-blue check.
                : <View style={{ width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.azureSoft }}><Icon as={Check} color={colors.azure} size="sm" /></View>}
        </PressableScale>
      </View>
    );
  }

  if (!confirmed) {
    let status: { icon: React.ReactNode; text: string } | null = null;
    if (entry.status === 'slow') {
      status = {
        icon: <ActivityIndicator size="small" color={colors.muted} />,
        text: t('Pas encore confirmé.', 'Poko konfime.'),
      };
    } else if (entry.status === 'queued') {
      status = {
        icon: <Icon as={CloudOff} color={colors.warnInk} size="md" />,
        text: t('Hors ligne : en attente du réseau.', 'San koneksyon : n ap tann rezo a.'),
      };
    } else if (entry.status === 'failed') {
      status = {
        icon: <Icon as={AlertCircle} color={colors.dangerInk} size="md" />,
        text: entry.reason === 'offline'
          ? t('Pas enregistré : hors ligne.', 'Pa anrejistre : san koneksyon.')
          : t('Pas enregistré.', 'Pa anrejistre.'),
      };
    }
    const label = entry.status === 'failed'
      ? t('Réessayer d’enregistrer', 'Eseye anrejistre ankò')
      : pending
        ? t('Enregistrement…', 'N ap anrejistre…')
        : t('Terminer la leçon', 'Fini leson an');

    return (
      <View>
        <PressableScale
          onPress={() => { if (!pending) { tapLight(); onComplete(); } }}
          disabled={pending}
          haptic={false}
          pressedScale={0.98}
          accessibilityRole="button"
          accessibilityState={{ disabled: pending, busy: pending }}
          accessibilityLabel={label}
          style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', opacity: pending ? 0.7 : 1 }}
        >
          {entry.status === 'saving'
            ? <ActivityIndicator size="small" color={colors.azure} />
            : <Icon as={CheckCircle2} color={colors.azure} size="md" />}
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.azure }}>{label}</Text>
        </PressableScale>
        {status ? (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 2 }}>
            <View style={{ marginTop: 1 }}>{status.icon}</View>
            <Text style={[small, { color: colors.ink, flex: 1 }]}>{status.text}</Text>
          </View>
        ) : null}
      </View>
    );
  }

  // ── Confirmed: acknowledge in words; the next step is the title-row action ──
  const local = entry.outcome === 'local' || (alreadyDone && isGuest);
  // Only a device-local save needs a word: the check already says "done".
  const help = local ? t('Sur cet appareil seulement.', 'Sou aparèy sa a sèlman.') : null;

  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${t('Leçon terminée', 'Leson fini')}${help ? `. ${help}` : ''}${stepLine ? `. ${stepLine}` : ''}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
        <Icon as={Check} color={colors.successInk} size="md" />
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.successInk }}>{t('Terminée', 'Fini')}</Text>
      </View>
      {help ? <Text style={small}>{help}</Text> : null}
    </View>
  );
}
