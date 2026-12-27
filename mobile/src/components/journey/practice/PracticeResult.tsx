/**
 * PracticeResult — the end of a session (LJ-09).
 *
 * Quiz: one score with its definition. Practice: no score (the mode has none),
 * only what happened. Both keep "sans réponse" and "non corrigée" apart from
 * wrong answers, say exactly what was saved (and only claim the account copy
 * once the server acknowledged it), offer ONE dominant next action from real
 * state, and let the student read every correction before leaving.
 */
import React, { useState } from 'react';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { Check, Clock, AlertCircle, Smartphone, ChevronDown, ChevronUp, ChevronLeft } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { Stats, Sheet, Fill, SectionHead, TextLink } from '../../bd';
import { usePq } from './bdPractice';
import Button from '../../ui/Button';
import { AnswerStatus, Correction } from './Answer';
import type { ExplainSurface } from '../../../../../shared/explainContext';
import { questionsLabel, type Tx } from './copy';
import {
  correctionCount, savedLineKind, sessionSlice, statusOf, tally,
  type LogEntry, type NextActionChoice, type NextActionKind, type ReviewConfirmState, type SessionItem, type SessionMode,
} from './session';

export interface ResultActions {
  onReview?: () => void;
  onNextLesson?: () => void;
  onReplay: () => void;
  onOtherChapter: () => void;
}

