import React, { useEffect, useState, useSyncExternalStore } from 'react';
import { View, Text, ScrollView, TouchableOpacity, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { CheckCircle2, XCircle, RefreshCw, ChevronLeft, ChevronDown, ChevronUp, Share2, Circle, HelpCircle } from 'lucide-react-native';
import { loadExamResult } from '../services/examResults';
import { queuedExamSubmission, subscribeExamSynced } from '../services/writeOutbox';
import { shareScore } from '../services/scoreShare';
import { fetchSingleExam } from '../utils/examCatalog';
import { flattenQuestions, normalizeLevel, normalizeSubject } from '../utils/examUtils';
import { matchesContentVersion } from '../../../shared/examDraft';
import { essayJobsFromDoc, type EssayGradingOutcome } from '../../../shared/essayRegrade';
import { classifyEssayResponse } from '../../../shared/essayGradeCore';
import { expectedIdeas } from '../../../shared/essayWorkshop';
import { examQuestionContext } from '../../../shared/explainContext';
import { essayGradingKey, essayGradingRegistry, startEssayGrading } from '../services/essayGrading';
import { ExplainProvider } from '../components/sandra/ExplainSheet';
import ExplainButton from '../components/sandra/ExplainButton';
import useStore from '../contexts/store';
import { useColors, useTheme, typeScale, fonts } from '../theme/theme';
import PressableScale from '../components/ui/PressableScale';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import Button from '../components/ui/Button';
import { LoadingState, ErrorState, EmptyState } from '../components/StateViews';
import Confetti from '../components/ui/Confetti';
import { useReduceMotion } from '../utils/motion';
import { success as hapticSuccess, tapMedium, tapLight } from '../utils/haptics';
import { mathToText } from '../utils/mathText';
import MathRunsText from '../components/MathRunsText';
import MathText from '../components/MathText';
import DefiHandoffCard from '../components/DefiHandoffCard';
import { Fill, Sheet, SectionHead, Tabs, TextLink } from '../components/bd';
import { QuietButton } from '../components/ExamBits';
import { calmTitle } from '../components/ExamSectionContext';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import { examStackRoot } from '../navigation/navHelpers';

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
    { label: t('Points', 'Pwen'), value: pendingOnly ? '–' : maxScore > 0 ? `${scored}/${maxScore}` : `${Math.round(display)} %` },
    { label: t('Note /20', 'Nòt /20'), value: pendingOnly ? '–' : note },
    { label: t('Justes', 'Bon'), value: String(correct), color: correct > 0 ? colors.successInk : colors.ink },
    { label: t('Fausses', 'Fo'), value: String(incorrect), color: incorrect > 0 ? colors.dangerInk : colors.ink },
  ];

  return (
    <View style={{ gap: 16 }}>
      <Text accessibilityRole="header" accessibilityLabel={scoreA11y} style={{ fontFamily: fonts.heading, fontSize: 26, lineHeight: 31, letterSpacing: -0.6, color: colors.ink }}>{phrase}</Text>
      <View style={{ flexDirection: 'row' }}>
        {items.map((it, i) => (
          <View
            key={it.label}
            accessible
            accessibilityLabel={`${it.label} : ${it.value}`}
            style={{ flex: i === 0 ? 1.25 : 1, paddingLeft: i ? 12 : 0, marginLeft: i ? 12 : 0, borderLeftWidth: i ? 1 : 0, borderLeftColor: colors.border }}
          >
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint }}>{it.label}</Text>
            <Text maxFontSizeMultiplier={1.3} numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.heading, fontSize: 21, letterSpacing: -0.4, marginTop: 2, color: it.color ?? colors.ink, fontVariant: ['tabular-nums'] }}>{it.value}</Text>
          </View>
        ))}
      </View>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: 3, backgroundColor: colors.border }}>
        <View style={{ height: 3, width: `${pendingOnly ? 0 : Math.max(0, Math.min(100, percentage))}%`, backgroundColor: colors.azure }} />
      </View>
    </View>
  );
}

