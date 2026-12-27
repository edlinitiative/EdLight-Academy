import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Check, CheckCircle2, CloudOff, AlertCircle } from 'lucide-react-native';
import PressableScale from '../../ui/PressableScale';
import { useTheme } from '../../../theme/theme';
import { tapLight } from '../../../utils/haptics';
import { EVIDENCE } from '../../../utils/learningJourney';
import type { CompletionEntry } from './completionController';
import type { ChapterPractice } from './chapterPractice';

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
 *   confirmed  check + "Terminée" and the help line
 *
 * A lesson already recorded as done on arrival goes straight to confirmed.
 * `practice`, `nextTitle` and `onPractice`/`onNext` stay in the contract for
 * callers; the screen renders those actions in its title row.
 */
export default function LessonCompletionPanel({
  entry, alreadyDone, isGuest, isCreole, isLast, stepLine, onComplete,
}: {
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
  const small = { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted } as const;

  if (!confirmed) {
    let status: { icon: React.ReactNode; text: string } | null = null;
    if (entry.status === 'slow') {
      status = {
        icon: <ActivityIndicator size="small" color={colors.muted} />,
        text: t(
          "L'enregistrement prend plus de temps que prévu. Ta leçon n'est pas encore confirmée.",
          'Anrejistreman an pran plis tan pase sa nou te prevwa. Leson ou an poko konfime.',
        ),
      };
    } else if (entry.status === 'queued') {
      status = {
        icon: <CloudOff color={colors.warnInk} size={18} />,
        text: t(
          "Pas de connexion. L'enregistrement partira dès le retour du réseau — garde l'app ouverte.",
          'Pa gen koneksyon. Anrejistreman an ap pati depi rezo a tounen — kite aplikasyon an louvri.',
        ),
      };
    } else if (entry.status === 'failed') {
      status = {
        icon: <AlertCircle color={colors.dangerInk} size={18} />,
        text: entry.reason === 'offline'
          ? t('Pas enregistré : la connexion a été perdue. Réessaie quand tu es en ligne.', 'Pa anrejistre : koneksyon an koupe. Eseye ankò lè w sou entènèt.')
          : t("Pas enregistré. Ta leçon n'a pas été perdue : réessaie.", 'Pa anrejistre. Leson ou an pa pèdi : eseye ankò.'),
      };
    }
    const label = entry.status === 'failed'
      ? t("Réessayer d'enregistrer", 'Eseye anrejistre ankò')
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
            : <CheckCircle2 color={colors.azure} size={18} strokeWidth={2.2} />}
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.azure }}>{label}</Text>
        </PressableScale>
        {status ? (
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 2 }}>
            <View style={{ marginTop: 1 }}>{status.icon}</View>
            <Text style={[small, { color: colors.ink, flex: 1 }]}>{status.text}</Text>
          </View>
        ) : stepLine ? (
          <Text style={small}>{stepLine}</Text>
        ) : null}
      </View>
    );
  }

  // ── Confirmed: acknowledge in words; the next step is the title-row action ──
  const local = entry.outcome === 'local' || (alreadyDone && isGuest);
  const help = local
    ? t('Enregistrée sur cet appareil. Connecte-toi pour la garder partout.', 'Anrejistre sou aparèy sa a. Konekte w pou kenbe l toupatou.')
    : (isCreole ? EVIDENCE.completed.helpHt : EVIDENCE.completed.helpFr);

  return (
    <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${t('Leçon terminée', 'Leson fini')}. ${help}${stepLine ? `. ${stepLine}` : ''}`}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}>
        <Check color={colors.successInk} size={18} strokeWidth={2.6} />
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.successInk }}>{t('Terminée', 'Fini')}</Text>
      </View>
      <Text style={small}>{help}</Text>
      {stepLine ? <Text style={[small, { color: colors.ink, marginTop: 2 }]}>{stepLine}</Text> : null}
      {isLast ? (
        <Text style={[small, { marginTop: 6 }]}>
          {t('Dernière leçon du cours. Le test de chapitre confirme la maîtrise.', 'Dènye leson kou a. Tès chapit la konfime metriz la.')}
        </Text>
      ) : null}
    </View>
  );
}
