import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { X, Check, ArrowRight } from 'lucide-react-native';
import { useAppData } from '../hooks/useData';
import useStore from '../contexts/store';
import { recordQuizBankAnswer } from '../services/skillStore';
import { useTheme } from '../theme/theme';
import { selectCards, buildChapterTest, chapterTestVerdicts, toInt, type PracticeCard } from '../utils/practiceCards';
import { lessonMastery, masteryLabel, chapterTestWaitMs, type MasteryLevel } from '../utils/mastery';
import { success as hapticSuccess } from '../utils/haptics';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import PressableScale from './ui/PressableScale';
import Button from './ui/Button';
import SessionFooter from './question/SessionFooter';
import { chapterDraftKey, restoreChapterDraft, serializeChapterDraft } from '../utils/chapterTestDraft';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';

const QUESTION_COUNT = 12;

function shuffle<T>(items: T[]): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

type Outcome = {
  cards: PracticeCard[];
  answers: Record<string, number>;
  verdicts: Record<string, boolean>;
  before: Record<string, MasteryLevel>;
  score: number;
  /** A perfect lesson that could not reach "maîtrisé" yet (48 h rule): the longest wait, ms. */
  waitMs: number;
};

/**
 * The chapter test — the only route to "maîtrisé".
 *
 * It differs from practice in the two ways that make it a test rather than a
 * drill: questions are drawn round-robin across the WHOLE unit (so knowing one
 * lesson well can't carry you), and nothing is graded until the end (no
 * per-question reveal to learn from mid-run). A lesson is promoted only when
 * every question drawn from it came back right.
 *
 * Visual language (Boards, premium pass): flat page, hairline rows, no cards,
 * one solid ink-blue button per state; right/wrong in green/red only; the
 * score is a large ink number with a square bar.
 */
