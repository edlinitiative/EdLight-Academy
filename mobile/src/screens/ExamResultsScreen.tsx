import { taskKeyText } from '../../../shared/question/task';
import { splitEnumerations } from '../../../shared/question/layout';
import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CheckCircle2, XCircle, RefreshCw, ChevronDown, ChevronUp, Share2, Circle, HelpCircle, RotateCcw, Files, ListChecks } from 'lucide-react-native';
import { prepareMistakes, prepareSimilar, usePracticeRunner, levelIdOf } from '../hooks/usePracticeSessions';
import { loadExamResult } from '../services/examResults';
import { queuedExamSubmission, subscribeExamSynced } from '../services/writeOutbox';
import { shareScore } from '../services/scoreShare';
import { fetchSingleExam, fetchCatalogIndex } from '../utils/examCatalog';
import { entryMatchesLevel } from '../utils/customExam';
import { useDailyPractice } from '../hooks/useDailyPractice';
import { DAILY_PRACTICE_ENABLED, isDailyExamId } from '../utils/dailyPractice';
import { practiceKindOf } from '../utils/similarQuestions';
import { flattenQuestions, normalizeLevel, normalizeSubject, subjectDisplayName, subjectFromText } from '../utils/examUtils';
import { matchesContentVersion } from '../../../shared/examDraft';
import { essayJobsFromDoc, type EssayGradingOutcome } from '../../../shared/essayRegrade';
import { classifyEssayResponse } from '../../../shared/essayGradeCore';
import { expectedIdeas } from '../../../shared/essayWorkshop';
import { examQuestionContext } from '../../../shared/explainContext';
import { essayGradingKey, essayGradingRegistry, startEssayGrading } from '../services/essayGrading';
import { ExplainProvider } from '../components/sandra/ExplainSheet';
import ExplainButton from '../components/sandra/ExplainButton';
import useStore from '../contexts/store';
import { useColors, useTheme, typeScale, fonts, CORNER } from '../theme/theme';
import PressableScale from '../components/ui/PressableScale';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import Button from '../components/ui/Button';
import { ErrorState, EmptyState, SkeletonGroup, Skeleton, SkeletonRows } from '../components/StateViews';
import Confetti from '../components/ui/Confetti';
import { useReduceMotion } from '../utils/motion';
import { success as hapticSuccess, tapMedium, tapLight } from '../utils/haptics';
import { mathToText } from '../utils/mathText';
import MathRunsText from '../components/MathRunsText';
import MathText from '../components/MathText';
import SessionResult from '../components/SessionResult';
import { TextLink, Sheet, Segmented, SECTION_GAP, HeroBlock, StatNumber, Label, Meter, MiniBar, ActionBar, actionBarSpace, metaLine } from '../components/bd';
import { SectionTitle, ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { QuietButton } from '../components/ExamBits';
import { calmTitle } from '../components/ExamSectionContext';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import { examStackRoot } from '../navigation/navHelpers';
import Icon from '../components/ui/Icon';

type Route = RouteProp<ExamsParamList, 'ExamResults'>;
type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamResults'>;

/**
 * Correctness for a reviewed question. Prefer the grader's persisted per-item
 * status (`results[]`); fall back to a text comparison against `question.correct`
 * for legacy results saved before the status array was persisted.
 */
function isCorrectResult(item: any, answer: any, question: any): boolean {
  if (item?.status) return item.status === 'correct' || item.status === 'scaffold-complete';
  const given = answer?.given ?? answer;
  const correctAnswer = question?.correct;
  return given != null && given !== '' && String(given).toLowerCase() === String(correctAnswer ?? '').toLowerCase();
}

/** Not graded yet: an essay waiting for (or failed by) the AI grader, or a key-less item. */
function isPendingResult(item: any): boolean {
  return item?.status === 'ungraded' || item?.status === 'manual';
}

function isUnansweredResult(item: any, answer: any): boolean {
  if (item?.status) return item.status === 'unanswered';
  const given = answer?.given ?? answer;
  return given == null || given === '';
}

/** 14.5 → "14,5" (French decimal comma), whole numbers stay whole. */
function frNum(n: number): string {
  const r = Math.round(n * 10) / 10;
  return Number.isInteger(r) ? String(r) : String(r).replace('.', ',');
}

/**
 * The result, the web's way: the verdict, then one stats row (points, note
 * /20, justes, fausses) with hairlines between, and a flat 3px bar. No card,
 * no pill. The note counts up from 0 unless the OS asks for reduced motion.
 */
function ScoreCard({ percentage, scored, maxScore, correct, incorrect, pendingOnly = false }: {
  percentage: number; scored: number; maxScore: number; correct: number; incorrect: number; pendingOnly?: boolean;
}) {
  const language = useStore((s) => s.language);
  const { colors } = useTheme();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const reduceMotion = useReduceMotion();

  // Celebrate a strong result — this is the emotional peak of the exam flow.
  useEffect(() => { if (percentage >= 70 && !pendingOnly) hapticSuccess(); }, [percentage, pendingOnly]);

  const [display, setDisplay] = useState(reduceMotion ? percentage : 0);
  useEffect(() => {
    if (reduceMotion) { setDisplay(percentage); return; }
    let raf: number;
    const start = Date.now();
    const duration = 800;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(percentage * eased);
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [percentage, reduceMotion]);

  const phrase = pendingOnly
    ? t('Correction en attente', 'Koreksyon ap tann')
    : percentage >= 70 ? t('Excellent !', 'Ekselan !') : percentage >= 50 ? t('Bien essayé !', 'Byen eseye !') : t('Continue à réviser !', 'Kontinye revize !');
  const note = frNum((display / 100) * 20);
  // One spoken node for the whole score. Nothing graded yet is never read
  // (or shown) as 0.
  const scoreA11y = pendingOnly
    ? `${t('Score', 'Nòt')} : ${t('pas encore corrigé', 'poko korije')}`
    : `${t('Note', 'Nòt')} : ${frNum((percentage / 100) * 20)} ${t('sur 20', 'sou 20')}, ${percentage} ${t('pour cent', 'pou san')}. ${phrase}`;

  const items = [
    { label: t('Points', 'Pwen'), value: pendingOnly ? '–' : maxScore > 0 ? `${scored}` : `${Math.round(display)}`, suffix: pendingOnly ? '' : maxScore > 0 ? `/${maxScore}` : '%' },
    { label: t('Justes', 'Bon'), value: String(correct), suffix: '' },
    { label: t('Fausses', 'Fo'), value: String(incorrect), suffix: '' },
  ];

  // Direction A: the note is the number that carries the screen, in the one
  // tonal block; the rest are small numbers with grey labels under it.
  return (
    <HeroBlock>
      <View accessible accessibilityRole="header" accessibilityLabel={scoreA11y} style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
        <View>
          <Label>{pendingOnly ? t('Correction en attente', 'Koreksyon ap tann') : t('Note', 'Nòt')}</Label>
          <StatNumber value={pendingOnly ? '–' : note} unit={pendingOnly ? undefined : '/20'} size={34} style={{ marginTop: 2 }} />
        </View>
        {!pendingOnly ? (
          <View style={{ alignItems: 'flex-end' }}>
            <StatNumber value={Math.round(display)} unit="%" size={17} />
            <Label>{t('Score', 'Nòt')}</Label>
          </View>
        ) : null}
      </View>
      <Meter value={pendingOnly ? 0 : percentage} height={6} style={{ marginTop: 12 }} />
      <View style={{ flexDirection: 'row', marginTop: 14, gap: 28 }}>
        {items.map((it) => (
          <View key={it.label} accessible accessibilityLabel={`${it.label} : ${it.value}${it.suffix}`}>
            <StatNumber value={it.value} unit={it.suffix || undefined} size={17} />
            <Label>{it.label}</Label>
          </View>
        ))}
      </View>
    </HeroBlock>
  );
}

function QuestionReviewItem({ question, index, answer, result, subject, level, examId, onMoreLikeThis, moreBusy = false }: { question: any; index: number; answer: any; result: any; subject?: string; level?: string; examId?: string; first?: boolean; onMoreLikeThis?: () => void; moreBusy?: boolean }) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [expanded, setExpanded] = useState(false);
  const correctAnswer = taskKeyText(question) || question.correct;
  const given = answer?.given ?? answer;
  const isUnanswered = isUnansweredResult(result, answer);
  const isPending = !isUnanswered && isPendingResult(result);
  const isPartial = result?.status === 'partial';
  const isCorrect = !isUnanswered && !isPending && isCorrectResult(result, answer, question);
  // Correctness must not rely on the icon colour alone — state it in the label.
  const statusLabel = isUnanswered
    ? t('sans réponse', 'san repons')
    : isPending
      ? t('pas encore corrigée', 'poko korije')
      : isCorrect ? t('correcte', 'kòrèk') : isPartial ? t('en partie juste', 'yon pati kòrèk') : t('incorrecte', 'pa kòrèk');
  const neutral = isUnanswered || isPending;
  const essay = result?.essayFeedback && classifyEssayResponse(result.essayFeedback) !== 'failed' ? result.essayFeedback : null;
  const explainCtx = !isPending && !isUnanswered && !isCorrect
    ? examQuestionContext({ question, answer: given, status: isPartial ? 'partial' : 'incorrect', subject, level, examId, questionIndex: index })
    : undefined;
  const rawQuestionText = splitEnumerations(String(question._displayText ?? question.question ?? ''));
  const questionText = mathToText(rawQuestionText);

  return (
    <PressableScale
      onPress={() => setExpanded((v) => !v)}
      pressedScale={0.98}
      accessibilityRole="button"
      accessibilityState={{ expanded }}
      accessibilityLabel={`${t('Question', 'Kesyon')} ${index + 1}, ${statusLabel}. ${questionText}`}
      accessibilityHint={t('Toucher pour voir le détail', 'Manyen pou wè detay')}
      // A row of the review sheet: hairline under each row, no card per question.
      style={{ borderBottomWidth: 1, borderBottomColor: colors.border }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 56 }}>
        <Text style={{ width: 26, fontFamily: fonts.heading, fontSize: 15, color: colors.faint, fontVariant: ['tabular-nums'] }}>{index + 1}</Text>
        <View style={{ flex: 1, gap: 2 }}>
          <MathRunsText
            text={rawQuestionText}
            style={[typeScale.bodyMd, { fontFamily: fonts.regular, fontSize: 15, color: colors.ink }]}
            numberOfLines={expanded ? undefined : 1}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
            {isUnanswered
              ? <Icon as={Circle} color={colors.faint} size="xs" />
              : isPending
                ? <Icon as={HelpCircle} color={colors.faint} size="xs" />
                : isCorrect
                ? <Icon as={CheckCircle2} color={colors.successInk} size="xs" />
                : <Icon as={XCircle} color={isPartial ? colors.warnInk : colors.dangerInk} size="xs" />}
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: neutral ? colors.faint : isCorrect ? colors.successInk : isPartial ? colors.warnInk : colors.dangerInk }}>
              {statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}
            </Text>
          </View>
        </View>
        {expanded
          ? <Icon as={ChevronUp} color={colors.muted} size="md" />
          : <Icon as={ChevronDown} color={colors.muted} size="md" />}
      </View>
      {expanded && (
        <View style={{ paddingLeft: 40, paddingBottom: 18, gap: 14 }}>
          <View style={{ gap: 3 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{t('Ta réponse', 'Repons ou')}</Text>
            <MathRunsText
              text={isUnanswered ? t('Sans réponse', 'San repons') : String(given)}
              style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: isUnanswered ? colors.muted : isPending ? colors.ink : isCorrect ? colors.successInk : colors.dangerInk }}
            />
          </View>
          {!isCorrect && correctAnswer != null && (
            <View style={{ gap: 3 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{t('Bonne réponse', 'Bon repons')}</Text>
              <MathText text={String(correctAnswer)} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 21, color: colors.successInk }} />
            </View>
          )}
          {question.explanation && (
            <View style={{ padding: 14, gap: 6, borderRadius: CORNER, backgroundColor: colors.surface }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink }}>{t('Explication', 'Eksplikasyon')}</Text>
              <MathText text={String(question.explanation)} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
            </View>
          )}
          {essay ? <EssayFeedbackBlock feedback={essay} t={t} /> : null}
          {question.type === 'essay' ? <ExpectedIdeas question={question} t={t} /> : null}
          {question.type === 'essay' ? <EssayCorrige question={question} t={t} /> : null}
          {isPending && !essay && (question.type === 'essay' || question.type === 'short_answer') ? (
            <Text style={[typeScale.body, { color: colors.muted }]}>
              {t('Ta rédaction n’est pas encore corrigée : elle ne compte pas encore dans ton score.', 'Redaksyon ou poko korije : li poko konte nan nòt ou.')}
            </Text>
          ) : null}
          <ExplainButton context={explainCtx} />
          {onMoreLikeThis && !isCorrect && !isPending && !isUnanswered ? (
            <View style={{ alignSelf: 'flex-start' }}>
              <TextLink
                small
                label={moreBusy ? '•••' : t('3 de plus comme celle-ci', '3 lòt tankou sa a')}
                accessibilityLabel={t('3 questions de plus comme celle-ci', '3 lòt kesyon tankou sa a')}
                onPress={moreBusy ? undefined : onMoreLikeThis}
              />
            </View>
          ) : null}
        </View>
      )}
    </PressableScale>
  );
}

