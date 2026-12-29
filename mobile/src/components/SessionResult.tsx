/**
 * The end of a practice run (Entraînement du jour, diagnostic, "3 de plus",
 * mistakes) and of any guest paper: the score, the run as a track, and one
 * fact per line.
 *
 *   ● Électricité        Maîtrisé       a chapter that just became mastered
 *   Optique         32 → 45 %          what moved (signed in)
 *   Optique              1/3           the weakest skills (guest, on this phone)
 *   Demain : Chimie  /  2 erreurs      the forward look
 *
 * "Voir la correction" works for everyone (a guest's is built on the phone
 * from the paper and the answers). Nothing answered never lands here: the
 * screen offers "Reprendre" instead of a blank 0/10. No wall, no explainer.
 */
import React, { useEffect } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, CircleCheck, ListChecks, UserPlus, RotateCcw, CalendarDays } from 'lucide-react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useTheme, fonts } from '../theme/theme';
import { BackLink, StatNumber, Label, TextLink, ActionBar, actionBarSpace, metaLine, MiniBar } from './bd';
import SubjectIcon from './ui/SubjectIcon';
import { IllustrationTile } from './illustrations';
import { useReduceMotion } from '../utils/motion';
import { finishBeats } from '../utils/sessionFinish';
import SessionTrack from './question/SessionTrack';
import { SkillDot } from './ui/SkillStatus';
import { skillStateLabel } from '../utils/skills';
import { subjectDisplayName } from '../utils/examUtils';
import { success as hapticSuccess } from '../utils/haptics';
import { useContentContainerStyle } from './ui/ContentContainer';
import type { SessionSummary } from '../utils/sessionSummary';
import { nothingAnswered } from '../utils/sessionEmpty';
import Icon from './ui/Icon';

type T = (fr: string, ht: string) => string;