function QuestionReviewItem({ question, index, answer, result, subject, level, examId }: { question: any; index: number; answer: any; result: any; subject?: string; level?: string; examId?: string; first?: boolean }) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [expanded, setExpanded] = useState(false);
  const correctAnswer = question.correct;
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
  const rawQuestionText = String(question._displayText ?? question.question ?? '');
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
              ? <Circle color={colors.faint} size={13} strokeWidth={2.4} />
              : isPending
                ? <HelpCircle color={colors.faint} size={14} strokeWidth={2.4} />
                : isCorrect
                ? <CheckCircle2 color={colors.successInk} size={14} strokeWidth={2.4} />
                : <XCircle color={isPartial ? colors.warnInk : colors.dangerInk} size={14} strokeWidth={2.4} />}
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: neutral ? colors.faint : isCorrect ? colors.successInk : isPartial ? colors.warnInk : colors.dangerInk }}>
              {statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}
            </Text>
          </View>
        </View>
        {expanded
          ? <ChevronUp color={colors.muted} size={18} />
          : <ChevronDown color={colors.muted} size={18} />}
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
            <View style={{ padding: 16, gap: 6, backgroundColor: colors.surface }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: colors.ink }}>{t('Explication', 'Eksplikasyon')}</Text>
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
      <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: colors.ink }}>{t('Les idées attendues', 'Lide yo te atann yo')}</Text>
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
        {open ? <ChevronUp size={18} color={colors.azure} /> : <ChevronDown size={18} color={colors.azure} />}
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
  // A row of the sheet: name, x/y, a flat ink-blue bar. One colour only.
  return (
    <View style={{ paddingVertical: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
        <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink }} numberOfLines={1}>{section === 'Général' ? t('Général', 'Jeneral') : calmTitle(section)}</Text>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, fontVariant: ['tabular-nums'] }}>{correct}/{total} {t('justes', 'bon')}</Text>
        <Text style={{ minWidth: 40, textAlign: 'right', color: colors.ink, fontFamily: fonts.heading, fontSize: 14, fontVariant: ['tabular-nums'] }}>{pct} %</Text>
      </View>
      <View style={{ height: 3, backgroundColor: colors.border }}>
        <View style={{ width: `${pct}%` as any, height: 3, backgroundColor: colors.azure }} />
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
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const [result, setResult] = useState<any | null>(null);
  const [questions, setQuestions] = useState<any[]>([]);
  const [contentChanged, setContentChanged] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong' | 'correct'>('all');
  const [exam, setExam] = useState<any | null>(null);
  const [gradeOutcome, setGradeOutcome] = useState<EssayGradingOutcome | null>(null);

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
  const withChrome = (body: React.ReactNode) => (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <View className="flex-row items-center px-4 pt-2 pb-3">
        <TouchableOpacity
          onPress={goBack}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: 2 }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Retour', 'Retounen')}
        >
          <ChevronLeft color={colors.ink} size={26} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[typeScale.section, { color: colors.ink }]}>{t('Résultats', 'Rezilta')}</Text>
      </View>
      {body}
    </SafeAreaView>
  );

  if (loading) return withChrome(<LoadingState message={t('Chargement des résultats…', 'Ap chaje rezilta yo…')} />);
  if (loadError) return withChrome(<ErrorState onRetry={() => setReloadKey((k) => k + 1)} secondaryLabel={t('Retour', 'Retounen')} onSecondary={goBack} />);

  // Guests never get a persisted result (ExamTakeScreen only saves for signed-in
  // users), so `result` is null and every derived number below would be 0. Don't
  // render a fabricated 0% gauge — and never offer to SHARE it. Explain instead.
  if (!result && !user?.uid) {
    return (
      <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
        <View className="flex-row items-center px-4 py-3" style={{ backgroundColor: colors.bg }}>
          <TouchableOpacity
            onPress={() => {
              const stackRoutes = navigation.getState()?.routes ?? [];
              if (stackRoutes.length > 1) navigation.goBack();
              else navigation.reset({ index: 0, routes: [{ name: examStackRoot(navigation) as 'ExamLanding' }] });
            }}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: 2 }}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={t('Retour', 'Retounen')}
          >
            <ChevronLeft color={colors.ink} size={26} />
          </TouchableOpacity>
          <Text accessibilityRole="header" style={[typeScale.section, { color: colors.ink }]}>{t('Résultats', 'Rezilta')}</Text>
        </View>
        <EmptyState
          title={t('Connecte-toi pour voir ton score', 'Konekte pou wè nòt ou')}
          description={t(
            'Sans compte, tes réponses ne sont pas enregistrées. Crée un compte gratuit pour garder tes résultats et suivre ta progression.',
            'San yon kont, repons ou yo pa sove. Kreye yon kont gratis pou kenbe rezilta ou epi swiv pwogrè ou.',
          )}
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
  const examLevel = exam ? normalizeLevel(String(exam.level ?? '')) : undefined;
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
      <View className="flex-row items-center px-4 py-3" style={{ backgroundColor: colors.bg }}>
        <TouchableOpacity
          // canGoBack() also counts the parent TAB navigator, so it was true even
          // when this is the only route here — goBack() then switched tabs and the
          // ExamLanding fallback was dead code. Judge this stack's own depth.
          onPress={() => {
            const stackRoutes = navigation.getState()?.routes ?? [];
            if (stackRoutes.length > 1) navigation.goBack();
            else navigation.reset({ index: 0, routes: [{ name: examStackRoot(navigation) as 'ExamLanding' }] });
          }}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', marginLeft: -10, marginRight: 2 }}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={t('Retour', 'Retounen')}
        >
          <ChevronLeft color={colors.ink} size={26} />
        </TouchableOpacity>
        <Text accessibilityRole="header" style={[typeScale.section, { color: colors.ink }]}>{t('Résultats', 'Rezilta')}</Text>
      </View>

      {/* Celebration burst for a passing result (skipped under reduce-motion) */}
      {Math.round(percentage) >= 70 && !pendingOnly && <Confetti />}

      <ScrollView className="flex-1" contentContainerStyle={[{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 100 }, centerColumn]}>
        {/* The paper */}
        {result ? (
          <Text style={[typeScale.meta, { color: colors.muted, marginBottom: 10 }]} numberOfLines={2}>
            {[result.title, result.subject && !String(result.title ?? '').includes(result.subject) ? result.subject : '', result.level].filter(Boolean).join(' · ')}
          </Text>
        ) : null}

        {/* Verdict + stats row (points, note /20, justes, fausses) */}
        <ScoreCard
          percentage={Math.round(percentage)}
          pendingOnly={pendingOnly}
          scored={scored}
          maxScore={maxScore}
          correct={correct}
          incorrect={incorrect}
        />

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
            <Share2 color={colors.azure} size={16} />
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.azure }}>{t('Partager mon score', 'Pataje nòt mwen')}</Text>
          </Pressable>
        )}

        {/* Submitted offline: graded on the phone, waiting for the account. */}
        {result?._queued ? (
          <Fill style={{ marginTop: 20, gap: 6 }}>
            <View accessibilityLiveRegion="polite" style={{ gap: 6 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{t('En attente d’envoi', 'Ap tann pou voye')}</Text>
              <Text style={[typeScale.body, { color: colors.muted }]}>
                {t(
                  'Corrigé sur ce téléphone. Ton résultat sera envoyé à ton compte dès que tu seras connecté. C’est un entraînement : il ne compte ni pour l’Arène ni pour les classements.',
                  'Korije sou telefòn sa a. Rezilta ou ap voye sou kont ou depi ou konekte. Se yon pratik : li pa konte pou Arèn nan ni pou klasman yo.',
                )}
              </Text>
            </View>
          </Fill>
        ) : null}

        {/* Written answers not graded yet: "Correction provisoire", never a 0. */}
        {regradableCount > 0 || grading ? (
          <Fill style={{ marginTop: 20 }}>
            <View accessibilityLiveRegion="polite" style={{ gap: 10 }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 16, color: colors.ink }}>{t('Correction provisoire', 'Koreksyon pwovizwa')}</Text>
              <Text style={[typeScale.body, { color: colors.muted }]}>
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
                  icon={<RefreshCw color={colors.ink} size={16} />}
                  label={t('Corriger maintenant', 'Korije kounye a')}
                  accessibilityLabel={t('Corriger maintenant', 'Korije kounye a')}
                  style={{ alignSelf: 'flex-start', backgroundColor: colors.bg }}
                />
              ) : null}
            </View>
          </Fill>
        ) : null}

        {contentChanged && (
          <Text style={[typeScale.meta, { color: colors.muted, marginTop: 16 }]}>
            {t(
              'Cette épreuve a été corrigée après votre passage. Votre score est conservé, mais la correction question par question n’est plus disponible.',
              'Yo korije egzamen sa a apre ou te fè l. Nòt ou a rete, men koreksyon kesyon pa kesyon an pa disponib ankò.',
            )}
          </Text>
        )}

        {/* Mastery by section — one sheet of rows */}
        {questions.length > 0 && (() => {
          const mastery = computeMastery(questions, answers, gradedResults);
          if (mastery.length <= 1) return null;
          return (
            <View style={{ marginTop: 32 }}>
              <SectionHead title={t('Par partie', 'Pa pati')} />
              <Sheet>
                {mastery.map((m) => (
                  <MasteryBar key={m.section} section={m.section} pct={m.pct} correct={m.correct} total={m.total} />
                ))}
              </Sheet>
            </View>
          );
        })()}

        {/* Question review — each question a row of one sheet, its correction under it */}
        {questions.length > 0 && (
          <View style={{ marginTop: 32 }}>
            <SectionHead title={t('Correction', 'Koreksyon')} />
            <Tabs<'all' | 'wrong' | 'correct'>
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
                <Text style={[typeScale.body, { color: colors.faint }]}>{t('Aucune question dans ce filtre.', 'Pa gen kesyon nan filt sa a.')}</Text>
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
                  />
                );
              })}
              </Sheet>
            )}
          </View>
        )}

        {/* Handoff into the XP loop — an exam just finished is the moment a
            content-only user is most likely to try the Défi (falls back to
            the ×2 weekly game once today's défi is done). */}
        <View style={{ marginTop: 32 }}>
          <DefiHandoffCard showWeeklyWhenDone />
        </View>

        {/* Actions — one solid primary, the rest a text link */}
        <View style={{ marginTop: 28, gap: 6, alignItems: 'center' }}>
          <Button
            onPress={() => { tapMedium(); navigation.replace('ExamTake', { level, examId, autostart: true }); }}
            variant="primary"
            size="lg"
            fullWidth
            icon={<RefreshCw color="#fff" size={18} />}
            accessibilityLabel={t('Recommencer', 'Rekòmanse')}
            label={t('Recommencer', 'Rekòmanse')}
            style={{ borderRadius: 10 }}
          />
          <View style={{ minHeight: 44, justifyContent: 'center' }}>
            <TextLink
              onPress={() => { tapLight(); navigation.navigate('ExamBrowser', { level }); }}
              accessibilityLabel={t("Voir d'autres examens", 'Wè lòt egzamen')}
              label={t("Voir d'autres examens", 'Wè lòt egzamen')}
            />
          </View>
        </View>
      </ScrollView>
    </SafeAreaView>
    </ExplainProvider>
  );
}