/** The AI grade of a written answer: an estimate, labelled as one. */
/**
 * The essay's key ideas, revealed only now that the paper is handed in — the
 * last step of the essay workshop (shared/essayWorkshop expectedIdeas). Side
 * by side with what the student wrote, this is where they learn what a full
 * answer covered.
 */
function ExpectedIdeas({ question, t }: { question: any; t: (fr: string, ht: string) => string }) {
  const colors = useColors();
  const ideas = expectedIdeas(question);
  if (!ideas.length) return null;
  return (
    <View style={{ gap: 8, padding: 16, backgroundColor: colors.surface }}>
      <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink }}>{t('Les idées attendues', 'Lide yo te atann yo')}</Text>
      {ideas.map((x, i) => (
        <View key={i} style={{ flexDirection: 'row', gap: 8 }}>
          <Text style={{ fontFamily: fonts.heading, color: colors.azure }}>{i + 1}.</Text>
          <Text style={[typeScale.body, { flex: 1, color: colors.ink }]}>
            {x.label ? <Text style={{ fontFamily: fonts.bold }}>{x.label} : </Text> : null}
            {x.idea}
          </Text>
        </View>
      ))}
    </View>
  );
}

/** The full corrigé of an essay, folded: the student reads the expected ideas
 *  first, then opens the teacher's model text to compare with their own. */