export default function ChapterTest({
  visible, onClose, subjectCode, unitNo, unitTitle, lessons, isCreole = false,
}: {
  visible: boolean;
  onClose: () => void;
  subjectCode?: string;
  unitNo?: any;
  unitTitle?: string;
  /** The unit's lessons, so questions can be attributed back to a lesson id. */
  lessons: any[];
  isCreole?: boolean;
  /** Kept for callers; the test no longer tints its ground by subject. */
  tint?: string;
}) {
  const { colors, fonts } = useTheme();
  const reduce = useReduceMotion();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { data } = useAppData();
  const progress = useStore((s) => s.progress);
  const applyChapterTest = useStore((s) => s.applyChapterTest);
  const recordReviewOutcome = useStore((s) => s.recordReviewOutcome);
  // Whose test this is: an unfinished test is restored only for its owner
  // (same rule as the exam draft mirror, F1). Guests share one bucket.
  const owner = useStore((s) => (s.isAuthenticated && s.user?.uid ? s.user.uid : 'guest'));
  const draftKey = chapterDraftKey(subjectCode, unitNo);

  const [attempt, setAttempt] = useState(0);
  const [phase, setPhase] = useState<'intro' | 'running' | 'done'>('intro');
  const [idx, setIdx] = useState(0);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  // The draw being played, frozen at start (or restored), so a bank refresh
  // mid-test can't swap the questions under the student.
  const [fixedCards, setFixedCards] = useState<PracticeCard[] | null>(null);
  const [resumable, setResumable] = useState<ReturnType<typeof restoreChapterDraft>>(null);

  const pool = useMemo(
    () => selectCards(data?.quizBank?.raw ?? [], subjectCode, unitNo),
    [data?.quizBank?.raw, subjectCode, unitNo],
  );
  // Re-drawn on each attempt, so a retake isn't the same twelve questions.
  const drawn = useMemo(
    () => buildChapterTest(pool, QUESTION_COUNT, shuffle),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [pool, attempt],
  );
  const cards = fixedCards ?? drawn;

  // L-8: an unfinished test (app killed or backgrounded) can be resumed.
  useEffect(() => {
    if (!visible || phase !== 'intro' || pool.length === 0) return undefined;
    let live = true;
    AsyncStorage.getItem(draftKey)
      .then((raw) => { if (live) setResumable(restoreChapterDraft(raw, owner, pool)); })
      .catch(() => {});
    return () => { live = false; };
  }, [visible, phase, draftKey, owner, pool]);

  // Saved on every answer and every step, while the test runs.
  useEffect(() => {
    if (phase !== 'running' || cards.length === 0) return;
    AsyncStorage.setItem(draftKey, serializeChapterDraft(owner, cards, answers, idx)).catch(() => {});
  }, [phase, cards, answers, idx, draftKey, owner]);

  const start = () => {
    setFixedCards(drawn);
    setAnswers({});
    setIdx(0);
    setResumable(null);
    setPhase('running');
  };
  const resume = () => {
    if (!resumable) return;
    setFixedCards(resumable.cards);
    setAnswers(resumable.answers);
    setIdx(resumable.idx);
    setResumable(null);
    setPhase('running');
  };

  const lessonIdByNo = useMemo(() => {
    const map: Record<number, string> = {};
    for (const l of lessons ?? []) {
      const no = toInt(l?.lesson_no);
      if (no != null && l?.id) map[no] = l.id;
    }
    return map;
  }, [lessons]);

  const reset = () => { setPhase('intro'); setIdx(0); setAnswers({}); setOutcome(null); setFixedCards(null); };
  const close = () => { reset(); onClose(); };

  function finish(finalAnswers: Record<string, number>) {
    const correctByCardId: Record<string, boolean> = {};
    let score = 0;
    for (const card of cards) {
      const ok = finalAnswers[card.id] === card.correctIndex;
      correctByCardId[card.id] = ok;
      if (ok) score += 1;
      // Feed the review map: a miss here becomes a "Revizyon" question, a hit
      // resolves one missed elsewhere.
      recordReviewOutcome(card.id, ok, {
        subjectCode,
        unitNo: toInt(unitNo) ?? undefined,
        lessonId: card.lessonNo != null ? lessonIdByNo[card.lessonNo] : undefined,
      });
      // Skill model: a chapter test is a mixed set (it counts toward mastery
      // only 48 h after the chapter was first practised, utils/skills).
      recordQuizBankAnswer(card.id, ok, { subjectCode, unitNo }, 'chapterTest');
    }
    const verdicts = chapterTestVerdicts(cards, correctByCardId, lessonIdByNo);
    // Snapshot levels BEFORE the store mutates, so the result screen can show
    // the actual promotion rather than just the new state.
    const before: Record<string, MasteryLevel> = {};
    for (const lessonId of Object.keys(verdicts)) before[lessonId] = lessonMastery(progress[lessonId]);
    // The "days later" rule: a perfect lesson still inside its 48 h does not count yet.
    const now = Date.now();
    const waitMs = Math.max(0, ...Object.keys(verdicts).filter((id) => verdicts[id]).map((id) => chapterTestWaitMs(progress[id], now)));
    applyChapterTest(verdicts);
    AsyncStorage.removeItem(draftKey).catch(() => {});
    setOutcome({ cards, answers: finalAnswers, verdicts, before, score, waitMs });
    setPhase('done');
  }

  const promoted = outcome
    ? Object.keys(outcome.verdicts).filter((id) => lessonMastery(progress[id]) !== outcome.before[id])
    : [];
  useEffect(() => {
    if (phase === 'done' && promoted.length > 0) hapticSuccess();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  const header = (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, minHeight: 52, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <PressableScale
        onPress={close}
        haptic={false}
        accessibilityRole="button"
        accessibilityLabel={t('Fermer', 'Fèmen')}
        style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
      >
        {/* Close X in ink blue, like every session header (r7). */}
        <Icon as={X} color={colors.azure} size="lg" />
      </PressableScale>
      {/* Session header (same as quiz/exam): X left, title centred, value right. */}
      <Text numberOfLines={1} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink }}>
        {unitTitle || t('Test du chapitre', 'Tès chapit la')}
      </Text>
      <View style={{ width: 44, alignItems: 'flex-end' }}>
        {phase === 'running' && cards.length > 0 ? (
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.ink, fontVariant: ['tabular-nums'] }}>
            {`${Math.min(idx + 1, cards.length)}/${cards.length}`}
          </Text>
        ) : null}
      </View>
    </View>
  );

  /** `bareFooter`: the footer brings its own bar (SessionFooter). */
  const shell = (children: React.ReactNode, footer?: React.ReactNode, bareFooter = false) => (
    <Modal visible={visible} animationType={modalAnimation(reduce, 'slide')} onRequestClose={close}>
      <SafeAreaProvider>
        <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
          {header}
          {children}
          {footer && bareFooter ? footer : footer ? (
            <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.bg, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>{footer}</View>
          ) : null}
        </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );

  const sectionTitle = (label: string) => (
    <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, marginBottom: 8 }}>{label}</Text>
  );

  // ── Results ────────────────────────────────────────────────────────────────
  if (phase === 'done' && outcome) {
    const total = outcome.cards.length;
    const pct = total > 0 ? Math.round((outcome.score / total) * 100) : 0;
    return shell(
      <ScrollView contentContainerStyle={{ padding: 16, paddingBottom: 28 }}>
        <View accessible accessibilityLabel={`${t('Score', 'Nòt')} ${outcome.score} ${t('sur', 'sou')} ${total}`}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 34, lineHeight: 40, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] }}>{outcome.score}</Text>
            <Text style={{ fontFamily: fonts.headingBold, fontSize: 20, lineHeight: 26, color: colors.muted }}>/{total}</Text>
          </View>
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }}>
            {pct} %{promoted.length > 0
              ? ` · ${isCreole ? `${promoted.length} leson monte nivo` : `${promoted.length} leçon${promoted.length > 1 ? 's ont' : ' a'} progressé`}`
              : ''}
          </Text>
          <View style={{ height: 4, backgroundColor: colors.border, marginTop: 12 }}>
            <View style={{ width: `${pct}%`, height: 4, backgroundColor: colors.azureFill }} />
          </View>
          {outcome.waitMs > 0 ? (() => {
            const h = Math.max(1, Math.ceil(outcome.waitMs / 3_600_000));
            return (
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 10, fontVariant: ['tabular-nums'] }}>
                {t(`Compte dans ${h} h`, `Ap konte nan ${h} è`)}
              </Text>
            );
          })() : null}
        </View>

        {promoted.length > 0 ? (
          <View style={{ marginTop: 40 }}>
            {sectionTitle(t('Tu as progressé', 'Ou avanse'))}
            <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
              {promoted.map((lessonId) => {
                const lesson = (lessons ?? []).find((l: any) => l.id === lessonId);
                const after = lessonMastery(progress[lessonId]);
                return (
                  <View key={lessonId} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                    <Icon as={Check} color={colors.successInk} size="sm" />
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }} numberOfLines={2}>{lesson?.title ?? t('Leçon', 'Leson')}</Text>
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                        <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint }}>{masteryLabel(outcome.before[lessonId], isCreole)}</Text>
                        <Icon as={ArrowRight} color={colors.faint} size="xs" />
                        <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.azureInk }}>{masteryLabel(after, isCreole)}</Text>
                      </View>
                    </View>
                  </View>
                );
              })}
            </View>
          </View>
        ) : null}

        {/* Corrections come after the test, all at once — that's the review. */}
        <View style={{ marginTop: 40 }}>
          {sectionTitle(t('Correction', 'Koreksyon'))}
          <View style={{ borderTopWidth: 1, borderTopColor: colors.border }}>
            {outcome.cards.map((c, i) => {
              const given = outcome.answers[c.id];
              const ok = given === c.correctIndex;
              return (
                <View
                  key={c.id}
                  accessible
                  accessibilityLabel={`${t('Question', 'Kesyon')} ${i + 1}, ${ok ? t('juste', 'bon') : t('fausse', 'pa bon')}. ${c.question}`}
                  style={{ flexDirection: 'row', gap: 12, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.border }}
                >
                  <View style={{ width: 18, paddingTop: 2 }}>
                    {ok
                      ? <Icon as={Check} color={colors.successInk} size="sm" />
                      : <Icon as={X} color={colors.dangerInk} size="sm" />}
                  </View>
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>
                      <Text style={{ color: colors.faint, fontVariant: ['tabular-nums'] }}>{i + 1}. </Text>{c.question}
                    </Text>
                    <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.successInk, marginTop: 6 }}>{c.answer}</Text>
                    {!ok && given != null ? (
                      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.dangerInk, marginTop: 2, textDecorationLine: 'line-through' }}>{c.options[given]}</Text>
                    ) : null}
                    {!ok && c.explanation ? (
                      <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 6 }}>{c.explanation}</Text>
                    ) : null}
                  </View>
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>,
      <View style={{ gap: 4 }}>
        <Button label={t('Terminer', 'Fini')} size="lg" fullWidth onPress={close} />
        <Button label={t('Refaire le test', 'Refè tès la')} variant="ghost" fullWidth onPress={() => { setAttempt((a) => a + 1); reset(); }} />
      </View>,
    );
  }

  if (pool.length === 0) {
    return shell(
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, textAlign: 'center' }}>
          {t('Pas encore assez de questions.', 'Poko gen ase kesyon.')}
        </Text>
      </View>,
    );
  }

  // Intro: the facts of the test, nothing else.
  if (phase === 'intro') {
    return shell(
      <ScrollView contentContainerStyle={{ padding: 16 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 28, lineHeight: 36, letterSpacing: -0.7, color: colors.ink, marginTop: 8 }}>
          {unitTitle || t('Test du chapitre', 'Tès chapit la')}
        </Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint, marginTop: 6, fontVariant: ['tabular-nums'] }}>
          {t(`${cards.length} questions · correction à la fin`, `${cards.length} kesyon · koreksyon alafen`)}
        </Text>
      </ScrollView>,
      resumable ? (
        <View style={{ gap: 8 }}>
          <Button
            label={t(`Reprendre à la question ${resumable.idx + 1}`, `Kontinye nan kesyon ${resumable.idx + 1}`)}
            size="lg"
            fullWidth
            onPress={resume}
          />
          <Button
            label={t('Recommencer', 'Rekòmanse')}
            variant="ghost"
            fullWidth
            onPress={() => { AsyncStorage.removeItem(draftKey).catch(() => {}); start(); }}
          />
        </View>
      ) : (
        <Button label={t('Commencer le test', 'Kòmanse tès la')} size="lg" fullWidth onPress={start} />
      ),
    );
  }

  // Running
  const card = cards[idx];
  if (!card) return null;
  const selected = answers[card.id];
  const isLast = idx + 1 >= cards.length;
  return shell(
    <View style={{ flex: 1 }}>
      {/* Progress is said once, by the header's "1/10" (no second rule under
          the header's hairline); 32pt header→question, 24pt question→options
          like the quiz (r7). */}
      <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 32, paddingBottom: 12 }}>
        {/* The counter lives in the header ("1/10"). */}
        <Text accessibilityLabel={`${t(`Question ${idx + 1} sur ${cards.length}`, `Kesyon ${idx + 1} sou ${cards.length}`)}. ${card.question}`} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>{card.question}</Text>
        <View style={{ gap: 10, marginTop: 24 }} accessibilityRole="radiogroup">
          {card.options.map((opt, i) => {
            const isSel = selected === i;
            return (
              <PressableScale
                key={i}
                onPress={() => setAnswers((a) => ({ ...a, [card.id]: i }))}
                pressedScale={0.985}
                accessibilityRole="radio"
                accessibilityState={{ selected: isSel }}
                accessibilityLabel={`${String.fromCharCode(65 + i)}. ${opt}`}
                style={{
                  borderRadius: CORNER, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingVertical: 12,
                  backgroundColor: isSel ? colors.azureSoft : colors.surface,
                }}
              >
                <View style={{ width: 18, alignItems: 'center' }}>
                  {isSel
                    ? <Icon as={Check} color={colors.azure} size="sm" />
                    : <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 18, color: colors.faint }}>{String.fromCharCode(65 + i)}</Text>}
                </View>
                <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: colors.ink }}>{opt}</Text>
              </PressableScale>
            );
          })}
        </View>
      </ScrollView>
    </View>,
    // Full-screen footer spec (r6): the shared session footer — "Précédente"
    // as ink text on the left, the primary a fixed right half.
    <SessionFooter
      secondary={idx > 0 ? {
        label: t('Précédente', 'Anvan'),
        accessibilityLabel: t('Question précédente', 'Kesyon anvan'),
        onPress: () => setIdx((i) => Math.max(0, i - 1)),
      } : null}
      primary={{
        label: isLast ? t('Terminer', 'Fini') : t('Suivante', 'Pwochen'),
        accessibilityLabel: isLast ? t('Terminer le test', 'Fini tès la') : t('Question suivante', 'Pwochen kesyon'),
        disabled: selected == null,
        onPress: () => { if (isLast) finish(answers); else setIdx((i) => i + 1); },
      }}
    />,
    true,
  );
}