export default function SessionResult({ session, title, guest, backLabel, isCreole, onBack, onFinish, onKeep, onMore, moreBusy, onReview, onRetake, t }: {
  session: SessionSummary;
  title: string;
  guest: boolean;
  backLabel: string;
  isCreole: boolean;
  onBack: () => void;
  onFinish: () => void;
  /** Guest: open sign-up. */
  onKeep: () => void;
  /** "3 de plus sur mes erreurs" (only when something was missed). */
  onMore?: () => void;
  moreBusy?: boolean;
  /** The correction: the stored paper (signed in) or the phone's copy (guest). */
  onReview?: () => void;
  /** Nothing answered: reopen the same paper. */
  onRetake: () => void;
  t: T;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const column = useContentContainerStyle('readable');
  const { correct, total, marks, moves, weak } = session;
  // R6 fields (W1, utils/sessionSummary), all optional: older route params
  // or a run with too little data simply show less.
  const mastered = Array.isArray(session.mastered) ? session.mastered.filter((m) => m && m.label) : [];
  const approx20 = typeof session.estimate20 === 'number' && Number.isFinite(session.estimate20) ? Math.round(session.estimate20) : null;
  const tomorrow = session.tomorrow ?? null;
  const empty = nothingAnswered(session);

  // A chapter just became Maîtrisé: one quiet line and a success haptic, no confetti.
  useEffect(() => { if (!empty && mastered.length) hapticSuccess(); }, [empty, mastered.length]);

  if (empty) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        <View style={{ paddingHorizontal: 20 }}>
          <BackLink label={backLabel} onPress={onBack} />
        </View>
        <View style={[{ paddingHorizontal: 20, paddingTop: 16 }, column]}>
          {title ? <Label size={15}>{title}</Label> : null}
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink, marginTop: 4 }}>
            {t('Aucune réponse', 'Pa gen repons')}
          </Text>
          <SessionTrack marks={marks} style={{ marginTop: 16 }} />
        </View>
        <ActionBar
          secondary={{ label: t('Retour', 'Retounen'), onPress: onFinish }}
          primary={{ label: t('Reprendre', 'Kontinye'), icon: RotateCcw, onPress: onRetake }}
        />
      </SafeAreaView>
    );
  }

  // One entrance, four beats (header, score+track, what moved, next step).
  const beats = finishBeats(reduce);
  const enter = (beat: number) => {
    const b = beats[beat];
    if (!b) return undefined;
    return beat === 0 ? FadeIn.duration(b.duration).delay(b.delay) : FadeInDown.duration(b.duration).delay(b.delay).withInitialValues({ transform: [{ translateY: 8 }] });
  };
  const masteredIds = new Set(mastered.map((m) => m.skillId));
  const valueText = (node: React.ReactNode) => (
    <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>{node}</Text>
  );
  const rows = [
    ...mastered.map((m) => ({
      key: `m:${m.skillId}`,
      label: m.label,
      a11y: `${m.label}, ${skillStateLabel('mastered', isCreole)}`,
      lead: <SkillDot state="mastered" /> as React.ReactNode,
      value: <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.azure }}>{skillStateLabel('mastered', isCreole)}</Text>,
    })),
    ...(guest
      ? weak.filter((w) => !masteredIds.has(w.skillId)).map((w) => ({
        key: w.skillId,
        label: w.label,
        a11y: `${w.label}, ${w.correct} ${t('sur', 'sou')} ${w.total}`,
        lead: <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.warnInk }} /> as React.ReactNode,
        value: valueText(<>{w.correct}<Text style={{ color: colors.faint }}>{`/${w.total}`}</Text></>),
      }))
      : moves.filter((m) => !masteredIds.has(m.skillId)).map((m) => ({
        key: m.skillId,
        label: m.label,
        a11y: m.from == null
          ? `${m.label}, ${m.to} %`
          : `${m.label}, ${t('de', 'soti')} ${m.from} ${t('à', 'rive')} ${m.to} %`,
        lead: null as React.ReactNode,
        value: (
          // Where the chapter now stands: the numbers over a 3pt line.
          <View style={{ alignItems: 'flex-end' }}>
            {valueText(<>{m.from != null ? <Text style={{ color: colors.faint }}>{`${m.from} → `}</Text> : null}{`${m.to} %`}</>)}
            <MiniBar value={m.to} width={56} style={{ marginTop: 5 }} />
          </View>
        ) as React.ReactNode,
      }))),
  ];

  // "Demain : Chimie  /  2 erreurs": tomorrow's plan item (its subject when
  // it has one) and the mistakes due by then. Nothing true to say: no line.
  const tomorrowWhat = !tomorrow ? null
    : tomorrow.subject ? subjectDisplayName(tomorrow.subject) || tomorrow.subject
      : tomorrow.kind === 'bacBlanc' ? t('Bac blanc', 'Bak blan')
        : tomorrow.kind === 'mock' ? t('Examen blanc', 'Egzamen blan')
          : tomorrow.kind === 'practice' ? t('Entraînement du jour', 'Antrènman jodi a')
            : tomorrow.kind === 'rest' ? t('Repos', 'Repo') : null;
  const tomorrowErr = tomorrow && tomorrow.reviews > 0
    ? t(`${tomorrow.reviews} erreur${tomorrow.reviews > 1 ? 's' : ''}`, `${tomorrow.reviews} erè`)
    : null;
  const tomorrowText = tomorrow && (tomorrowWhat || tomorrowErr)
    ? (tomorrowWhat
      ? metaLine(t(`Demain : ${tomorrowWhat}`, `Demen : ${tomorrowWhat}`), tomorrowErr)
      : t(`Demain : ${tomorrowErr}`, `Demen : ${tomorrowErr}`))
    : null;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 20 }}>
        <BackLink label={backLabel} onPress={onBack} />
      </View>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: actionBarSpace(insets.bottom) }, column]}
      >
        {/* Design pass 12-28: the finish moment. A check and the run's name,
            the score, the track, what moved, the next step: one short
            orchestrated entrance (opacity + 8pt rise), off under Reduce Motion. */}
        <Animated.View entering={enter(0)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Icon as={CircleCheck} color={colors.azure} size="md" />
          <Label size={15}>{title || t('Séance terminée', 'Seyans lan fini')}</Label>
        </Animated.View>
        {/* P3: half or better earns the 96pt "Terminé" drawing beside the score
            (a medal on 2/10 would read as fake praise). Same row, no card. */}
        <Animated.View entering={enter(1)} style={{ flexDirection: 'row', alignItems: 'center', marginTop: 8 }}>
        <View style={{ flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
          <StatNumber
            value={correct}
            unit={`/${total}`}
            size={44}
            accessibilityLabel={`${correct} ${t('sur', 'sou')} ${total}`}
          />
          {approx20 != null ? (
            <Text
              accessibilityLabel={t(`environ ${approx20} sur 20`, `anviwon ${approx20} sou 20`)}
              style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}
            >
              {`≈ ${approx20}/20`}
            </Text>
          ) : null}
        </View>
        {total > 0 && correct * 2 >= total ? <IllustrationTile name="done" size={96} /> : null}
        </Animated.View>
        <Animated.View entering={enter(1)}>
          <SessionTrack marks={marks} style={{ marginTop: 16 }} />
        </Animated.View>

        {rows.length ? (
          <Animated.View entering={enter(2)} style={{ marginTop: 32, gap: 4 }}>
            {rows.map((r) => (
              <View key={r.key} accessible accessibilityLabel={r.a11y} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 48 }}>
                {r.lead}
                <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }}>{r.label}</Text>
                {r.value}
              </View>
            ))}
          </Animated.View>
        ) : null}

        {/* The next step as a real row: the subject's icon in its accent
            (or the calendar), "Demain : Chimie", the mistakes due under it. */}
        {tomorrowText ? (
          <Animated.View entering={enter(3)} accessible accessibilityLabel={tomorrowText.replace(/\s+\/\s+/g, ', ')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56, marginTop: rows.length ? 16 : 32 }}>
            {tomorrow?.subject
              ? <SubjectIcon subject={tomorrow.subject} />
              : <Icon as={CalendarDays} color={colors.azure} size="md" />}
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }}>
                {tomorrowWhat ? t(`Demain : ${tomorrowWhat}`, `Demen : ${tomorrowWhat}`) : t('Demain', 'Demen')}
              </Text>
              {tomorrowErr ? (
                <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>
                  {t(`${tomorrowErr} à revoir`, `${tomorrowErr} pou revize`)}
                </Text>
              ) : null}
            </View>
          </Animated.View>
        ) : null}

        {onReview ? (
          <Animated.View entering={enter(3)} style={{ alignSelf: 'flex-start', marginTop: rows.length || tomorrowText ? 16 : 32 }}>
            <TextLink label={t('Voir la correction', 'Wè koreksyon an')} onPress={onReview} />
          </Animated.View>
        ) : null}
      </ScrollView>

      {guest ? (
        <ActionBar
          secondary={onMore ? {
            label: t('3 de plus sur mes erreurs', '3 lòt sou erè mwen'),
            icon: ListChecks,
            loading: moreBusy,
            onPress: onMore,
            accessibilityLabel: t('3 questions de plus sur mes erreurs', '3 lòt kesyon sou erè mwen'),
          } : { label: t('Plus tard', 'Pita'), onPress: onFinish }}
          primary={{ label: t('Garder mon résultat', 'Kenbe rezilta mwen'), icon: UserPlus, onPress: onKeep }}
        />
      ) : (
        <ActionBar
          secondary={onMore ? {
            label: t('3 de plus sur mes erreurs', '3 lòt sou erè mwen'),
            icon: ListChecks,
            loading: moreBusy,
            onPress: onMore,
            accessibilityLabel: t('3 questions de plus sur mes erreurs', '3 lòt kesyon sou erè mwen'),
          } : undefined}
          primary={{ label: t('Terminer', 'Fini'), icon: Check, onPress: onFinish }}
        />
      )}
    </SafeAreaView>
  );
}