function EssayCorrige({ question, t }: { question: any; t: (fr: string, ht: string) => string }) {
  const colors = useColors();
  const [open, setOpen] = useState(false);
  const text = String(question?.model_answer || '').trim();
  if (!text) return null;
  return (
    <View style={{ gap: 8 }}>
      <TouchableOpacity
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44 }}
      >
        <Text style={{ fontSize: 15, color: colors.azure, fontFamily: fonts.bold }}>
          {open ? t('Masquer le corrigé', 'Kache koreksyon an') : t('Voir le corrigé', 'Wè koreksyon an')}
        </Text>
        {open ? <Icon as={ChevronUp} size="md" color={colors.azure} /> : <Icon as={ChevronDown} size="md" color={colors.azure} />}
      </TouchableOpacity>
      {open ? (
        <View style={{ padding: 16, backgroundColor: colors.surface }}>
          <MathText text={text} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
        </View>
      ) : null}
    </View>
  );
}

function EssayFeedbackBlock({ feedback, t }: { feedback: any; t: (fr: string, ht: string) => string }) {
  const colors = useColors();
  const strengths: string[] = Array.isArray(feedback?.strengths) ? feedback.strengths : [];
  const improvements: string[] = Array.isArray(feedback?.improvements) ? feedback.improvements : [];
  return (
    <View style={{ gap: 8, padding: 16, backgroundColor: colors.surface }}>
      <Text style={[typeScale.bodyMd, { color: colors.ink }]}>
        {t('Note IA (indicative) : ', 'Nòt IA (endikatif) : ')}{String(feedback.score ?? '')}
      </Text>
      {feedback.feedback ? <Text style={[typeScale.body, { color: colors.ink }]}>{String(feedback.feedback)}</Text> : null}
      {strengths.length > 0 ? (
        <View style={{ gap: 2 }}>
          <Text style={[typeScale.label, { color: colors.muted }]}>{t('Points forts', 'Pwen fò')}</Text>
          {strengths.map((x, i) => <Text key={i} style={[typeScale.body, { color: colors.ink }]}>{`• ${x}`}</Text>)}
        </View>
      ) : null}
      {improvements.length > 0 ? (
        <View style={{ gap: 2 }}>
          <Text style={[typeScale.label, { color: colors.muted }]}>{t('Pour progresser', 'Pou pwogrese')}</Text>
          {improvements.map((x, i) => <Text key={i} style={[typeScale.body, { color: colors.ink }]}>{`• ${x}`}</Text>)}
        </View>
      ) : null}
    </View>
  );
}