export default function PracticeResult({
  items, log, mode, stopped, t, title, context,
  signedIn, onSignIn, newErrors, confirm, onRecheck,
  next, nextLessonTitle, dueInScope, actions, onCorrectionsOpened, onClose, children, explainSurface,
}: {
  items: SessionItem[];
  log: Array<LogEntry | null>;
  mode: SessionMode;
  /** Left before the last question. */
  stopped: boolean;
  t: Tx;
  title: string;
  context?: string;
  signedIn: boolean;
  onSignIn: () => void;
  /** This session's misses that went to Révision. */
  newErrors: number;
  confirm: ReviewConfirmState;
  onRecheck: () => void;
  next: NextActionChoice;
  nextLessonTitle?: string;
  dueInScope: number;
  actions: ResultActions;
  onCorrectionsOpened?: (count: number) => void;
  /** Leave the result. Focus mode hides the tab bar, so without it the next actions are the only way out. */
  onClose?: () => void;
  children?: React.ReactNode;
  /** "Explique-moi" on each missed question (needs an ExplainProvider above). */
  explainSurface?: ExplainSurface;
}) {
  const { colors } = useTheme();
  const [open, setOpen] = useState(false);

  const slice = sessionSlice(items, log, mode);
  const shownItems = slice.items;
  const shownLog = slice.log;
  const seen = shownItems.length;
  const tl = tally(shownItems, shownLog);
  const corrections = correctionCount(tl);

  const verdict = mode === 'practice'
    ? ''
    : stopped && tl.unanswered > 0
      ? t(`Quiz arrêté avant la fin : ${questionsLabel(tl.unanswered, t)} sans réponse.`, `Kwiz la kanpe anvan fen : ${tl.unanswered} kesyon san repons.`)
      : tl.scored > 0 && tl.correct === tl.scored
        ? t('Tout juste.', 'Tout bon.')
        : tl.scored > 0 && tl.correct >= Math.ceil(tl.scored * 0.7)
          ? t('Solide. Revois les quelques questions ratées.', 'Solid. Revize kèk kesyon ou rate yo.')
          : t('Ce chapitre mérite une révision.', 'Chapit sa a merite yon revizyon.');

  const kind = savedLineKind(signedIn, newErrors, confirm);
  const savedIcon = kind === 'confirmed' ? Check : kind === 'pending' ? Clock : kind === 'unconfirmed' ? AlertCircle : Smartphone;
  const SavedIcon = savedIcon;
  const plural = newErrors > 1;
  const savedText = (() => {
    switch (kind) {
      case 'guest-none': return t('Aucune erreur à garder. Sans compte, rien ne quitte ce téléphone.', 'Pa gen erè pou kenbe. San kont, anyen pa kite telefòn sa a.');
      case 'guest-local': return t(`${plural ? `Tes ${newErrors} erreurs sont gardées` : 'Ton erreur est gardée'} sur ce téléphone, dans Révision. Sans compte, elles ne te suivent pas sur un autre appareil.`,
        `${plural ? `${newErrors} erè ou yo kenbe` : 'Erè ou a kenbe'} sou telefòn sa a, nan Revizyon. San kont, yo pa swiv ou sou yon lòt aparèy.`);
      case 'none': return t('Aucune nouvelle erreur à ajouter à ta Révision.', 'Pa gen nouvo erè pou ajoute nan Revizyon ou.');
      case 'pending': return t(`Ajout de ${plural ? `${newErrors} erreurs` : '1 erreur'} à ta Révision… pas encore confirmé.`, `N ap ajoute ${newErrors} erè nan Revizyon ou… poko konfime.`);
      case 'confirmed': return t(`${plural ? `${newErrors} questions ratées sont` : '1 question ratée est'} dans ta Révision, aussi dans ton compte.`,
        `${newErrors} kesyon ou rate nan Revizyon ou, nan kont ou tou.`);
      case 'unconfirmed': return t(`Pas encore confirmé : ${plural ? `tes ${newErrors} erreurs sont gardées` : 'ton erreur est gardée'} sur ce téléphone, mais pas encore dans ton compte. L’envoi reprendra au retour du réseau.`,
        `Poko konfime : ${plural ? `${newErrors} erè ou yo kenbe` : 'erè ou a kenbe'} sou telefòn sa a, men poko nan kont ou. L ap voye lè rezo a tounen.`);
      default: return '';
    }
  })();

  const labelFor = (k: NextActionKind): string => {
    switch (k) {
      case 'review': return dueInScope > 1
        ? t(`Réviser mes ${dueInScope} erreurs`, `Revize ${dueInScope} erè m yo`)
        : t('Réviser mon erreur', 'Revize erè m nan');
      case 'nextLesson': return t('Leçon suivante', 'Leson swivan');
      case 'replay': return mode === 'practice' ? t('Continuer l’entraînement', 'Kontinye pratik la') : t('Un autre quiz sur ce chapitre', 'Yon lòt kwiz sou chapit sa a');
      case 'otherChapter': return t('Choisir un autre chapitre', 'Chwazi yon lòt chapit');
      default: return '';
    }
  };
  const run = (k: NextActionKind) => {
    if (k === 'review') actions.onReview?.();
    else if (k === 'nextLesson') actions.onNextLesson?.();
    else if (k === 'replay') actions.onReplay();
    else actions.onOtherChapter();
  };

  const [openMiss, setOpenMiss] = useState<number | null>(null);
  const pct = tl.scored > 0 ? Math.round((tl.correct / tl.scored) * 100) : 0;
  // The wrong answers (and ungraded picks) the student should read, in order.
  const misses = shownItems
    .map((item, i) => ({ item, entry: shownLog[i], i, kind: statusOf(item, shownLog[i]) }))
    .filter((m) => m.kind === 'incorrect' || m.kind === 'partial');
  const headerTitle = title ? `${mode === 'quiz' ? t('Quiz', 'Kwiz') : t('Pratique', 'Pratik')} · ${title}` : '';

  const pq = usePq();
  const stats = [
    { label: t(tl.correct > 1 ? 'Correctes' : 'Correcte', 'Kòrèk'), value: String(tl.correct) },
    { label: t(tl.incorrect > 1 ? 'Ratées' : 'Ratée', 'Rate'), value: String(tl.incorrect) },
    ...(tl.unanswered > 0 ? [{ label: t('Sans réponse', 'San repons'), value: String(tl.unanswered) }] : []),
    ...(tl.ungraded > 0 ? [{ label: t('Non corrigées', 'Pa korije'), value: String(tl.ungraded) }] : []),
  ];
  const meta = { fontFamily: fonts.regular, fontSize: 14, lineHeight: 21, color: colors.muted } as const;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 6, paddingBottom: 28 }}>
        {onClose ? (
          <Pressable onPress={onClose} hitSlop={8} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 2, minHeight: 44, alignSelf: 'flex-start' }}>
            {({ pressed }) => (
              <>
                <ChevronLeft color={pressed ? colors.ink : colors.muted} size={18} />
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: pressed ? colors.ink : colors.muted }}>{t('Fermer', 'Fèmen')}</Text>
              </>
            )}
          </Pressable>
        ) : null}

        {/* Score (quiz) or what happened (practice) */}
        <View style={{ marginTop: 10 }}>
          {context ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 14, color: colors.faint, marginBottom: 4 }}>{context}</Text> : null}
          <Text accessibilityRole="header" numberOfLines={3} style={{ fontFamily: fonts.heading, fontSize: 24, lineHeight: 29, letterSpacing: -0.6, color: colors.ink }}>{headerTitle}</Text>
          {mode === 'quiz' ? (
            <>
              <Text
                accessibilityLabel={t(`${tl.correct} sur ${tl.scored} bonnes réponses`, `${tl.correct} sou ${tl.scored} bon repons`)}
                style={{ marginTop: 20, fontFamily: fonts.heading, fontSize: 44, lineHeight: 50, letterSpacing: -1.6, color: colors.ink, fontVariant: ['tabular-nums'] }}
              >
                {tl.correct}
                <Text style={{ fontSize: 22, letterSpacing: -0.4, color: colors.faint }}>{` / ${tl.scored}`}</Text>
              </Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, marginTop: 4 }}>
                {tl.scored > 0 ? t(`bonnes réponses · ${pct} %`, `bon repons · ${pct} %`) : t('aucune question notée', 'pa gen kesyon ki gen nòt')}
              </Text>
            </>
          ) : (
            <Text style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 25, letterSpacing: -0.3, color: colors.ink, marginTop: 16 }}>
              {t(`${questionsLabel(seen, t)} vue${seen > 1 ? 's' : ''}`, `${seen} kesyon ou wè`)}
              <Text style={{ fontFamily: fonts.medium, color: colors.muted }}>{t(' · l’entraînement libre n’a pas de score', ' · pratik lib pa gen nòt')}</Text>
            </Text>
          )}
          {verdict ? <Text style={{ fontFamily: fonts.medium, fontSize: 16, lineHeight: 22, color: colors.ink, marginTop: 12 }}>{verdict}</Text> : null}

          <Stats items={stats} style={{ marginTop: 22, flexWrap: 'wrap', rowGap: 12 }} />
          {tl.unanswered > 0 || tl.ungraded > 0 ? (
            <Text style={[meta, { marginTop: 12 }]}>
              {t('Les questions sans réponse ou non corrigées ne comptent pas comme des erreurs et ne vont pas dans Révision.',
                'Kesyon san repons oswa ki pa korije yo pa konte kòm erè e yo pa ale nan Revizyon.')}
            </Text>
          ) : null}

          {/* What was saved */}
          <View accessibilityLiveRegion="polite" style={{ flexDirection: 'row', gap: 8, alignItems: 'flex-start', marginTop: 16 }}>
            <SavedIcon color={kind === 'unconfirmed' ? pq.warn : kind === 'confirmed' ? pq.ok : colors.faint} size={16} style={{ marginTop: 3 }} />
            <View style={{ flex: 1, gap: 6 }}>
              <Text style={meta}>
                {mode === 'quiz' ? t('Ton score est gardé sur ce téléphone. ', 'Nòt ou kenbe sou telefòn sa a. ') : ''}
                {savedText}
              </Text>
              {kind === 'unconfirmed' ? <TextLink small label={t('Réessayer maintenant', 'Eseye ankò kounye a')} onPress={onRecheck} /> : null}
              {!signedIn && newErrors > 0 ? <TextLink small label={t('Connecte-toi', 'Konekte')} onPress={onSignIn} /> : null}
            </View>
          </View>
        </View>

        {next.caughtUp ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 20 }}>
            {t('Rien à réviser dans ce chapitre pour l’instant.', 'Pa gen anyen pou revize nan chapit sa a pou kounye a.')}
          </Text>
        ) : null}

        {next.primary === 'nextLesson' && nextLessonTitle ? (
          <Fill style={{ marginTop: 24 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{t('Leçon conseillée', 'Leson konseye')}</Text>
            <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, color: colors.ink, marginTop: 2 }}>{nextLessonTitle}</Text>
          </Fill>
        ) : null}

        {/* À revoir: every miss, each with its correction one tap away. */}
        {misses.length > 0 ? (
          <View style={{ marginTop: 32 }}>
            <SectionHead title={t(`À revoir · ${questionsLabel(misses.length, t)}`, `Pou revize · ${misses.length} kesyon`)} />
            <Sheet>
              {misses.map((m) => {
                const isOpen = openMiss === m.i;
                return (
                  <View key={`${m.item.id}-${m.i}`} style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}>
                    <Pressable
                      onPress={() => { const o = isOpen ? null : m.i; setOpenMiss(o); if (o != null) onCorrectionsOpened?.(1); }}
                      accessibilityRole="button"
                      accessibilityState={{ expanded: isOpen }}
                      accessibilityLabel={`${t(`Question ${m.i + 1}`, `Kesyon ${m.i + 1}`)}. ${m.item.question}. ${t('Voir la correction', 'Wè koreksyon an')}`}
                      style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 14, minHeight: 56 }}
                    >
                      <Text style={{ width: 26, fontFamily: fonts.heading, fontSize: 15, lineHeight: 21, color: colors.faint, fontVariant: ['tabular-nums'] }}>{m.i + 1}</Text>
                      <View style={{ flex: 1, gap: 4 }}>
                        <Text numberOfLines={isOpen ? 6 : 2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.ink }}>{m.item.question}</Text>
                        <AnswerStatus kind={m.kind} t={t} />
                      </View>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 2, paddingTop: 1 }}>
                        <Text style={{ fontFamily: fonts.bold, fontSize: 14, lineHeight: 20, color: colors.azure }}>
                          {isOpen ? t('Masquer', 'Kache') : t('Correction', 'Koreksyon')}
                        </Text>
                        {isOpen ? <ChevronUp color={colors.azure} size={16} /> : <ChevronDown color={colors.azure} size={16} />}
                      </View>
                    </Pressable>
                    {isOpen ? (
                      <View style={{ paddingLeft: 38, paddingBottom: 16 }}>
                        <Correction item={m.item} entry={m.entry} t={t} explainSurface={explainSurface} />
                      </View>
                    ) : null}
                  </View>
                );
              })}
            </Sheet>
          </View>
        ) : null}

        {/* Every correction, readable before leaving */}
        {shownItems.length > 0 ? (
          <View style={{ marginTop: 24 }}>
            <Pressable
              onPress={() => { const o = !open; setOpen(o); if (o) onCorrectionsOpened?.(corrections); }}
              accessibilityRole="button"
              accessibilityState={{ expanded: open }}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 44 }}
            >
              <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>
                {open
                  ? t('Masquer la correction complète', 'Kache tout koreksyon an')
                  : t(`Voir la correction des ${questionsLabel(shownItems.length, t)}`, `Wè koreksyon ${shownItems.length} kesyon yo`)}
              </Text>
              {open ? <ChevronUp color={colors.azure} size={18} /> : <ChevronDown color={colors.azure} size={18} />}
            </Pressable>
            {open ? (
              <Sheet style={{ marginTop: 8 }}>
                {shownItems.map((item, i) => (
                  <View key={`${item.id}-${i}`} style={{ paddingVertical: 18, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                    <Correction item={item} entry={shownLog[i]} t={t} showQuestion index={i + 1} explainSurface={explainSurface} />
                  </View>
                ))}
              </Sheet>
            ) : null}
          </View>
        ) : null}

        {children ? <View style={{ marginTop: 28, gap: 12 }}>{children}</View> : null}
      </ScrollView>

      {/* One primary, pinned; the alternative is a text link. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border, alignItems: 'stretch' }}>
        <Button label={labelFor(next.primary)} onPress={() => run(next.primary)} size="lg" fullWidth />
        {next.secondary ? (
          <View style={{ alignItems: 'center', minHeight: 44, justifyContent: 'center', marginTop: 4 }}>
            <TextLink label={labelFor(next.secondary)} onPress={() => run(next.secondary!)} />
          </View>
        ) : null}
      </View>
    </View>
  );
}