function computeMastery(questions: any[], answers: Record<string, any>, gradedResults: any[]) {
  const groups: Record<string, { correct: number; total: number }> = {};
  questions.forEach((q, i) => {
    // Not graded yet: out of the score, so out of the section bars too.
    if (gradedResults[i]?.status === 'ungraded') return;
    const section = q.sectionTitle || q.section || 'Général';
    if (!groups[section]) groups[section] = { correct: 0, total: 0 };
    groups[section].total++;
    if (isCorrectResult(gradedResults[i], answers[i], q)) groups[section].correct++;
  });
  return Object.entries(groups)
    .map(([section, { correct, total }]) => ({ section, correct, total, pct: Math.round((correct / total) * 100) }))
    .sort((a, b) => a.pct - b.pct);
}

function MasteryBar({ section, pct, correct, total }: { section: string; pct: number; correct: number; total: number }) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  // Compact parts row (Ted, 2026-12-28 "text size too big"): 15pt name,
  // grey 13pt x/y, % over a 3pt bar on the right, ~44pt tall.
  const name = section === 'Général' ? t('Général', 'Jeneral') : calmTitle(section);
  return (
    <View accessible accessibilityLabel={`${name}, ${correct}/${total} ${t('justes', 'bon')}, ${pct} %`}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{name}</Text>
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{correct}/{total}</Text>
      <View style={{ alignItems: 'flex-end', width: 48 }}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{pct} %</Text>
        <MiniBar value={pct} width={48} style={{ marginTop: 3 }} />
      </View>
    </View>
  );
}

export default function ExamResultsScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { level, examId } = route.params;
  const { user, incrementGuestInteraction, language, setShowAuthModal } = useStore();
  const colors = useColors();
  const centerColumn = useContentContainerStyle('readable');
  const insets = useSafeAreaInsets();
  const daily = useDailyPractice();
  // Mistakes set / "3 de plus" builders (one at a time).
  const practice = usePracticeRunner();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [storedResult, setResult] = useState<any | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [contentChanged, setContentChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [exam, setExam] = useState<any | null>(null);
  const [gradeOutcome, setGradeOutcome] = useState<EssayGradingOutcome | null>(null);
  // A practice run opens on the compact session result; "Voir la correction"
  // switches to the full page below.
  const [showFull, setShowFull] = useState(false);

  // A grading run for this paper, started at submit or by "Corriger maintenant".
  const gradingKey = user?.uid ? essayGradingKey(user.uid, examId) : '';
  const grading = useSyncExternalStore(
    essayGradingRegistry.subscribe,
    () => (gradingKey ? essayGradingRegistry.isRunning(gradingKey) : false),
  );
  // When a run finishes (here or on the take screen), reload the regraded paper.
  useEffect(() => {
    if (!gradingKey) return undefined;
    return essayGradingRegistry.subscribe((key) => {
      if (key !== gradingKey || essayGradingRegistry.isRunning(key)) return;
      const outcome = essayGradingRegistry.lastOutcome(key);
      setGradeOutcome(outcome);
      if (outcome && (outcome.status === 'graded' || outcome.status === 'stale' || outcome.status === 'nothing')) {
        setReloadKey((k) => k + 1);
      }
    });
  }, [gradingKey]);

  // The queued paper reached the account: reload the stored copy.
  useEffect(() => {
    if (!user?.uid) return undefined;
    return subscribeExamSynced((e) => {
      if (e.uid === user.uid && e.examId === examId) setReloadKey((k) => k + 1);
    });
  }, [user?.uid, examId]);

  useEffect(() => {
    incrementGuestInteraction();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    let alive = true;
    setLoading(true);
    setLoadError(false);
    // A paper submitted offline waits in this account's outbox: show it from
    // there (graded on the phone) until the sync lands, never a blank or 0 %.
    const loadResult = async () => {
      if (!user?.uid) return null;
      const queued = await queuedExamSubmission(user.uid, examId).catch(() => null);
      if (queued) return { ...queued.payload.result, _queued: true };
      return loadExamResult(user.uid, examId);
    };
    const promises: Promise<any>[] = [
      loadResult(),
      fetchSingleExam(examId),
    ];
    Promise.all(promises)
      .then(([r, exam]) => {
        if (!alive) return;
        setResult(r);
        if (exam) {
          setExam(exam);
          // Taken before the exam was corrected: the stored answers index other
          // questions, so show the submit-time score without per-item review.
          if (r && !matchesContentVersion(r, exam)) setContentChanged(true);
          else setQuestions(flattenQuestions(exam) as any[]);
        }
      })
      // Without this, a failed load fell through to percentage = 0 and rendered
      // a real-looking "0%" — a failure was indistinguishable from a bad score.
      .catch(() => { if (alive) setLoadError(true); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [user?.uid, examId, reloadKey]);

  // Same chrome while loading and on error, so the header doesn't pop in once
  // the result arrives and a failed load still has a way back. (The back button
  // judges THIS stack's depth: canGoBack() counts the parent tab navigator too,
  // so it is true even when this is the only route here.)
  const goBack = () => {
    const stackRoutes = navigation.getState()?.routes ?? [];
    if (stackRoutes.length > 1) navigation.goBack();
    else navigation.reset({ index: 0, routes: [{ name: examStackRoot(navigation) as 'ExamLanding' }] });
  };
  // Practice runs and guest papers open on the compact result; "Voir la
  // correction" switches to the full page, whose back returns to it.
  const session = route.params?.session;
  const backFromFull = session && showFull ? () => setShowFull(false) : goBack;
  const backLabel = session && showFull ? t('Résultat', 'Rezilta') : t('Examens', 'Egzamen');
  // A guest keeps no stored result: the correction is built on the phone
  // from the run's grades and the answers the take screen passed along.
  const localResult = !user?.uid && session ? {
    title: String(route.params?.sessionTitle ?? ''),
    answers: route.params?.answers ?? {},
    results: session.statuses.map((status) => ({ status })),
    summary: {
      percentage: session.total ? Math.round((session.correct / session.total) * 100) : 0,
      correctCount: session.correct,
      incorrectCount: session.missed,
      earnedPoints: 0,
      totalPoints: 0,
    },
  } : null;
  const result: any = storedResult ?? localResult;
  const withChrome = (body: React.ReactNode) => (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <SubpageHeader style={{ paddingBottom: 8, backgroundColor: colors.bg }} crumb={backLabel} onBack={backFromFull} title={t('Résultats', 'Rezilta')} />
      {body}
    </SafeAreaView>
  );

  // Practice runs and guest papers: the compact result, from the phone's own
  // numbers (no wait on the account, works signed out).
  if (session && !showFull) {
    const moreOnMistakes = () => {
      tapMedium();
      void practice.run(async () => {
        const ex = exam ?? await fetchSingleExam(examId);
        if (!ex) return null;
        const qs = flattenQuestions(ex) as any[];
        const examSb = normalizeSubject(ex?.subject ?? '');
        const multi = String(ex?.subject ?? '').includes(',') || !examSb || examSb === 'Autre' || examSb === 'Mixed';
        const subjectAt = (i: number) => {
          if (!multi) return examSb;
          const title = String(qs[i]?.sectionTitle ?? '');
          const sb = normalizeSubject(subjectFromText(title) || title || '');
          return sb && sb !== 'Autre' ? sb : '';
        };
        return prepareMistakes({
          exam: ex, examId, questions: qs, results: session.statuses.map((status) => ({ status })),
          subjectAt, level: levelIdOf(ex, level), max: 3, siblingsOnly: true,
        });
      }, (id) => navigation.push('ExamTake', { level: levelIdOf(exam, level), examId: id, autostart: true, feedbackMode: 'immediate' }));
    };
    return (
      <SessionResult
        session={session}
        title={String(route.params?.sessionTitle ?? '')}
        guest={!user?.uid}
        isCreole={isCreole}
        backLabel={t('Examens', 'Egzamen')}
        onBack={goBack}
        onFinish={() => { tapLight(); goBack(); }}
        onKeep={() => { tapMedium(); setShowAuthModal(true); }}
        onMore={session.missed > 0 ? moreOnMistakes : undefined}
        moreBusy={practice.busy}
        onReview={result && (user?.uid || questions.length > 0) ? () => { tapLight(); setShowFull(true); } : undefined}
        onRetake={() => {
          tapLight();
          const practiceRun = !!(practiceKindOf(examId) || isDailyExamId(examId));
          navigation.replace('ExamTake', { level, examId, autostart: true, ...(practiceRun ? { feedbackMode: 'immediate' as const } : {}) });
        }}
        t={t}
      />
    );
  }

  // Design pass 12-28: the result's own shape (meta, score, stats, rows) pulsing.
  if (loading) {
    return withChrome(
      <SkeletonGroup label={t('Chargement des résultats…', 'Ap chaje rezilta yo…')} style={{ paddingHorizontal: 20, paddingTop: 8 }}>
        <Skeleton width="55%" height={13} radius={4} />
        <Skeleton width={120} height={34} radius={CORNER} style={{ marginTop: 14 }} />
        <View style={{ flexDirection: 'row', gap: 24, marginTop: 18 }}>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} width={52} height={22} radius={4} />)}
        </View>
        <SkeletonRows rows={4} style={{ marginTop: 28 }} />
      </SkeletonGroup>,
    );
  }
  if (loadError) return withChrome(<ErrorState title={t('Les résultats n’ont pas pu être chargés', 'Rezilta yo pa t ka chaje')} onRetry={() => setReloadKey((k) => k + 1)} secondaryLabel={t('Retour', 'Retounen')} onSecondary={goBack} />);

  // Guests never get a persisted result (ExamTakeScreen only saves for signed-in
  // users), so `result` is null and every derived number below would be 0. Don't
  // render a fabricated 0% gauge — and never offer to SHARE it. Explain instead.
  if (!result && !user?.uid) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        <SubpageHeader style={{ paddingBottom: 8, backgroundColor: colors.bg }} crumb={t('Examens', 'Egzamen')} onBack={goBack} title={t('Résultats', 'Rezilta')} />
        <EmptyState
          title={t('Connecte-toi pour voir ton score', 'Konekte pou wè nòt ou')}
          ctaLabel={t('Créer un compte', 'Kreye yon kont')}
          onCta={() => setShowAuthModal(true)}
        />
      </SafeAreaView>
    );
  }

  // The grader emits correctCount/incorrectCount/earnedPoints/totalPoints and a
  // per-question `results[]` array (persisted at submit). Read those real field
  // names — the old summary.correct/total/scored/maxScore never existed.
  const summary = result?.summary ?? {};
  const percentage = summary.percentage ?? result?.percentage ?? 0;
  const correct = Math.round(summary.correctCount ?? 0);
  const incorrect = summary.incorrectCount ?? 0;
  const scored = summary.earnedPoints ?? 0;
  const maxScore = summary.totalPoints ?? 0;
  const answers = result?.answers ?? {};
  const gradedResults: any[] = Array.isArray(result?.results) ? result.results : [];

  const filteredQuestions = questions.filter((q, i) => {
    if (reviewFilter === 'all') return true;
    const isCorrect = isCorrectResult(gradedResults[i], answers[i], q);
    if (reviewFilter === 'correct') return isCorrect;
    return !isCorrect && !isPendingResult(gradedResults[i]);
  });

  // Written answers the AI grader can still mark (pending, failed, or an old
  // paper from before the app called the grader). Same rule as the run.
  const regradableCount = result && questions.length > 0 ? essayJobsFromDoc(questions, result).length : 0;
  const pendingPoints = Number(summary.pendingPoints) || 0;
  const pendingOnly = maxScore === 0 && (regradableCount > 0 || pendingPoints > 0);
  const examSubject = exam ? normalizeSubject(exam.subject ?? '') : (result?.subject ?? undefined);
  // The subject's newest full paper, for the "examen blanc" nudge.
  const openNewestPaper = async (sb: string) => {
    tapLight();
    const ix = await fetchCatalogIndex().catch(() => [] as any[]);
    const lvl = String(level || 'terminale');
    const best = ix
      .filter((e: any) => !e?.hidden && entryMatchesLevel(e, lvl) && normalizeSubject(e?.subject ?? '') === sb)
      .sort((a: any, b: any) => (parseInt(String(b?.year ?? 0), 10) || 0) - (parseInt(String(a?.year ?? 0), 10) || 0))[0];
    if (best) navigation.navigate('ExamOverview', { level: lvl, examId: String(best.exam_id ?? best.id) });
    else navigation.navigate('ExamBrowser', { level: lvl, subject: sb, explicit: true });
  };
  const examLevel = exam ? normalizeLevel(String(exam.level ?? '')) : undefined;
  /** Display subject of flat question i (its section's subject on mixed papers). */
  const subjectAtIndex = (i: number): string => {
    const raw = String(exam?.subject ?? '');
    if (!raw.includes(',') && examSubject && examSubject !== 'Autre' && examSubject !== 'Mixed') return examSubject;
    const title = String(questions[i]?.sectionTitle ?? '');
    const sb = normalizeSubject(subjectFromText(title) || title || '');
    return sb && sb !== 'Autre' ? sb : '';
  };
  const missedCount = questions.length
    ? gradedResults.filter((r: any) => r?.status === 'incorrect' || r?.status === 'partial').length
    : 0;
  const practiceLevel = levelIdOf(exam, level);
  const openPractice = (id: string) => navigation.push('ExamTake', { level: practiceLevel, examId: id, autostart: true, feedbackMode: 'immediate' });
  const openMistakes = () => {
    tapMedium();
    void practice.run(
      () => prepareMistakes({ exam, examId, questions, results: gradedResults, subjectAt: subjectAtIndex, level: practiceLevel }),
      openPractice,
    );
  };
  const openSimilar = (i: number) => {
    tapLight();
    void practice.run(
      () => prepareSimilar({ q: questions[i], examId: String(questions[i]?._source?.exam_id ?? examId), subject: subjectAtIndex(i), level: practiceLevel, index: i }),
      openPractice,
    );
  };
  const gradeNow = () => {
    if (!user?.uid || questions.length === 0 || grading) return;
    tapMedium();
    setGradeOutcome(null);
    startEssayGrading(user.uid, examId, questions, { subject: examSubject, level: examLevel }).catch(() => {});
  };
  const gradeMessage = (() => {
    const o = gradeOutcome;
    if (!o) return null;
    if (o.status === 'missing') {
      return t('Ta copie n’est pas encore enregistrée sur ton compte. Réessaie quand tu es connecté.', 'Kopi ou poko anrejistre sou kont ou. Eseye ankò lè ou konekte.');
    }
    if (o.status !== 'failed') return null;
    if (o.rateLimited) return t('Trop de corrections demandées pour l’instant. Réessaie dans une heure.', 'Twòp koreksyon mande pou kounye a. Eseye ankò nan inèdtan.');
    if (o.offline) return t('Pas de connexion : la correction n’a pas pu être lancée. Réessaie quand tu es connecté.', 'Pa gen koneksyon : koreksyon an pa t ka fèt. Eseye ankò lè ou konekte.');
    return t('La correction automatique n’a pas abouti. Réessaie dans un moment.', 'Koreksyon otomatik la pa t mache. Eseye ankò talè.');
  })();

  return (
    <ExplainProvider>
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {/* Header — shares the page background (no white-bar seam) */}
      <SubpageHeader
        style={{ paddingBottom: 12, backgroundColor: colors.bg }}
        crumb={backLabel}
        onBack={backFromFull}
        title={t('Résultats', 'Rezilta')}
        sub={result ? metaLine(result.title, result.subject && !String(result.title ?? '').includes(result.subject) ? result.subject : '', result.level) : null}
      />

      {/* Celebration burst for a passing result (skipped under reduce-motion) */}
      {Math.round(percentage) >= 70 && !pendingOnly && <Confetti />}

      <ScrollView className="flex-1" contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]}>
        {/* The paper */}
        {/* The paper's name/subject/level is the header's muted line. */}

        {/* Verdict + stats row (points, note /20, justes, fausses) */}
        <ScoreCard
          percentage={Math.round(percentage)}
          pendingOnly={pendingOnly}
          scored={scored}
          maxScore={maxScore}
          correct={correct}
          incorrect={incorrect}
        />

        {/* Entraînement du jour → "Prêt pour un examen blanc" once a subject
            has enough practice (MOCK_READY: ≥ 30 questions, ≥ 60 %, 14 days). */}
        {DAILY_PRACTICE_ENABLED && exam?.daily ? (() => {
          const subs = String(exam.subject ?? '').split(',').map((x: string) => normalizeSubject(x.trim())).filter(Boolean);
          const ready = subs.filter((sb: string) => daily.mockReady[sb]?.ready);
          return ready.map((sb: string) => (
            <View key={sb} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 14 }}>
              <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>
                {t(`Prêt pour un examen blanc de ${subjectDisplayName(sb)}`, `Prè pou yon egzamen blan ${subjectDisplayName(sb)}`)}
              </Text>
              <TextLink label={t('Commencer', 'Kòmanse')} onPress={() => openNewestPaper(sb)} />
            </View>
          ));
        })() : null}

        {/* Share the score — doubles as a referral invite. Not while nothing is graded. */}
        {pendingOnly ? null : (
          <Pressable
            onPress={() => shareScore({
              title: t('Bac blanc', 'Bak blan'),
              score: Math.round(percentage),
              asPercent: true,
              lang: isCreole ? 'ht' : 'fr',
            })}
            accessibilityRole="button"
            accessibilityLabel={t('Partager mon score', 'Pataje nòt mwen')}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44, marginTop: 6 }}
          >
            <Icon as={Share2} color={colors.azure} size="sm" />
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>{t('Partager mon score', 'Pataje nòt mwen')}</Text>
          </Pressable>
        )}

        {/* Submitted offline: graded on the phone, waiting for the account. */}
        {result?._queued ? (
          <View style={{ marginTop: 20, paddingVertical: 14, gap: 6, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border }}>
            <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{t('En attente d’envoi', 'Ap tann pou voye')}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted }}>
                {t(
                  'Corrigé sur ce téléphone. Ton résultat sera envoyé à ton compte dès que tu seras connecté. C’est un entraînement : il ne compte ni pour l’Arène ni pour les classements.',
                  'Korije sou telefòn sa a. Rezilta ou ap voye sou kont ou depi ou konekte. Se yon pratik : li pa konte pou Arèn nan ni pou klasman yo.',
                )}
              </Text>
            </View>
          </View>
        ) : null}

        {/* Written answers not graded yet: "Correction provisoire", never a 0. */}
        {regradableCount > 0 || grading ? (
          <View style={{ marginTop: 20, paddingVertical: 14, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border }}>
            <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{t('Correction provisoire', 'Koreksyon pwovizwa')}</Text>
              <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 19, color: colors.muted }}>
                {grading
                  ? t('Correction de ta rédaction en cours… Ton score se mettra à jour tout seul.', 'N ap korije redaksyon ou… Nòt ou ap mete l ajou poukont li.')
                  : regradableCount === 1
                    ? t('Une réponse rédigée n’est pas encore corrigée : elle ne compte pas encore dans ton score.', 'Yon repons ekri poko korije : li poko konte nan nòt ou.')
                    : t(`${regradableCount} réponses rédigées ne sont pas encore corrigées : elles ne comptent pas encore dans ton score.`, `${regradableCount} repons ekri poko korije : yo poko konte nan nòt ou.`)}
              </Text>
              {gradeMessage && !grading ? <Text style={[typeScale.bodyMd, { color: colors.ink }]}>{gradeMessage}</Text> : null}
              {user?.uid && !grading && !result?._queued ? (
                <QuietButton
                  onPress={gradeNow}
                  icon={<Icon as={RefreshCw} color={colors.azure} size="sm" />}
                  label={t('Corriger maintenant', 'Korije kounye a')}
                  accessibilityLabel={t('Corriger maintenant', 'Korije kounye a')}
                  style={{ alignSelf: 'flex-start' }}
                />
              ) : null}
            </View>
          </View>
        ) : null}

        {contentChanged && (
          <Text style={[typeScale.meta, { color: colors.muted, marginTop: 16 }]}>
            {t(
              'Cette épreuve a été corrigée après ton passage. Ton score est conservé, mais la correction question par question n’est plus disponible.',
              'Yo korije egzamen sa a apre ou te fè l. Nòt ou a rete, men koreksyon kesyon pa kesyon an pa disponib ankò.',
            )}
          </Text>
        )}

        {/* Mastery by section — one sheet of rows */}
        {questions.length > 0 && (() => {
          const mastery = computeMastery(questions, answers, gradedResults);
          if (mastery.length <= 1) return null;
          return (
            <View style={{ marginTop: 28 }}>
              <SectionTitle title={t('Par partie', 'Pa pati')} style={{ marginTop: 0 }} />
              <Sheet style={{ borderTopWidth: 0 }}>
                {mastery.map((m) => (
                  <MasteryBar key={m.section} section={m.section} pct={m.pct} correct={m.correct} total={m.total} />
                ))}
              </Sheet>
            </View>
          );
        })()}

        {/* Question review — each question a row of one sheet, its correction under it */}
        {questions.length > 0 && (
          <View style={{ marginTop: 28 }}>
            <SectionTitle title={t('Correction', 'Koreksyon')} style={{ marginTop: 0, marginBottom: 8 }} />
            <Segmented<'all' | 'wrong' | 'correct'>
              style={{ marginBottom: 12 }}
              items={[
                { key: 'all', label: `${t('Toutes', 'Tout')} ${questions.length}` },
                { key: 'wrong', label: t('À revoir', 'Pou revize') },
                { key: 'correct', label: t('Réussies', 'Reyisi') },
              ]}
              value={reviewFilter}
              onChange={setReviewFilter}
            />

            {filteredQuestions.length === 0 ? (
              <View style={{ paddingVertical: 20, borderTopWidth: 1, borderTopColor: colors.border }}>
                <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>{t('Aucune question dans ce filtre.', 'Pa gen kesyon nan filt sa a.')}</Text>
              </View>
            ) : (
              <Sheet>
              {filteredQuestions.map((q, i) => {
                const originalIdx = questions.indexOf(q);
                return (
                  <QuestionReviewItem
                    key={originalIdx}
                    first={i === 0}
                    question={q}
                    index={originalIdx}
                    answer={answers[originalIdx]}
                    result={gradedResults[originalIdx]}
                    subject={examSubject}
                    level={examLevel}
                    examId={examId}
                    onMoreLikeThis={subjectAtIndex(originalIdx) ? () => openSimilar(originalIdx) : undefined}
                    moreBusy={practice.busy}
                  />
                );
              })}
              </Sheet>
            )}
          </View>
        )}

      </ScrollView>

      {/* Direction A bottom bar: other papers on the left, retake as the primary. */}
      {missedCount > 0 ? (
        // After a paper, practise what was missed (and siblings of it) before
        // re-sitting the same paper.
        <ActionBar
          secondary={{ label: t('Recommencer', 'Rekòmanse'), icon: RotateCcw, onPress: () => { tapLight(); navigation.replace('ExamTake', { level, examId, autostart: true }); } }}
          primary={{
            label: t("S'entraîner sur mes erreurs", 'Antrene sou erè mwen yo'),
            icon: ListChecks,
            loading: practice.busy,
            onPress: openMistakes,
          }}
        />
      ) : (
        <ActionBar
          secondary={{ label: t('Autres examens', 'Lòt egzamen'), icon: Files, onPress: () => { tapLight(); navigation.navigate('ExamBrowser', { level }); }, accessibilityLabel: t("Voir d'autres examens", 'Wè lòt egzamen') }}
          primary={{ label: t('Recommencer', 'Rekòmanse'), icon: RotateCcw, onPress: () => { tapMedium(); navigation.replace('ExamTake', { level, examId, autostart: true }); } }}
        />
      )}
    </SafeAreaView>
    </ExplainProvider>
  );
}
