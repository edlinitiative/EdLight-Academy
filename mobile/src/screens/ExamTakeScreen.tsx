import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, TextInput,
  Alert, BackHandler, KeyboardAvoidingView, Platform, Dimensions, AppState,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { subjectBreakdownOf } from '../utils/examReadiness';
import { dailyDoneKey, localDateKey, dailyCountsAsDone, dailyDoneRecord } from '../utils/dailyPractice';
import { markPlanDayDone, scheduleSittingAlerts, cancelSittingAlerts } from '../services/notificationService';
import { clockOf, snapshotOf, DEADLINE_GRACE_MS, type BacBlancTakeParam } from '../utils/bacBlanc';
import { readSession, startSitting, recordHandIn, abandonSitting } from '../services/bacBlancStore';
import { handInExpiredPapers, chaptersAt, claimHandIn } from '../services/bacBlancHandIn';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { RouteProp, useNavigation, useRoute, useFocusEffect } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { LinearGradient } from 'expo-linear-gradient';
import { Check, X, ChevronLeft, ArrowRight, Send, Clock, Lightbulb, SkipForward, RotateCcw, Eye, Bookmark } from 'lucide-react-native';
import { useSavedQuestions, savedKeyOf } from '../hooks/useSavedQuestions';
import { fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { withoutUnanswerable, remapIndexed, remapPosition } from '../utils/gradable';
import { noteAnswered } from '../hooks/useDailyPractice';
import { examHeading } from '../../../shared/examNaming';
import { flattenQuestions, normalizeLevel, normalizeSubject, normalizeExamTitle, normalizeYear, examTitleParts, subjectDisplayName, stripExamHallBoilerplate, subjectFromText, gradeSingleQuestion } from '../utils/examUtils';
// A section's task minus the exam-hall rules; a copied question's baked consigne / text.
import { sectionTask, practiceTask, contextOf } from '../utils/questionContext';
import { gradeExamPendingEssays } from '../../../shared/essayRegrade';
import { startEssayGrading } from '../services/essayGrading';
import { loadExamAttemptDraft, saveExamAttemptDraft, commitExamSubmission } from '../services/examAttempts';
import { lockAssessment, unlockAssessment } from '../services/assessmentLock';
import { recordPlanEvent } from '../services/planEvents';
import { examDraftKey, readLocalExamDraft, pickResumeDraft, draftPosition, settleWithin, matchesContentVersion, contentVersionStamp } from '../../../shared/examDraft';
import { examSubmitOpId } from '../../../shared/offlineExamSync';
import { outbox, queueExamSubmission } from '../services/writeOutbox';
import { hasPackedExam } from '../services/offlinePacks';
import { recordReview } from '../services/reviewService';
import useStore from '../contexts/store';
import { useColors, useTheme, typeScale, fonts } from '../theme/theme';
import PressableScale from '../components/ui/PressableScale';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapMedium, success as hapticSuccess } from '../utils/haptics';
import { normalizeOptions } from '../utils/examOptions';
import { LoadingState, ErrorState } from '../components/StateViews';
import MathText, { OptionMath } from '../components/MathText';
import ExamFigure from '../components/ExamFigure';
import ExamAnswerInput, { looksMathy } from '../components/ExamAnswerInput';
import ScaffoldAnswer, { usesScaffold, scaffoldNeedsMath, MATH_SUBJECTS, ScaffoldDemarche } from '../components/ScaffoldAnswer';
import FillBlankAnswer, { InlineFillBlank, countBlanks, numberBlanks } from '../components/FillBlankAnswer';
import ConditionBuilder from '../components/ConditionBuilder';
import QuestionView from '../components/question/QuestionView';
import SessionFooter from '../components/question/SessionFooter';
import ExamOverview, { ExamSectionSummary } from '../components/ExamOverview';
import ExamSectionContext from '../components/ExamSectionContext';
import ExamQuestionGrid from '../components/ExamQuestionGrid';
import { MultiSelectAnswer, MatchingAnswer, hasStructuredMatching } from '../components/ExamChoiceInputs';
import ProofAnswer from '../components/ProofAnswer';
import TaskAnswer, { WritingAnswer } from '../components/question/TaskAnswer';
import { isRealEssay, parseReorderAnswer, taskOf, type Task } from '../../../shared/question/task';
import { quantityLabel, splitEnumerations } from '../../../shared/question/layout';
import { sharedStemOf } from '../../../shared/question/sharedStem';
import { OptionRow } from '../components/ExamBits';
import { BottomFade, Fill, TextLink } from '../components/bd';
import ImmediateFeedback from '../components/ImmediateFeedback';
import { buildDiagnosticSummary, saveDiagnosticSummary } from '../utils/diagnosticSummary';
import { TRACK_COEFFICIENTS } from '../config/trackConfig';
import { recordExamOutcomes, examOutcomeRows, examSkillContext, recordSkippedQuestion, skipsToRecord, recordGuess } from '../services/examOutcomes';
import SessionTrack, { markOfStatus } from '../components/question/SessionTrack';
import { answerFormatExample, optionGroupTypeset } from '../utils/autoMath';
import { summarizeSession, tomorrowLine, planNextKey, type SessionSummary } from '../utils/sessionSummary';
import { canRetry, canMarkGuess, teachPhase, answersForGrading, lessonForChapter, lessonLinkLabel, practiceSubmitBlocked, practiceSubmitPrompt, type SubmitPrompt, retestAllowed, insertAfterInPaper, shiftIndexed, shiftIndices, reaskAllowed, reaskInsertAfter, reaskCounts, plannedProgress, plannedTrack, isPlannedQuestion, plannedScore, type LessonLink } from '../utils/teachLoop';
import { hintForDisplay } from '../utils/hintText';
import { mathOptionLabel } from '../utils/optionMath';
import LessonRevisitSheet from '../components/LessonRevisitSheet';
import { useCourses } from '../hooks/useData';
import { skillsOf } from '../services/skillStore';
import { isSubjectSkillId, MIXED_CONTEXTS } from '../utils/skills';
import { chapterInfo, chaptersOfQuestion } from '../data/questionChapters';
import { isDailyExamId } from '../utils/dailyPractice';
import { prepareSimilar, usePracticeRunner, levelIdOf, diagnosticDoneKey, pickRetest, draftOwnerFor } from '../hooks/usePracticeSessions';
import { practiceKindOf, questionKey, type QuestionCandidate } from '../utils/similarQuestions';
import { buildEssayGradeBody } from '../../../shared/essayRegrade';
import { postEssayForGrading } from '../services/essayGrading';
import EssayWorkshop, { emptyWorkshop, type WorkshopState } from '../components/essay/EssayWorkshop';
import { isProofQuestion } from '../../../shared/proofQuestion';
import { isAnswerFilled } from '../utils/answerFilled';
import { ExamsParamList } from '../navigation/ExamsNavigator';
import { compileQuestion, isSerializable, responseToStored, storedToResponse } from '../utils/question';
import { CORNER } from '../theme/theme';
import Icon from '../components/ui/Icon';

type Route = RouteProp<ExamsParamList, 'ExamTake'>;
type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamTake'>;

type Answer = string | string[] | null;

// Fixed item widths so the auto-scroll offset can be computed without
// measuring: dot 36 + 8 gap, section chip 30 + 8 gap.
const NAV_DOT_W = 44;
/** A section divider: 1pt rule + its 8pt gap. */
const NAV_SEP_W = 9;

function QuestionNav({ current, total, answers, sections, onGoto }: {
  current: number;
  total: number;
  answers: Record<number, Answer>;
  sections: { title: string; start: number; end: number }[];
  onGoto: (i: number) => void;
}) {
  const colors = useColors();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const scrollRef = useRef<ScrollView>(null);

  // Keep the active question centered as the student navigates.
  useEffect(() => {
    // Dividers render for every section EXCEPT the first, so they only shift
    // the centring for boundaries the rail has actually passed.
    const sepsBefore = sections.filter((sec, idx) => idx > 0 && sec.start <= current).length;
    const itemCenter = sepsBefore * NAV_SEP_W + current * NAV_DOT_W + 16 + 18;
    const x = itemCenter - Dimensions.get('window').width / 2;
    scrollRef.current?.scrollTo({ x: Math.max(0, x), animated: true });
  }, [current, sections]);

  const items: React.ReactNode[] = [];
  for (let i = 0; i < total; i++) {
    const sectionIdx = sections.findIndex((s) => s.start === i);
    // A section boundary is a DIVIDER, not a token. It used to render the
    // section's numeral in a chip the same size and colour family as a question
    // pill, so a sectioned paper's rail read "1 1 2 2 3 4 5 6 3" — the numbers
    // looked duplicated and meant nothing to the student. The section's identity
    // is already announced above the question by ExamSectionContext ("NOUVELLE
    // SECTION / PARTIE A"); all the rail has to carry is the grouping.
    if (sectionIdx > 0) {
      items.push(
        <View
          key={`sep${sectionIdx}`}
          accessibilityElementsHidden
          importantForAccessibility="no"
          style={{
            width: 1,
            height: 18,
            marginRight: 8,
            alignSelf: 'center',
            backgroundColor: colors.border,
          }}
        />,
      );
    }
    const answered = isAnswerFilled(answers[i]);
    const active = i === current;
    items.push(
      <PressableScale
        key={i}
        onPress={() => onGoto(i)}
        pressedScale={0.97}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        accessibilityLabel={`${t('Question', 'Kesyon')} ${i + 1}, ${active ? t('active', 'aktif') : answered ? t('répondue', 'reponn') : t('sans réponse', 'san repons')}`}
        hitSlop={{ top: 4, bottom: 4 }}
        style={{
          width: 36,
          height: 36,
          alignItems: 'center',
          justifyContent: 'center',
          marginRight: 8,
          // The open question: ink number on a 2pt ink-blue underline.
          // Answered: ink on a surface fill. Unanswered: muted.
          borderBottomWidth: 2,
          borderBottomColor: active ? colors.azure : 'transparent',
          // Answered (and not open): a surface fill marks it done.
          backgroundColor: answered && !active ? colors.surface : 'transparent',
        }}
      >
        <Text style={{ fontFamily: active ? fonts.heading : fonts.bold, fontSize: 15, color: active || answered ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>
          {i + 1}
        </Text>
      </PressableScale>,
    );
  }

  return (
    <View>
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 4 }}
      >
        {items}
      </ScrollView>
      {/* Trailing fade: more questions continue past the edge. */}
      <LinearGradient
        pointerEvents="none"
        colors={[`${colors.bg}00`, colors.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={{ position: 'absolute', top: 0, bottom: 0, right: 0, width: 40 }}
      />
    </View>
  );
}



/** h:mm:ss / m:ss, as the web's exam timer prints it. */
export function formatTime(total: number): string {
  const s = Math.max(0, Math.floor(total));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}` : `${m}:${String(sec).padStart(2, '0')}`;
}

function MCQQuestion({ question, answer, onAnswer, isCreole, toneOf }: {
  question: any;
  answer: Answer;
  onAnswer: (a: Answer) => void;
  isCreole: boolean;
  /** Once checked (immediate feedback): the row's correction tint. */
  toneOf?: (value: string, selected: boolean) => 'ok' | 'bad' | undefined;
}) {
  const colors = useColors();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const entries = normalizeOptions(question?.options ?? question?.choices);

  // No usable options → let the student type the answer instead of crashing.
  if (entries.length === 0) {
    return (
      <View style={{ gap: 8 }}>
        <Text style={[typeScale.caption, { color: colors.muted }]}>{t('Options non disponibles. Écris ta réponse :', 'Opsyon pa disponib. Ekri repons ou :')}</Text>
        <OpenQuestion answer={answer} onAnswer={onAnswer} isCreole={isCreole} />
      </View>
    );
  }

  // R26: one voice per question. When any option needs math, every option
  // of the question is typeset (numbers too), never a sans row next to a
  // KaTeX one.
  const science = /Phys|Chim/.test(String((question as any)?.subject ?? ''));
  const shownLabels = entries.map((e) => quantityLabel(String(e.label), science) ?? String(e.label));
  const typesetGroup = optionGroupTypeset(shownLabels);

  // Quiet fill rows; the chosen one takes the ink-blue tint. No outlines,
  // no letter circles, no shadows.
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {entries.map(({ key, label, value }, idx) => {
        const selected =
          answer === value ||
          answer === label ||
          (typeof answer === 'string' && answer.toLowerCase() === key.toLowerCase()) ||
          (Array.isArray(answer) && (answer.includes(value) || answer.includes(label)));
        return (
          <OptionRow
            key={idx}
            letter={key.toUpperCase()}
            // The prompt's math voice: "−4𝑖", not "-4i" (utils/optionMath).
            label={mathOptionLabel(shownLabels[idx])}
            labelNode={typesetGroup ? <OptionMath label={shownLabels[idx]} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} /> : undefined}
            accessibilityLabel={`${key.toUpperCase()}. ${String(label)}`}
            selected={selected}
            tone={toneOf?.(value, selected)}
            onPress={() => onAnswer(value)}
          />
        );
      })}
    </View>
  );
}

function OpenQuestion({ answer, onAnswer, placeholder, minHeight = 120, isCreole = false }: {
  answer: Answer;
  onAnswer: (a: Answer) => void;
  placeholder?: string;
  minHeight?: number;
  isCreole?: boolean;
}) {
  const colors = useColors();
  const { isDark } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const resolvedPlaceholder = placeholder ?? t('Ta réponse', 'Repons ou');
  const value = Array.isArray(answer) ? answer.join(', ') : String(answer ?? '');
  return (
    <TextInput
      style={{
        // Filled field, no border (focus shows as the caret).
        backgroundColor: colors.surface,
        borderRadius: CORNER,
        padding: 14,
        fontSize: 16,
        lineHeight: 22,
        color: colors.ink,
        minHeight,
      }}
      keyboardAppearance={isDark ? 'dark' : 'light'}
      value={value}
      onChangeText={onAnswer}
      multiline
      textAlignVertical="top"
      placeholder={resolvedPlaceholder}
      placeholderTextColor={colors.faint}
    />
  );
}

function TrueFalseQuestion({ answer, onAnswer, isCreole, toneOf }: {
  answer: Answer; onAnswer: (a: Answer) => void; isCreole: boolean;
  toneOf?: (value: string, selected: boolean) => 'ok' | 'bad' | undefined;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  // `value` is the stored/graded answer (kept in French so grading is unaffected);
  // `label` is display-only.
  const opts = [
    { value: 'Vrai', label: t('Vrai', 'Vre') },
    { value: 'Faux', label: t('Faux', 'Fo') },
  ];
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8 }}>
      {opts.map(({ value, label }) => (
        <View key={value} style={{ flex: 1 }}>
          <OptionRow label={label} center selected={answer === value} tone={toneOf?.(value, answer === value)} onPress={() => onAnswer(value)} />
        </View>
      ))}
    </View>
  );
}

function cleanHint(raw: unknown): string {
  return String(raw ?? '')
    .replace(/<br\s*\/?>/gi, ' ')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\*\*/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Progressive hint reveal. The authored `hints` are the real guidance for a
 * question (the "démarche"), shown on demand so students try first — one hint
 * at a time. Reset per question via a `key` on the caller side.
 */
export function hintList(hints: any): string[] {
  return (Array.isArray(hints) ? hints : []).map(cleanHint).filter(Boolean);
}

function ExamHint({ hints, isCreole, shown: shownProp, onShown, onReveal }: {
  hints?: any;
  isCreole: boolean;
  /** Controlled (practice sets): the trigger is the hint icon on the verdict line. */
  shown?: number;
  onShown?: (n: number) => void;
  /** R22: called as a newly opened hint lays out, so the screen scrolls it into view. */
  onReveal?: () => void;
}) {
  const colors = useColors();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const clean = hintList(hints);
  const [own, setOwn] = useState(0);
  const controlled = shownProp != null;
  const shown = controlled ? shownProp : own;
  const setShown = (f: (n: number) => number) => (controlled ? onShown?.(f(shown)) : setOwn(f));
  // A hint just opened: follow its layout for a moment (a typeset hint grows
  // once KaTeX has measured it), then stop, so later reflows never yank.
  const revealUntil = useRef(0);
  useEffect(() => {
    if (shown > 0) revealUntil.current = Date.now() + 1500;
  }, [shown]);
  if (clean.length === 0) return null;
  if (controlled && shown === 0) return null;

  // Folded: one quiet text button.
  if (shown === 0) {
    return (
      // r11: a fixed 24pt from the last input to the link on every question
      // (TextLink's own 10pt hitSlop keeps the touch target).
      <View style={{ marginTop: 12, alignSelf: 'flex-start' }}>
        <TextLink
          style={{ fontSize: 15, lineHeight: 20 }}
          label={t('Indice', 'Endis')}
          accessibilityLabel={t('Voir un indice', 'Wè yon endis')}
          onPress={() => setShown(() => 1)}
        />
      </View>
    );
  }

  // R22: only the newest hint ("Indice 2/3"), not a growing numbered list;
  // the box takes the app's one corner.
  const newest = clean[Math.min(shown, clean.length) - 1];
  return (
    <Fill style={{ marginTop: 24, gap: 8, padding: 16, borderRadius: CORNER }}>
      <View onLayout={() => { if (onReveal && Date.now() < revealUntil.current) onReveal(); }} style={{ gap: 8 }}>
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.muted }}>
          {clean.length > 1 ? `${t('Indice', 'Endis')} ${Math.min(shown, clean.length)}/${clean.length}` : t('Indice', 'Endis')}
        </Text>
        {/* "tu", without the author's own "1." (utils/hintText). */}
        <MathText key={shown} text={hintForDisplay(newest, isCreole)} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
      </View>
      {shown < clean.length ? (
        <View style={{ alignSelf: 'flex-start', minHeight: 36, justifyContent: 'center' }}>
          <TextLink label={t('Indice suivant', 'Endis swivan')} onPress={() => setShown((s) => s + 1)} />
        </View>
      ) : null}
    </Fill>
  );
}

/** "est Df = ………" → keep "Df = ………" together (NBSP before and after "="). */
function keepBlankTogether(text: string): string {
  return String(text ?? '').replace(/(\S+) = ?(?=(?:\.{3,}|…|_{3,}))/g, '$1\u00A0=\u00A0');
}

/** Whole seconds left before a wall-clock deadline (Bac blanc sitting), never negative. */
const remainingSeconds = (deadlineMs: number, now: number = Date.now()) => Math.max(0, Math.ceil((deadlineMs - now) / 1000));

export default function ExamTakeScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const { level, examId } = route.params;
  const { user, recordActivity, clearActivity, setFocusMode, language, track } = useStore();
  // Bac blanc sitting (Mon Bac phase 2): wall-clock deadline, no pause, no
  // help during the paper, handed in by the clock (also on the next open).
  // Signed-in only; without the param nothing changes.
  const bacBlanc: BacBlancTakeParam | null = (user?.uid ? (route.params as { bacBlanc?: BacBlancTakeParam } | undefined)?.bacBlanc : null) ?? null;
  // The sitting's deadline (ms), once read from the session; null = untimed or not a Bac blanc.
  const deadlineRef = useRef<number | null>(null);
  // Held while this screen sits the paper, so the hub's auto hand-in never
  // submits it a second time underneath (services/bacBlancHandIn claimHandIn).
  const sittingClaimRef = useRef<(() => void) | null>(null);
  useEffect(() => () => { sittingClaimRef.current?.(); sittingClaimRef.current = null; }, []);
  const colors = useColors();
  const centerColumn = useContentContainerStyle('readable');
  const insets = useSafeAreaInsets();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  // "À revoir": the bookmark in the top bar saves the current question.
  const saved = useSavedQuestions();
  // "3 de plus comme celle-ci" sets are short side trips: they must not take
  // over (or clear) the Home "Reprendre" card of the paper they came from.
  const sideTrip = practiceKindOf(examId) === 'similar';
  // Flat indices whose outcome already reached the skill model / review pile
  // (immediate mode records on "Vérifier"; submit records the rest once).
  const recordedRef = useRef<Set<number>>(new Set());
  const similar = usePracticeRunner();
  // The skill map as the run began: the session result says what moved.
  const [skillsBefore] = useState(() => skillsOf(user?.uid));
  // Practice sets: hints revealed per question (the trigger is an icon on the verdict line).
  const [hintsShown, setHintsShown] = useState<Record<number, number>>({});
  // R22: the question's scroll, so a newly opened hint is brought into view
  // above the footer (it used to open half under the bottom bar).
  const questionScrollRef = useRef<ScrollView>(null);
  // A row being dragged into order holds the page still.
  const [dragging, setDragging] = useState(false);
  const revealHint = useCallback(() => {
    requestAnimationFrame(() => questionScrollRef.current?.scrollToEnd({ animated: true }));
  }, []);
  // Teach on a mistake (utils/teachLoop): "Réessayer" tapped, the first try's
  // answer it replaced (the one graded at submission), the second try's
  // result (shown, never recorded), "Voir la réponse".
  const [retried, setRetried] = useState<Record<number, true>>({});
  const [firstTry, setFirstTry] = useState<Record<number, Answer>>({});
  const [secondResults, setSecondResults] = useState<Record<number, any>>({});
  const [revealed, setRevealed] = useState<Record<number, true>>({});
  // The reading text the student opened (ExamSectionContext passageKey): it
  // stays open on the next questions that share it.
  const [openPassageKey, setOpenPassageKey] = useState<string | null>(null);
  // "C'était au hasard" tapped (services/examOutcomes recordGuess), per question.
  const [guessed, setGuessed] = useState<Record<number, true>>({});
  const retryOpenRef = useRef<Record<number, boolean>>({});
  retryOpenRef.current = Object.fromEntries(Object.keys(retried).map((k) => [k, !secondResults[Number(k)] && !revealed[Number(k)]]));
  // "Revoir la leçon": the lesson sheet over this screen, the re-test being
  // fetched while it is open (served next on return), the questions already
  // re-tested in this run (once each).
  const [revisit, setRevisit] = useState<LessonLink | null>(null);
  // A practice set's in-screen submit confirmation (practiceSubmitPrompt).
  const [submitAsk, setSubmitAsk] = useState<SubmitPrompt | null>(null);
  const retestRef = useRef<{ after: number; key: string; pick: Promise<QuestionCandidate | null> } | null>(null);
  const retestedRef = useRef<Set<string>>(new Set());
  // "Passer" taps, in order. Recorded at submission only (skipsToRecord):
  // never for an abandoned set, at most SKIP_RECORD_CAP per set.
  const skippedRef = useRef<number[]>([]);
  const { data: courses } = useCourses();

  const [exam, setExam] = useState<any | null>(null);
  // Version stamp saved on drafts/results (see shared/examDraft matchesContentVersion).
  const examStampRef = useRef<{ content_version?: string }>({});
  examStampRef.current = contentVersionStamp(exam);
  const [questions, setQuestions] = useState<any[]>([]);
  // Latest paper and questions for work that resolves after an await (a
  // re-ask or a lesson re-test inserted while the student moves on).
  const examRef = useRef<any | null>(exam);
  examRef.current = exam;
  const questionsRef = useRef<any[]>(questions);
  questionsRef.current = questions;
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [currentIdx, setCurrentIdx] = useState(0);
  // Moving to another question drops a pending submit confirmation.
  useEffect(() => { setSubmitAsk(null); }, [currentIdx]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  // Bumped by the error-state retry button to re-run the fetch effect.
  const [retryCount, setRetryCount] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  // 'overview' shows the exam intro; 'questions' is the live question flow.
  // Coming from ExamOverviewScreen (or a resume card) sets `autostart` — that
  // intro was already shown as a real page, so we drop straight in.
  const [phase, setPhase] = useState<'overview' | 'questions'>(
    route.params?.autostart ? 'questions' : 'overview',
  );
  const [hasDraft, setHasDraft] = useState(false);
  const [gridOpen, setGridOpen] = useState(false);
  // "Résultat immédiat" (web parity): each answer is checked and LOCKED as the
  // student goes; the results are kept and reused at submission. 'end' is the
  // classic paper. Chosen on the overview, restored from a draft.
  const [feedbackMode, setFeedbackMode] = useState<'immediate' | 'end'>(bacBlanc ? 'end' : route.params?.feedbackMode ?? 'end');
  const feedbackModeRef = useRef(feedbackMode);
  feedbackModeRef.current = feedbackMode;
  const [questionResults, setQuestionResults] = useState<Record<number, any>>({});
  const questionResultsRef = useRef(questionResults);
  questionResultsRef.current = questionResults;
  const [checking, setChecking] = useState<number | null>(null);
  // Essay workshop state per question (plan, step, practice feedback). Process,
  // not answer: saved with the draft as `essayWorkshop`, never graded.
  const [essayWork, setEssayWork] = useState<Record<number, WorkshopState>>({});
  const essayWorkRef = useRef(essayWork);
  essayWorkRef.current = essayWork;
  // The countdown, as on the web (ExamTake `secondsLeft`): it starts at the
  // paper's duration, travels with the draft so a resume (on either device)
  // continues it, and submits the paper at 0:00. Null = untimed paper.
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const secondsLeftRef = useRef<number | null>(null);
  secondsLeftRef.current = secondsLeft;
  // Last autosave outcome, shown under the title like the web's save chip.
  const [saveState, setSaveState] = useState<{ kind: 'saved'; at: number } | { kind: 'failed' } | null>(null);
  const draftIdxRef = useRef<number | null>(null);
  const draftTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  // Latest answers / position, so the unmount flush saves what's on screen.
  const answersRef = useRef(answers);
  answersRef.current = answers;
  const currentIdxRef = useRef(currentIdx);
  currentIdxRef.current = currentIdx;
  // Persisted with the draft so resume surfaces can show "4/10" without
  // refetching the whole paper.
  const questionCountRef = useRef(0);
  questionCountRef.current = questions.length;
  // Set once the exam is submitted so a late autosave can't revert the doc
  // back to `in_progress`.
  const submittedRef = useRef(false);
  // True when this paper opened from a downloaded revision pack (telemetry).
  const fromPackRef = useRef(false);

  // Only a real, playable exam is worth a full-screen takeover.
  const examReady = !loading && !error && !!exam && questions.length > 0;

  // Hide the floating tab bar while taking an exam so it never covers the
  // question navigation / submit controls. Restored when leaving the screen.
  // Gated on `examReady`: entering focus mode unconditionally turned a failed
  // or empty exam into a hard dead end — no tab bar, no back button, nothing
  // but an error message. While the exam can't be taken, the tabs stay up.
  useFocusEffect(
    useCallback(() => {
      if (!examReady) return;
      setFocusMode(true);
      return () => setFocusMode(false);
    }, [setFocusMode, examReady]),
  );

  const localDraftKey = examDraftKey(examId);
  // Who the device mirror belongs to: the account, or a guest taking the
  // diagnostic (local only, R12: the guest's half-done diagnostic resumes and
  // Home / Examens say "Q 7/20"). Other guest papers keep no draft.
  const draftOwner = draftOwnerFor(user?.uid, exam);

  // Save the current draft immediately (used by the 10s timer, the final flush
  // on unmount/blur, and the AppState background handler). No-op after submit or
  // before the question phase. Writes a synchronous-ish AsyncStorage mirror in
  // addition to Firestore: when the OS backgrounds then KILLS the app, the
  // debounced/unmount Firestore write may never complete, but the local mirror
  // persists and is preferred on next load when newer.
  const flushDraft = useCallback(() => {
    if (!draftOwner || submittedRef.current || phaseRef.current !== 'questions') return;
    // Bac blanc: answers saved after the deadline are ignored (the clock handed the paper in).
    if (deadlineRef.current != null && Date.now() > deadlineRef.current + DEADLINE_GRACE_MS) return;
    const sitting = bacBlanc ? { bacBlanc, ...(deadlineRef.current != null ? { deadlineMs: deadlineRef.current } : {}) } : {};
    const payload = {
      // Owner of this mirror: on a shared phone it is only ever restored into
      // this account, never into the next student's (P0 validation).
      uid: draftOwner,
      answers: answersRef.current,
      currentIdx: currentIdxRef.current,
      // Stored so a resume surface can say "4/10" without refetching the paper
      // (the Home "Examen en cours" card reads this).
      questionCount: questionCountRef.current,
      ...(secondsLeftRef.current != null ? { secondsLeft: secondsLeftRef.current } : {}),
      ...(Object.keys(essayWorkRef.current).length ? { essayWorkshop: essayWorkRef.current } : {}),
      feedbackMode: feedbackModeRef.current,
      questionResults: feedbackModeRef.current === 'immediate' ? questionResultsRef.current : {},
      status: 'in_progress',
      updated_at_ms: Date.now(),
      ...sitting,
      ...examStampRef.current,
    };
    AsyncStorage.setItem(localDraftKey, JSON.stringify(payload)).catch(() => {});
    if (!user?.uid) return; // a guest's diagnostic: the device mirror only
    saveExamAttemptDraft(user.uid, examId, {
      answers: answersRef.current,
      currentIdx: currentIdxRef.current,
      // Same index under the web's field name (cross-device resume position).
      currentQ: currentIdxRef.current,
      questionCount: questionCountRef.current,
      // Same field name as the web, so the clock resumes on either device.
      ...(secondsLeftRef.current != null ? { secondsLeft: secondsLeftRef.current } : {}),
      // Same field as the web's essay workshop (plan + practice rounds).
      ...(Object.keys(essayWorkRef.current).length ? { essayWorkshop: essayWorkRef.current } : {}),
      // Immediate mode: checked answers are locked, so their grades stay valid
      // (same field + compact shape as the web). Otherwise none are kept.
      feedbackMode: feedbackModeRef.current,
      questionResults: feedbackModeRef.current === 'immediate' ? questionResultsRef.current : {},
      ...sitting,
      ...examStampRef.current,
    })
      .then(() => setSaveState({ kind: 'saved', at: Date.now() }))
      .catch(() => setSaveState({ kind: 'failed' }));
  }, [user?.uid, draftOwner, examId, localDraftKey, bacBlanc?.sessionId, bacBlanc?.subject]); // eslint-disable-line react-hooks/exhaustive-deps

  // Flush when the app is backgrounded/inactivated (iOS/Android): unmount only
  // fires on in-app navigation, NOT when the user swipes the app away or the OS
  // suspends it — the most common way an in-progress exam was lost.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'background' || state === 'inactive') flushDraft();
      // Bac blanc: back in the app, the wall clock says how much time is left.
      else if (state === 'active' && deadlineRef.current != null) setSecondsLeft(remainingSeconds(deadlineRef.current));
    });
    return () => sub.remove();
  }, [flushDraft]);

  useEffect(() => {
    let active = true;
    fetchSingleExam(examId)
      .then((fetched) => {
        if (!active) return;
        // R24: a practice set never serves a question that cannot be answered
        // right (voided, key not among the options), even one built before
        // the filter: it is dropped here, the paper saved again without it,
        // and an older draft's per-question records follow (`keep`).
        const isPractice = !!(fetched?.custom || fetched?.daily || fetched?.diagnostic || fetched?.practice || practiceKindOf(examId) || isDailyExamId(examId));
        const pruned = isPractice ? withoutUnanswerable(fetched) : { paper: fetched, keep: null };
        const e = pruned.paper;
        const keep = pruned.keep;
        if (keep) void registerLocalExam(e).catch(() => {});
        setExam(e);
        hasPackedExam(examId).then((v) => { fromPackRef.current = v; }, () => {});
        const qs = flattenQuestions(e) as any[];
        setQuestions(qs);
        const durationMin = Number(e?.duration_minutes) || 0;
        // Bac blanc: the clock comes from the session's deadline (below), never from the duration or a draft.
        setSecondsLeft(durationMin > 0 && !bacBlanc ? durationMin * 60 : null);
        if (bacBlanc && user?.uid) {
          const uid = user.uid;
          (async () => {
            let session = await readSession(uid, bacBlanc.sessionId);
            let paper = session?.papers.find((x) => x.subject === bacBlanc.subject) ?? null;
            if (!active) return;
            if (!paper || paper.abandonedAtMs != null) { navigation.goBack(); return; }
            if (paper.handedInAtMs != null) { navigation.replace('ExamResults', { level, examId }); return; }
            if (paper.startedAtMs == null) {
              session = await startSitting(uid, bacBlanc.sessionId, bacBlanc.subject);
              paper = session?.papers.find((x) => x.subject === bacBlanc.subject) ?? paper;
              if (paper?.deadlineMs != null) void scheduleSittingAlerts(paper.deadlineMs, { paper: String(route.params?.paperName ?? '') || undefined });
            }
            if (!active || !paper) return;
            const clock = clockOf(paper, Date.now());
            if (clock.expired) {
              // The time ran out while away: the saved copy is handed in now, no alert.
              submittedRef.current = true;
              setSubmitting(true);
              const n = await handInExpiredPapers(uid, { track: track ?? null, only: bacBlanc }).catch(() => 0);
              // Already being handed in by the hub: wait for it (bounded).
              for (let i = 0; n === 0 && i < 30; i++) {
                const p2 = (await readSession(uid, bacBlanc.sessionId))?.papers.find((x) => x.subject === bacBlanc.subject);
                if (!p2 || p2.handedInAtMs != null) break;
                await new Promise((r) => setTimeout(r, 500));
              }
              if (active) navigation.replace('ExamResults', { level, examId });
              return;
            }
            if (!sittingClaimRef.current) sittingClaimRef.current = claimHandIn(bacBlanc.sessionId, bacBlanc.subject);
            deadlineRef.current = paper.deadlineMs ?? null;
            setSecondsLeft(paper.deadlineMs != null ? remainingSeconds(paper.deadlineMs) : null);
          })().catch(() => {});
        }
        // Show the overview NOW — the draft (a Firestore read, slow on cold
        // start) loads in the background and must not hold the spinner.
        setLoading(false);
        // Record activity so the dashboard can show "Resume where you left off".
        // Use subject + session/year (not the raw ministry header) — the year is
        // more useful and matches how the exam browser labels exams.
        const subject = e?.subject ? normalizeSubject(e.subject) : undefined;
        const lvl: string | undefined = level ?? undefined;
        const { session, year } = normalizeYear(e?.year);
        const when = session || (year ? String(year) : '');
        if (!sideTrip) recordActivity({
          type: 'exam',
          path: examId,
          level: lvl,
          title: subject || normalizeExamTitle(e) || 'Examen',
          subtitle: when || lvl || undefined,
          ts: Date.now(),
        });
        // Load draft (in-progress attempts only)
        const owner = draftOwnerFor(user?.uid, e);
        if (owner) {
          (async () => {
            let draft: any = null;
            if (user?.uid) {
              try { draft = await loadExamAttemptDraft(user.uid, examId); } catch { /* ignore */ }
            }
            // Prefer the local mirror when it's newer — a background/app-kill can
            // lose the debounced Firestore write, but the AsyncStorage mirror is
            // written on every flush and holds the true latest state.
            // Only THIS account's mirror is considered (shared phones).
            let local: any = null;
            try {
              local = readLocalExamDraft(await AsyncStorage.getItem(localDraftKey), owner);
            } catch { /* storage unavailable */ }
            draft = pickResumeDraft(draft, local);
            // A draft saved before this exam was corrected indexes other questions.
            if (draft && !matchesContentVersion(draft, e)) draft = null;
            // Saved before the unanswerable questions were dropped: re-index it.
            if (draft && keep) {
              const pos = draftPosition(draft);
              draft = {
                ...draft,
                answers: remapIndexed(draft.answers, keep),
                questionResults: remapIndexed(draft.questionResults, keep),
                essayWorkshop: remapIndexed(draft.essayWorkshop, keep),
                ...(pos != null ? { currentQ: remapPosition(pos, keep), currentIdx: remapPosition(pos, keep) } : {}),
              };
            }
            if (!active) return;
            // Restore only into a pristine session: the overview phase, or an
            // autostarted question phase where nothing has been touched yet.
            // Never clobber answers the student typed while the read resolved.
            const pristine = phaseRef.current === 'overview'
              || (Object.keys(answersRef.current).length === 0 && currentIdxRef.current === 0);
            if (!pristine) return;
            if (draft) {
              const answerCount = draft.answers ? Object.keys(draft.answers).length : 0;
              if (answerCount > 0) { setAnswers(draft.answers as any); setHasDraft(true); }
              // Restore the saved position even with no answers yet (e.g. read
              // ahead on essay questions), so Reprendre lands on the right one.
              // draftPosition also reads the web's `currentQ`.
              if (!bacBlanc && (draft.feedbackMode === 'immediate' || draft.feedbackMode === 'end')) setFeedbackMode(draft.feedbackMode);
              if (!bacBlanc && draft.feedbackMode === 'immediate' && draft.questionResults && typeof draft.questionResults === 'object') {
                setQuestionResults(draft.questionResults as Record<number, any>);
              }
              if (draft.essayWorkshop && typeof draft.essayWorkshop === 'object') {
                setEssayWork(draft.essayWorkshop as Record<number, WorkshopState>);
              }
              if (!bacBlanc && typeof draft.secondsLeft === 'number' && draft.secondsLeft >= 0 && Number(e?.duration_minutes) > 0) {
                setSecondsLeft(draft.secondsLeft);
              }
              const pos = draftPosition(draft);
              if (pos != null && pos > 0) {
                draftIdxRef.current = pos;
                setHasDraft(true);
                // With autostart we're already past handleStart (which normally
                // applies the saved position) — jump there directly.
                if (phaseRef.current === 'questions' && pos < qs.length) {
                  setCurrentIdx(pos);
                }
              }
            }
          })();
        }
      })
      .catch(() => { if (active) { setError(true); setLoading(false); } });
    return () => { active = false; };
  }, [examId, user?.uid, retryCount]);

  // Retry from the error/empty state: clear the failure and re-run the fetch.
  const retryLoad = useCallback(() => {
    setError(false);
    setLoading(true);
    setRetryCount((n) => n + 1);
  }, []);

  // Sandra stays away from an open paper, including after leaving this screen.
  // Practice sets are not exams (they carry "Explique-moi"). The lock outlives
  // the screen and expires by itself.
  useEffect(() => {
    if (!examReady || phase !== 'questions' || submittedRef.current) return;
    if (exam?.daily || exam?.diagnostic || exam?.practice || practiceKindOf(examId) || isDailyExamId(examId)) return;
    const left = (secondsLeftRef.current ?? 0) * 1000;
    lockAssessment(`exam:${examId}`, 'exam', Date.now() + Math.max(30 * 60 * 1000, left));
  }, [examReady, phase, examId, answers, currentIdx]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-save draft every 10s (only while actually taking the exam)
  useEffect(() => {
    if (!draftOwner || questions.length === 0 || phase !== 'questions') return;
    draftTimer.current = setTimeout(flushDraft, 10000);
    return () => { if (draftTimer.current) clearTimeout(draftTimer.current); };
  }, [answers, currentIdx, essayWork, questionResults, draftOwner, examId, questions.length, phase, flushDraft]);

  // The clock runs only while the questions are on screen; a Bac blanc
  // sitting reads the wall clock (leaving the app never stops it).
  const timed = secondsLeft != null;
  useEffect(() => {
    if (phase !== 'questions' || !timed) return;
    const id = setInterval(() => {
      const deadline = deadlineRef.current;
      if (deadline != null) setSecondsLeft(remainingSeconds(deadline));
      else setSecondsLeft((s) => (s == null ? s : Math.max(0, s - 1)));
    }, 1000);
    return () => clearInterval(id);
  }, [phase, timed]);

  // Time is up: hand the paper in as it stands, like the web at 0:00 (no
  // "N unanswered" prompt — there is no time left to act on it).
  const doSubmitRef = useRef<() => void>(() => {});
  useEffect(() => {
    if (phase === 'questions' && secondsLeft === 0 && !submittedRef.current) {
      Alert.alert(t('Temps écoulé', 'Tan an fini'), t('Ta copie est remise automatiquement.', 'Kopi ou remèt otomatikman.'));
      doSubmitRef.current();
    }
  }, [secondsLeft, phase]); // eslint-disable-line react-hooks/exhaustive-deps

  // Final flush on unmount/blur: the 10s debounce is cleared when leaving, so
  // edits made within 10s of exiting would otherwise be lost.
  useEffect(() => () => { flushDraft(); }, [flushDraft]);

  // Android back button
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (phaseRef.current === 'overview') {
        navigation.goBack();
      } else {
        handleBack();
      }
      return true;
    });
    return () => sub.remove();
  }, [answers]);

  function handleBack() {
    if (bacBlanc) {
      // Bac blanc: leaving keeps the clock running; "Abandonner" ends the paper (no note).
      Alert.alert(
        t('Quitter l\'épreuve ?', 'Kite eprèv la ?'),
        t('Le chrono continue.', 'Kwonomèt la kontinye.'),
        [
          { text: t('Continuer', 'Kontinye'), style: 'cancel' },
          { text: t('Quitter', 'Kite'), onPress: () => { flushDraft(); navigation.goBack(); } },
          {
            text: t('Abandonner l\'épreuve', 'Abandone eprèv la'), style: 'destructive',
            onPress: () => {
              submittedRef.current = true;
              void abandonSitting(user?.uid, bacBlanc.sessionId, bacBlanc.subject);
              void cancelSittingAlerts();
              AsyncStorage.removeItem(localDraftKey).catch(() => {});
              if (!sideTrip) clearActivity();
              navigation.goBack();
            },
          },
        ],
      );
      return;
    }
    Alert.alert(
      t('Quitter l\'examen ?', 'Kite egzamen an?'),
      t('Ta progression est sauvegardée automatiquement.', 'Pwogrè ou konsève otomatikman.'),
      [
        { text: t('Continuer', 'Kontinye'), style: 'cancel' },
        { text: t('Quitter', 'Kite'), style: 'destructive', onPress: () => navigation.goBack() },
      ],
    );
  }

  function handleStart() {
    const idx = draftIdxRef.current;
    if (hasDraft && idx != null && idx >= 0 && idx < questions.length) {
      setCurrentIdx(idx);
    }
    setPhase('questions');
  }

  function setAnswer(idx: number, value: Answer) {
    // A checked answer in "Résultat immédiat" is final (except during its second try).
    if (feedbackModeRef.current === 'immediate' && questionResultsRef.current[idx] && !retryOpenRef.current[idx]) return;
    // An emptied answer is not an answer. `answeredCount` counts KEYS, so
    // leaving the key behind after a student clears a field inflates the
    // header count, under-reports the "N unanswered" warning on submit, and
    // makes the resume card claim progress that isn't there.
    const isEmpty = Array.isArray(value)
      ? value.length === 0
      : value == null || String(value).trim() === '';
    setAnswers((prev) => {
      if (!isEmpty) return { ...prev, [idx]: value };
      if (!(idx in prev)) return prev;
      const next = { ...prev };
      delete next[idx];
      return next;
    });
  }

  /** Questions really answered: checked in "Résultat immédiat", filled otherwise. */
  function answeredIndices(): Set<number> {
    if (feedbackModeRef.current === 'immediate') return new Set(Object.keys(questionResultsRef.current).map(Number));
    return new Set(questions.map((_, i) => i).filter((i) => isAnswerFilled(answers[i])));
  }

  async function handleSubmit() {
    // Practice sets confirm in the screen (the footer turns into the
    // question), never with a native alert. Nothing answered: "Quitter" only
    // (nothing recorded, the plan day stays open).
    if (practiceSet) {
      const prompt = practiceSubmitPrompt({ answered: answeredIndices().size, total: questions.length, isCreole });
      if (prompt) { setSubmitAsk(prompt); return; }
      doSubmit();
      return;
    }
    if (practiceSubmitBlocked({ practice: practiceSet, answered: answeredIndices().size })) {
      Alert.alert(
        t('Aucune réponse', 'Okenn repons'),
        t('Réponds au moins à une question pour voir ton score.', 'Reponn omwen yon kesyon pou w wè nòt ou.'),
        [
          { text: t('Reprendre', 'Kontinye'), style: 'cancel' },
          { text: t('Quitter', 'Kite'), style: 'destructive', onPress: () => navigation.goBack() },
        ],
      );
      return;
    }
    const answeredCount = questions.filter((_, i) => isAnswerFilled(answers[i])).length;
    const unanswered = questions.length - answeredCount;

    if (unanswered > 0) {
      Alert.alert(
        t(
          `${unanswered} question${unanswered > 1 ? 's' : ''} sans réponse`,
          `${unanswered} kesyon san repons`,
        ),
        t('Rendre ma copie quand même ?', 'Remèt kopi mwen kanmèm ?'),
        [
          { text: t('Continuer à répondre', 'Kontinye reponn'), style: 'cancel' },
          { text: t('Rendre ma copie', 'Remèt kopi mwen'), onPress: doSubmit },
        ],
      );
    } else {
      doSubmit();
    }
  }

  /** Bac blanc: keep this hand-in's marks on the session (the result doc can be overwritten by a retake). */
  async function keepSittingMarks(gradedResults: any[], submittedAtMs: number) {
    if (!bacBlanc || !user?.uid) return;
    const snapshot = snapshotOf({ questions, results: gradedResults, submittedAtMs, chaptersOf: chaptersAt(examId) });
    const auto = deadlineRef.current != null && Date.now() >= deadlineRef.current;
    // Awaited (the phone copy is written first, the account follows): the hub
    // must see the hand-in before this screen lets go of the paper.
    await recordHandIn(user.uid, { sessionId: bacBlanc.sessionId, subject: bacBlanc.subject, snapshot, auto }).catch(() => {});
    void cancelSittingAlerts();
  }

  async function doSubmit() {
    // One submission at a time (double tap / Alert + button).
    if (submittedRef.current) return;
    setSubmitting(true);
    // Block any pending / final autosave from reverting the doc to in_progress.
    submittedRef.current = true;
    unlockAssessment(`exam:${examId}`);
    if (draftTimer.current) clearTimeout(draftTimer.current);
    // Make sure the local mirror holds the final answers. It is NOT removed
    // until the account acknowledges the result: this app's Firestore cache is
    // memory-only, so a submission queued offline dies with the process, and
    // deleting the mirror first lost the whole finished paper (P0 validation).
    if (user?.uid) {
      AsyncStorage.setItem(localDraftKey, JSON.stringify({
        uid: user.uid,
        answers: answersRef.current,
        currentIdx: currentIdxRef.current,
        questionCount: questionCountRef.current,
        status: 'in_progress',
        updated_at_ms: Date.now(),
        ...examStampRef.current,
      })).catch(() => {});
    }
    try {
      // Pass the raw answers map (index-keyed) straight to the grader — it reads
      // `answers[i]` directly, so wrapping in `{ given }` broke every match.
      // Options drive language fuzzy-matching (subject) + coefficient weighting.
      // Written answers the AI grader can mark are held as `ungraded` (left out
      // of the score) instead of `manual` with 0 points: they are graded right
      // after the paper is saved (startEssayGrading below), never before, so a
      // slow or absent grader can never block the submission.
      // Only the first try counts: a question answered again after
      // "Réessayer" is graded (and saved) on the answer it replaced.
      const finalAnswers = answersForGrading(answers, firstTry);
      const graded = gradeExamPendingEssays(
        questions, finalAnswers, { subject, track: track ?? undefined },
        feedbackMode === 'immediate' ? questionResults : {},
      );

      // Persist a lean per-question result (indexed by question order) so the
      // results screen can render correctness from the grader instead of
      // re-deriving it from field names the data doesn't use.
      const gradedResults = graded.results.map((r: any) => ({
        status: r.status,
        awarded: r.result?.awarded ?? 0,
        maxPoints: r.result?.maxPoints ?? 0,
      }));

      // Every graded answer teaches the skill model, feeds the review pile
      // and the crowd difficulty (services/examOutcomes). Once per question.
      recordOutcomes(gradedResults);
      // "Passer": a low-weight miss, only inside a set the student worked on, capped.
      const answeredSet = answeredIndices();
      for (const i of skipsToRecord(skippedRef.current, answeredSet)) {
        recordSkippedQuestion({ exam, examId, questions, subjectAt: subjectAtIndex, index: i });
      }
      // Practice runs and every guest paper end on the compact result, built
      // here from the grades and the skill model (works signed out, offline).
      const session = sessionSummaryOf(gradedResults);
      // A chapter just became "Maîtrisé": the success haptic doubles the
      // result screen's line.
      if (session.mastered?.length) hapticSuccess();
      if (practiceSet || !user?.uid) {
        const next = await AsyncStorage.getItem(planNextKey(user?.uid)).then((raw) => (raw ? JSON.parse(raw) : null)).catch(() => null);
        const tomorrow = tomorrowLine({ next, review: (useStore.getState() as any).review });
        if (tomorrow) session.tomorrow = tomorrow;
      }
      const resultsParams = {
        level,
        examId,
        ...(practiceSet || !user?.uid ? {
          session,
          sessionTitle: String(route.params?.paperName || exam?.title || ''),
          // A guest keeps no stored result: the results screen builds the
          // correction from the paper and these answers (W2, R6).
          ...(!user?.uid ? { answers: JSON.parse(JSON.stringify(finalAnswers)) } : {}),
        } : {}),
      };
      if (exam?.diagnostic) {
        AsyncStorage.setItem(diagnosticDoneKey(user?.uid), JSON.stringify({
          examId,
          correct: Math.round(graded.summary?.correctCount ?? 0),
          total: questions.length,
          pct: graded.summary?.percentage ?? 0,
          at: Date.now(),
        })).catch(() => {});
        // The payoff Home and Profil show: ≈ n/20 and the 3 weakest chapters.
        void saveDiagnosticSummary(user?.uid, buildDiagnosticSummary({
          rows: examOutcomeRows({ exam, examId, questions, results: gradedResults, subjectAt: subjectAtIndex }),
          correct: session.correct,
          total: questions.length,
          labelOf: skillLabelOf,
          // R14: the /20 weighted like the Bac when the filière is known.
          coefficients: track ? ((TRACK_COEFFICIENTS as any)[track] ?? null) : null,
        }));
      }

      // Entraînement du jour: mark the day done on this phone (guests and
      // offline too), with the score Home / Examens / Mon plan show.
      // Done only when at least half the questions were really answered.
      // The diagnostic result day's weakest-chapter set IS the daily (R12,
      // hooks/useToday): it counts the same way.
      if ((exam?.daily || exam?.countsAsDaily) && dailyCountsAsDone(answeredSet.size, questions.length)) {
        // R26: "x/y justes" over the answered questions only.
        const score = plannedScore({ questions, statuses: gradedResults.map((r: any) => r?.status), answered: answeredSet });
        AsyncStorage.setItem(dailyDoneKey(user?.uid, localDateKey()), JSON.stringify(dailyDoneRecord({ examId, ...score }))).catch(() => {});
        // Done = silence: today's plan reminder is cancelled right away.
        markPlanDayDone().catch(() => {});
      }

      if (user?.uid) {
        // Result + attempt `submitted` mark in ONE atomic batch (they were two
        // awaits, attempt first: a failure between them left a "submitted"
        // attempt with no result). Bounded wait: offline the commit never
        // settles, which used to spin forever.
        // One operation id for this submission, on the direct write AND the
        // queued copy: a replay that finds it already written is done.
        const submittedAtMs = Date.now();
        const opId = examSubmitOpId(examId, submittedAtMs);
        // Mixed paper (daily practice / multi-subject custom exam): score per
        // subject, so readiness credits each question to its own subject.
        const mixed = String(exam?.subject ?? '').includes(',') || !!exam?.daily;
        const subjectBreakdown = mixed
          ? subjectBreakdownOf(gradedResults, (i) => {
            const title = sectionMeta.find((m) => i >= m.start && i <= m.end)?.title ?? String(questions[i]?.sectionTitle ?? '');
            const s = normalizeSubject(subjectFromText(title) || title || '');
            return s && s !== 'Autre' ? s : '';
          })
          : null;
        const resultDoc = {
          ...(subjectBreakdown && Object.keys(subjectBreakdown).length ? { subjectBreakdown } : {}),
          exam_id: examId,
          level,
          // Save the cleaned short title, not the raw ministry boilerplate.
          title: normalizeExamTitle(exam),
          subject,
          track: track ?? undefined,
          summary: graded.summary,
          results: gradedResults,
          answers: finalAnswers,
          submitted_at_ms: submittedAtMs,
          submission_op_id: opId,
          ...examStampRef.current,
        };
        // Queue FIRST (persisted, this account only): this app's Firestore
        // cache is memory-only, so an offline write dies with the process. The
        // queue survives a kill and replays at sign-in / reconnect / foreground.
        const queued = await queueExamSubmission(user.uid, opId, {
          examId,
          submittedAtMs,
          result: JSON.parse(JSON.stringify(resultDoc)),
          attempt: { answers: finalAnswers },
          pendingEssays: graded.pending.length,
          subject: subject || undefined,
          level: normalizeLevel(String(exam?.level ?? '')) || undefined,
          source: fromPackRef.current ? 'pack' : 'network',
        });
        const commit = commitExamSubmission(user.uid, examId, resultDoc, { answers: finalAnswers });
        const outcome = await settleWithin(commit, 12000);
        const saved = outcome.status === 'confirmed' && !!outcome.value;
        if (saved) {
          await outbox.remove(user.uid, opId).catch(() => undefined);
        } else if (queued && outcome.status !== 'failed') {
          // Graded here, kept on this phone, sent by the outbox when the
          // network returns. The mirror can go: the queue holds the answers.
          AsyncStorage.removeItem(localDraftKey).catch(() => {});
          if (!sideTrip) clearActivity();
          await keepSittingMarks(gradedResults, submittedAtMs);
          if (subject && (graded.summary?.totalPoints ?? 0) > 0) {
            recordReview(user.uid, subject, { subject, percentage: graded.summary?.percentage ?? 0 }).catch(() => {});
          }
          void recordPlanEvent(user.uid, { kind: 'exam', examId }, graded.summary?.percentage ?? 0);
          navigation.replace('ExamResults', resultsParams);
          return;
        } else if (queued) {
          // The write was refused outright (rules, no auth): nothing to replay.
          await outbox.remove(user.uid, opId).catch(() => undefined);
        }
        if (!saved) {
          // Not on the account yet. Keep everything on this device and let the
          // student retry; the same doc ids make a retry idempotent.
          submittedRef.current = false;
          Alert.alert(
            t('Pas encore envoyé', 'Poko voye'),
            outcome.status === 'pending'
              ? t(
                'La connexion est lente ou absente. Tes réponses sont gardées sur ce téléphone. Réessaie quand tu seras connecté.',
                'Koneksyon an lan oswa li pa la. Repons ou yo rete sou telefòn sa a. Eseye ankò lè ou konekte.',
              )
              : t(
                'Le résultat n’a pas pu être enregistré. Tes réponses sont gardées sur ce téléphone. Réessaie.',
                'Nou pa t ka anrejistre rezilta a. Repons ou yo rete sou telefòn sa a. Eseye ankò.',
              ),
          );
          return;
        }
        // Acknowledged: now the mirror and the Home "Reprendre" card can go.
        AsyncStorage.removeItem(localDraftKey).catch(() => {});
        if (!sideTrip) clearActivity();
        await keepSittingMarks(gradedResults, submittedAtMs);
        // AI-grade the written answers now that the paper is on the account.
        // Not awaited: the results screen follows the run and offers
        // "Corriger maintenant" if it fails (offline, timeout, rate limit).
        if (graded.pending.length > 0) {
          startEssayGrading(user.uid, examId, questions, {
            subject,
            level: normalizeLevel(String(exam?.level ?? '')),
          }).catch(() => {});
        }
        // Fold this graded round into the spaced-repetition schedule for its
        // subject (Adaptive Engine, Slice 2). Fire-and-forget: a failed schedule
        // write must never block submission or lose the result. Recorded once,
        // here, from the auto-graded part only (a paper of essays still being
        // graded has no score yet): the essay regrade never records it again.
        if (subject && (graded.summary?.totalPoints ?? 0) > 0) {
          recordReview(user.uid, subject, {
            subject,
            percentage: graded.summary?.percentage ?? 0,
          }).catch(() => {});
        }
        // The study plan advances from the app too (P0 validation E-13, P-3).
        // Never throws; queued for replay when it can't reach the server.
        void recordPlanEvent(user.uid, { kind: 'exam', examId }, graded.summary?.percentage ?? 0);
      } else {
        if (!sideTrip) clearActivity();
        // A guest's diagnostic mirror (draftOwnerFor) is done with.
        AsyncStorage.removeItem(localDraftKey).catch(() => {});
      }

      navigation.replace('ExamResults', resultsParams);
    } catch (e) {
      submittedRef.current = false; // let the student retry
      Alert.alert(t('Erreur', 'Erè'), t('Impossible de soumettre. Réessaie.', 'Nou pa ka soumèt. Eseye ankò.'));
    } finally {
      setSubmitting(false);
    }
  }

  doSubmitRef.current = doSubmit;

  /** "Vérifier" in immediate mode: grade this one answer now, then lock it. */
  async function checkAnswer(idx: number, qSubject: string, scaffolded: boolean) {
    const q = questions[idx];
    const ans = answers[idx];
    const secondTry = !!questionResults[idx] && !!retryOpenRef.current[idx];
    if (!q || ans == null || ans === '' || (questionResults[idx] && !secondTry) || checking != null) return;
    tapMedium();
    const lean = (r: any) => { const { question: _q, ...rest } = r ?? {}; return rest; };
    if (secondTry) {
      // The second try teaches; it is shown, never graded or recorded.
      const again = lean(gradeSingleQuestion(q, ans, null, { subject: qSubject }));
      setSecondResults((prev) => ({ ...prev, [idx]: again }));
      if (again?.status === 'correct' || again?.status === 'scaffold-complete') hapticSuccess();
      return;
    }
    if (q.type === 'short_answer' && !scaffolded && !taskOf(q)) {
      // A written answer needs the AI grader, like the web.
      setChecking(idx);
      let essayResp: any;
      try {
        essayResp = await postEssayForGrading(buildEssayGradeBody(q, String(ans), { subject: qSubject, level: normalizeLevel(String(exam?.level ?? '')), lang: language }));
      } catch {
        essayResp = { isCorrect: false, graded: false, score: 'N/A', feedback: t('Erreur de connexion : la correction pourra être relancée après la remise.', 'Erè koneksyon : w ap ka relanse koreksyon an apre ou fin remèt.') };
      }
      const graded = lean(gradeSingleQuestion(q, ans, essayResp, { subject: qSubject }));
      setQuestionResults((prev) => ({ ...prev, [idx]: graded }));
      recordFirstTry(idx, q, graded);
      setChecking(null);
      return;
    }
    const graded = lean(gradeSingleQuestion(q, ans, null, { subject: qSubject }));
    setQuestionResults((prev) => ({ ...prev, [idx]: graded }));
    recordFirstTry(idx, q, graded);
    // A miss that earns a second try opens on the first hint.
    if (canRetry(q, graded) && hintList(q?.hints).length) setHintsShown((m) => ({ ...m, [idx]: Math.max(1, m[idx] ?? 0) }));
  }

  /**
   * A first try is graded: it reaches the skill model (a re-ask answered
   * after a hint does not, utils/teachLoop reaskCounts), and a miss queues
   * its re-ask.
   */
  function recordFirstTry(idx: number, q: any, graded: any) {
    // Every practice answer goes into the one answer log, counted or not (R24).
    if (practiceSet) void noteAnswered(user?.uid, [questionKey(q)]);
    if (reaskCounts(q, hintsShown[idx])) recordOutcomes({ [idx]: graded }, [idx]);
    else recordedRef.current.add(idx);
    scheduleReask(idx, q, graded);
  }

  /**
   * Same-session re-ask (R18): a first-try miss brings back one question of
   * the same chapter REASK_GAP questions later (utils/teachLoop reaskAllowed /
   * reaskInsertAfter). Fetched in the background; dropped if the set was
   * handed in, or the miss already got its lesson re-test (one sibling each).
   */
  function scheduleReask(idx: number, q: any, graded: any) {
    const ex = examRef.current;
    if (!reaskAllowed({ paper: ex, question: q, status: String(graded?.status ?? ''), done: retestedRef.current })) return;
    const key = questionKey(q);
    const target: QuestionCandidate = {
      q, examId: String(q?._source?.exam_id ?? examId), subject: subjectAtIndex(idx) || subject,
      level: levelIdOf(ex), index: q?._source?.exam_id ? undefined : idx,
    };
    void pickRetest(target, new Set(questionsRef.current.map((x) => questionKey(x)))).catch(() => null).then((pick) => {
      if (!pick?.q || submittedRef.current || retestedRef.current.has(key)) return;
      const qs = questionsRef.current;
      const at = qs.findIndex((x) => questionKey(x) === key);
      if (at < 0 || qs.some((x) => questionKey(x) === questionKey(pick.q))) return;
      const after = reaskInsertAfter({ missedAt: at, current: currentIdxRef.current, total: qs.length });
      if (insertQuestion(after, pick, { _reaskFor: key })) retestedRef.current.add(key);
    });
  }

  /**
   * Put `pick` into the practice paper right after flat index `after`; every
   * per-question record from there moves up one place, and the paper is saved
   * again so drafts and the result screen see the same questions.
   */
  function insertQuestion(after: number, pick: QuestionCandidate, extra: Record<string, unknown>): boolean {
    const ex = examRef.current;
    const at = after + 1;
    const chapters = chaptersOfQuestion(pick.q, { examId: pick.examId, index: pick.index });
    const item = {
      ...pick.q,
      points: Number(pick.q?.points) > 0 ? Number(pick.q.points) : 1,
      _qid: questionKey(pick.q),
      _source: { exam_id: pick.q?._source?.exam_id ?? pick.examId },
      ...extra,
      ...(chapters.length && !pick.q?.chapter && !pick.q?.chapters ? { chapters } : {}),
    };
    const nextExam = insertAfterInPaper(ex, after, item);
    if (nextExam === ex) return false;
    const nextQuestions = flattenQuestions(nextExam) as any[];
    examRef.current = nextExam;
    questionsRef.current = nextQuestions;
    setExam(nextExam);
    setQuestions(nextQuestions);
    setAnswers((m) => shiftIndexed(m, at));
    setQuestionResults((m) => shiftIndexed(m, at));
    setHintsShown((m) => shiftIndexed(m, at));
    setRetried((m) => shiftIndexed(m, at));
    setFirstTry((m) => shiftIndexed(m, at));
    setSecondResults((m) => shiftIndexed(m, at));
    setRevealed((m) => shiftIndexed(m, at));
    setGuessed((m) => shiftIndexed(m, at));
    setEssayWork((m) => shiftIndexed(m, at));
    recordedRef.current = new Set(shiftIndices(recordedRef.current, at));
    skippedRef.current = shiftIndices(skippedRef.current, at);
    void registerLocalExam(nextExam);
    return true;
  }

  /** "Réessayer": keep the first answer for grading, open the question again. */
  function startRetry(idx: number) {
    tapMedium();
    setFirstTry((m) => ({ ...m, [idx]: answers[idx] }));
    setRetried((m) => ({ ...m, [idx]: true }));
    setAnswers((prev) => { const next = { ...prev }; delete next[idx]; return next; });
  }

  /**
   * Back from the lesson sheet: the re-test (one question of the same
   * chapter) goes in right after the missed question, so "Suivante" serves it
   * before the set continues. The paper is saved again with it, so drafts and
   * the result screen see the same questions; every per-question record after
   * it moves up one place.
   */
  async function closeRevisit() {
    setRevisit(null);
    const r = retestRef.current;
    retestRef.current = null;
    if (!r) return;
    const pick = await r.pick;
    if (!pick?.q || submittedRef.current || retestedRef.current.has(r.key)) return;
    const missed = questionsRef.current[r.after];
    if (!missed || questionKey(missed) !== r.key) return; // the paper moved on meanwhile
    if (insertQuestion(r.after, pick, { _retestFor: r.key })) retestedRef.current.add(r.key);
  }

  /** "Passer": noted now, recorded at submission (skipsToRecord). */
  function skipQuestion(idx: number) {
    if (feedbackModeRef.current === 'immediate' && !questionResultsRef.current[idx] && !skippedRef.current.includes(idx)) {
      skippedRef.current.push(idx);
    }
  }

  // Normalized subject drives the scaffold / math-input routing (PWA parity).
  const subject = useMemo(() => normalizeSubject(exam?.subject ?? ''), [exam?.subject]);

  const sectionSummary: ExamSectionSummary[] = useMemo(() => {
    if (!exam) return [];
    return (exam.sections ?? []).map((sec: any, i: number) => ({
      title: String(sec?.section_title || sec?.title || sec?.name || `Section ${i + 1}`).trim(),
      count: Array.isArray(sec?.questions) ? sec.questions.length : 0,
    }));
  }, [exam]);

  // Per-section context (title, instructions, passage) mapped onto the flat
  // question index range, so we know which section each question belongs to
  // and whether it is the section's first question.
  const sectionMeta = useMemo(() => {
    const metas: { title: string; instructions: string; passage: string; start: number; end: number }[] = [];
    let cursor = 0;
    const sections: any[] = Array.isArray(exam?.sections) ? exam.sections : [];
    sections.forEach((sec: any, i: number) => {
      const count = Array.isArray(sec?.questions) ? sec.questions.length : 0;
      if (count === 0) return;
      metas.push({
        title: String(sec?.section_title || sec?.title || sec?.name || `Section ${i + 1}`).trim(),
        instructions: sectionTask(typeof sec?.instructions === 'string' ? sec.instructions.trim() : ''),
        passage: stripExamHallBoilerplate(typeof sec?.passage === 'string' ? sec.passage.trim() : ''),
        start: cursor,
        end: cursor + count - 1,
      });
      cursor += count;
    });
    return metas;
  }, [exam]);

  /** Display subject of flat question i (its section's subject on mixed papers). */
  const subjectAtIndex = (i: number): string => {
    const raw = String(exam?.subject ?? '');
    const multi = subject === 'Mixed' || subject === 'Autre' || raw.includes(',');
    if (!multi) return subject && subject !== 'Autre' ? subject : '';
    const title = sectionMeta.find((m) => i >= m.start && i <= m.end)?.title ?? String(questions[i]?.sectionTitle ?? '');
    const sb = normalizeSubject(subjectFromText(title) || title || '');
    return sb && sb !== 'Autre' ? sb : '';
  };
  function recordOutcomes(results: any, indices?: number[]) {
    const todo = (indices ?? questions.map((_, i) => i)).filter((i) => !recordedRef.current.has(i));
    if (!todo.length) return;
    const rows = recordExamOutcomes({ exam, examId, questions, results, subjectAt: subjectAtIndex, indices: todo });
    for (const r of rows) recordedRef.current.add(r.index);
    // Handed in (end mode, or the rest of a set): the answered ones join the answer log (R24).
    if (practiceSet) void noteAnswered(user?.uid, todo.filter((i) => answers[i] != null && answers[i] !== '').map((i) => questionKey(questions[i])));
  }
  /** Short practice runs (daily, diagnostic, "3 de plus", mistakes, review): no paper chrome. */
  const practiceSet = !!(exam?.daily || exam?.diagnostic || exam?.practice || practiceKindOf(examId) || isDailyExamId(examId));
  function sessionSummaryOf(gradedResults: Array<{ status?: string }>): SessionSummary {
    const rows = examOutcomeRows({ exam, examId, questions, results: gradedResults, subjectAt: subjectAtIndex });
    return summarizeSession({
      statuses: gradedResults.map((r) => r?.status),
      rows,
      before: skillsBefore,
      after: skillsOf(user?.uid),
      mixed: MIXED_CONTEXTS.has(examSkillContext(exam, examId)),
      comeback: !!exam?.comeback,
      labelOf: skillLabelOf,
    });
  }
  /** Display name of a skill: its chapter title, else the subject. */
  function skillLabelOf(id: string, row: { subject: string }): string {
    if (!isSubjectSkillId(id)) {
      const info = chapterInfo(id);
      const title = (isCreole && info?.titleHt) || info?.title;
      if (title) return title;
    }
    return subjectDisplayName(row.subject) || row.subject;
  }
  /** "3 de plus comme celle-ci": a 3-question side trip of siblings. */
  const openSimilar = (i: number) => {
    const lv = levelIdOf(exam, level);
    void similar.run(
      () => prepareSimilar({ q: questions[i], examId: String(questions[i]?._source?.exam_id ?? examId), subject: subjectAtIndex(i), level: lv, index: i }),
      (id) => navigation.push('ExamTake', { level: lv, examId: id, autostart: true, feedbackMode: 'immediate' }),
    );
  };

  // Loading and error keep the screen's own chrome. Returning a bare state view
  // meant the header popped in only after the exam loaded, and — worse — an
  // error left the student on a full-screen message with no back arrow, with
  // only the tab bar or an edge swipe to escape. Same shape in, same shape out.
  const withChrome = (body: React.ReactNode) => (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 16, paddingVertical: 6, gap: 6, backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border }}>
        <TouchableOpacity onPress={handleBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')}>
          <Icon as={X} color={colors.azure} size="lg" />
        </TouchableOpacity>
        <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink, flex: 1 }} numberOfLines={1}>
          {exam ? normalizeExamTitle(exam) : t('Examen', 'Egzamen')}
        </Text>
      </View>
      {body}
    </SafeAreaView>
  );

  if (loading) return withChrome(<LoadingState message={t("Chargement de l'examen…", 'Egzamen an ap chaje…')} />);
  if (error || !exam) return withChrome(<ErrorState onRetry={retryLoad} secondaryLabel={t('Retour', 'Retounen')} onSecondary={() => navigation.goBack()} />);
  if (questions.length === 0) return withChrome(<ErrorState message={t("Cet examen n'a pas de questions.", 'Egzamen sa a pa gen kesyon.')} onRetry={retryLoad} secondaryLabel={t('Retour', 'Retounen')} onSecondary={() => navigation.goBack()} />);

  const answeredCount = questions.filter((_, i) => isAnswerFilled(answers[i])).length;

  // ── Overview / intro step (before the first question) ──────────────────────
  if (phase === 'overview') {
    return (
      <ExamOverview
        exam={exam}
        sections={sectionSummary}
        questionCount={questions.length}
        hasProgress={hasDraft}
        answeredCount={answeredCount}
        onStart={handleStart}
        onBack={() => navigation.goBack()}
        backLabel={(() => {
          // Name the real parent: the subject's list, the paper's page, or Examens.
          const routes = navigation.getState()?.routes ?? [];
          const here = routes.findIndex((r) => r.key === route.key);
          const prev: any = here > 0 ? routes[here - 1] : null;
          if (prev?.name === 'ExamBrowser' && prev.params?.subject) return subjectDisplayName(prev.params.subject);
          if (prev?.name === 'ExamOverview' && subject && subject !== 'Autre') return subjectDisplayName(subject);
          return t('Examens', 'Egzamen');
        })()}
      />
    );
  }

  // ── Question flow ───────────────────────────────────────────────────────────
  // Clamp the index so a stale draft index (or any out-of-range value) can
  // never make `q` undefined.
  const safeIdx = Math.min(Math.max(currentIdx, 0), questions.length - 1);
  const q = questions[safeIdx] ?? {};
  const qType = String(q?.type ?? '').toLowerCase();
  const isFirst = safeIdx === 0;
  const isLast = safeIdx === questions.length - 1;
  // Practice sets carry no paper chrome: no "10 pts".
  const points = practiceSet ? 0 : (Number(q?.points) || 0);
  // What the student is asked to DO, when the type doesn't say it (reorder,
  // two columns, Vrai / Faux, a printed choice): it gets its own input.
  const task: Task | null = (() => {
    try { return taskOf(q); } catch { return null; }
  })();
  // "a) … b) …" one per line; a reorder's items are the rows, not the prompt.
  const rawQuestionText = splitEnumerations(String(
    (task?.kind === 'reorder' ? task.prompt : null) ?? q?._displayText ?? q?.question ?? '',
  ));
  // A question with several blanks gets each one numbered (①②③…) so the
  // student can tell which input fills which hole.
  const blankCount = String(q?.type ?? '').toLowerCase() === 'fill_blank'
    ? countBlanks(rawQuestionText)
    : 0;
  /*
   * RAW, on purpose — `MathText` does the routing itself.
   *
   * From TestFlight feedback on build 58 ("fix the display"), on a question
   * whose source is properly delimited:
   *   "Simplifier l'expression suivante $A = \sum_{k=1}^{n}\frac{k-e^{k}}{k!}$."
   * It rendered as "∑_(k=1)^n (k-e^(k))/(k!)" — the `mathToText` fallback,
   * on a string that should have been typeset.
   *
   * The cause was a DOUBLE TRANSFORM. This line ran `mathToText` first, which
   * turns the LaTeX into Unicode and strips the `$…$` delimiters; `MathText`
   * then asked `needsKatex()` about a string whose delimiters were already
   * gone, correctly answered no, and faithfully rendered the degraded text.
   * The KaTeX path was unreachable for every delimited question in the app.
   */
  // "Df = ………" stays on one line: non-breaking spaces around an "=" that
  // leads into a blank (and before it), so the blank never wraps alone.
  const questionText = keepBlankTogether(blankCount > 1 ? numberBlanks(rawQuestionText) : rawQuestionText);
  const rawAnswer = answers[safeIdx];
  const answerText = Array.isArray(rawAnswer) ? rawAnswer.join(', ') : String(rawAnswer ?? '');

  // Section context for the current question. A question copied out of its
  // paper (practice sets, Créer un examen) carries its source section's
  // consigne and text (`context`, utils/questionContext): the practice
  // section around it only names the subject. Otherwise the exam-level
  // metadata (which knows about `passage`), then what flattenQuestions attached.
  const section = sectionMeta.find((s) => safeIdx >= s.start && safeIdx <= s.end) ?? null;
  const baked = contextOf(q);
  const sectionTitle = section?.title ?? String(q?.sectionTitle ?? '').trim();
  const sectionInstructions = baked
    ? practiceTask(baked.instruction ?? '')
    : section?.instructions ?? sectionTask(String(q?.sectionInstructions ?? '').trim());
  // The statement a sub-question shares with the first of its group.
  const shared = baked?.stem
    ? { stem: baked.stem, figure: baked.stemFigure }
    : section && !practiceSet
      ? sharedStemOf(q, (exam?.sections ?? []).filter((x: any) => x?.questions?.length)[sectionMeta.indexOf(section)])
      : null;
  const sectionPassage = baked ? stripExamHallBoilerplate(baked.passage ?? '') : section?.passage ?? '';
  const isSectionStart = section ? safeIdx === section.start : safeIdx === 0;

  // A multi-subject paper ("Mixed", or a comma-joined subject list) has no single
  // subject, so the exam-level value fails every MATH_SUBJECTS check and its
  // maths questions lost the step-by-step scaffold and the math keypad — they
  // fell back to one free-text box despite carrying full `answer_parts`. The
  // section knows better: "Mathématiques - Partie A" resolves to Mathématiques.
  // Only consulted when the exam subject is NOT already specific, so ordinary
  // single-subject papers behave exactly as before.
  // Plain computation, not a hook: this sits after the loading/error early
  // returns, so a useMemo here would be called conditionally.
  const questionSubject = (() => {
    const examSubjectRaw = String(exam?.subject ?? '');
    const isMultiSubject = subject === 'Mixed' || subject === 'Autre' || examSubjectRaw.includes(',');
    if (!isMultiSubject) return subject;
    const fromSection = normalizeSubject(subjectFromText(sectionTitle) || '');
    return fromSection && fromSection !== 'Autre' ? fromSection : subject;
  })();

  // The compiled question decides what inputs to draw. Plain computation for
  // the same reason as questionSubject above: this sits after the loading and
  // error early returns, so a useMemo here would be a conditional hook.
  const compiled = (() => {
    try {
      return compileQuestion({ ...q, question: splitEnumerations(String(q?.question ?? '')) }, { subject: questionSubject });
    } catch {
      return null; // a question we cannot compile falls back to the old inputs
    }
  })();

  // MCQ, true/false, the condition builder and the scaffold have their own
  // well-tested inputs and their own stored formats; the engine takes the rest,
  // and only when the answers survive a round trip through a stored string.
  const hasConditions = Array.isArray(q?.conditions) && q.conditions.length > 0;
  // A fill_blank whose blanks sit IN the sentence is answered in the sentence,
  // before any scaffold — the web's order (ExamTake FillBlankText runs ahead of
  // ScaffoldedAnswer). 815 such questions used to get the numbered ①② step
  // rows on the phone while the web showed the blanks inline.
  const inlineBlanks = !task && qType === 'fill_blank'
    && !!compiled
    && !hasConditions
    && compiled.prompt.some((b) => b.type === 'widget')
    && isSerializable(compiled);
  // The rest of the fill_blanks with authored blanks ("____", "....") still
  // get them in the sentence, split exactly as the web does — never the ①②
  // scaffold rows or one box under the text.
  const regexBlanks = !task && qType === 'fill_blank' && !inlineBlanks && !hasConditions && countBlanks(rawQuestionText) > 0;
  const scaffolded = !task && !inlineBlanks && !regexBlanks && usesScaffold(q, questionSubject);
  // The web's order after blanks and scaffold: proof steps, then a question
  // authored as several labeled parts (a "ladder") — even when its declared
  // type is a native one — then the native inputs. Essays are the exception:
  // their ladder labels are model answers (91 print the answer outright) and
  // a ladder would grade an essay as one-line fuzzy matches, so an essay
  // stays an essay, graded by the essay grader.
  const proof = !task && !inlineBlanks && !regexBlanks && !scaffolded && !hasConditions && isProofQuestion(q, questionSubject);
  const ladder = !task && !proof && !inlineBlanks && !regexBlanks && !scaffolded && !hasConditions && qType !== 'essay'
    && !!compiled && isSerializable(compiled)
    && Object.keys(compiled.widgets).length > 1
    && Object.keys(compiled.widgets).every((id) => /^step\d+$/.test(id));
  // Multiple-select and clean matching get their own inputs, as on the web.
  const multiSelect = !task && !ladder && qType === 'multiple_select' && normalizeOptions(q?.options).length > 0;
  const structuredMatching = !task && !ladder && qType === 'matching' && hasStructuredMatching(q);
  const usesEngine = !task && (ladder || (!!compiled
    && !hasConditions
    && !regexBlanks
    && !proof
    && !multiSelect
    && !structuredMatching
    && !['mcq', 'multiple_choice', 'qcm', 'true_false', 'essay'].includes(qType)
    && !scaffolded
    && isSerializable(compiled)));
  // Only a real piece of writing gets the plan / draft / feedback workshop.
  const workshop = qType === 'essay' && !task
    && isRealEssay(q, questionSubject, `${sectionTitle} ${sectionInstructions}`);

  // Derived from the stored answer on every render, so there is one source of
  // truth and no second copy of the answer to keep in step.
  const response = usesEngine && compiled ? storedToResponse(compiled, rawAnswer) : {};
  const immediateResult = feedbackMode === 'immediate' ? questionResults[safeIdx] ?? null : null;
  // Teach on a mistake: a first miss → hint + "Réessayer" (key hidden), the
  // second try → the full correction (utils/teachLoop).
  const teach = teachPhase({
    first: immediateResult,
    eligible: !!immediateResult && canRetry(q, immediateResult, { aiGraded: qType === 'short_answer' && !scaffolded && !task }),
    retried: !!retried[safeIdx],
    second: secondResults[safeIdx] ?? null,
    revealed: !!revealed[safeIdx],
  });
  const locked = !!immediateResult && teach !== 'retrying';
  // Immediate mode, not checked yet (or on its second try): the footer primary is "Vérifier".
  const checkFirst = feedbackMode === 'immediate' && (qType !== 'essay' || !!task) && !locked;
  const shownResult = teach === 'final' ? (secondResults[safeIdx] ?? immediateResult) : immediateResult;
  // The hint (bulb + box) only while the miss can still be retried (R20).
  const hintOpen = teach === 'pending' && !['correct', 'scaffold-complete'].includes(String(shownResult?.status));
  // Choice rows once checked: the chosen row takes the success tint when
  // right, the danger tint when wrong; on the final correction (not while a
  // second try is still offered, the key stays hidden) the right option is
  // revealed in green. The right option is found by grading each option the
  // same way the answer was graded.
  const choiceQuestion = task
    ? task.kind === 'choice' || task.kind === 'bool'
    : ['mcq', 'multiple_choice', 'qcm', 'true_false'].includes(qType);
  const choiceToneOf = locked && shownResult && choiceQuestion
    ? (value: string, selected: boolean): 'ok' | 'bad' | undefined => {
      const right = shownResult.status === 'correct';
      if (selected) return right ? 'ok' : 'bad';
      if (right || teach !== 'final') return undefined;
      try {
        return gradeSingleQuestion(q, value, null, { subject: questionSubject })?.status === 'correct' ? 'ok' : undefined;
      } catch { return undefined; }
    }
    : undefined;
  // R22: a checked written answer with ONE field shows its verdict on the
  // field itself (green / red fill); the feedback then says the key once.
  const singleField = task ? false : (ladder || usesEngine) && compiled
    ? Object.keys(compiled.widgets).length === 1
    : scaffolded ? (Array.isArray(q?.scaffold_blanks) && q.scaffold_blanks.length === 1) : false;
  const shownMark = locked && shownResult && !choiceQuestion ? markOfStatus(shownResult.status) : '';
  const fieldTone: 'c' | 'w' | undefined = shownMark === 'c' ? 'c' : shownMark ? 'w' : undefined;
  // Maths / physics prompts typed without LaTeX get the light auto pass.
  // R26: a copy of an item served without its paper's subject (a mixed set,
  // a remapped draft) still takes it from the item itself, or, when nothing
  // names a subject, from a conjugate bar in it ("z̄-3i+2" stayed plain).
  const autoMathOn = (() => {
    const MATHY = ['Mathématiques', 'Physique'];
    if (MATHY.includes(questionSubject)) return true;
    const own = normalizeSubject(String(q?.subject ?? ''));
    if (own && MATHY.includes(own)) return true;
    const unresolved = !questionSubject || questionSubject === 'Mixed' || questionSubject === 'Autre' || questionSubject.includes(',');
    return unresolved && /[A-Za-z][̄̅]/.test(`${questionText} ${JSON.stringify(q?.options ?? '')}`);
  })();
  // "C'était au hasard": a right first try on a 3+ option choice question,
  // once its outcome is recorded (the guess re-weights that record).
  const guessOffer = (guessed[safeIdx] || (recordedRef.current.has(safeIdx) && canMarkGuess({
    q, first: immediateResult, retried: !!retried[safeIdx], second: secondResults[safeIdx],
  }))) ? {
    marked: !!guessed[safeIdx],
    onPress: () => {
      if (guessed[safeIdx]) return;
      tapMedium();
      recordGuess({ exam, examId, questions, subjectAt: subjectAtIndex, index: safeIdx });
      setGuessed((m) => ({ ...m, [safeIdx]: true }));
    },
  } : null;
  // "Revoir la leçon · N min" once a missed question's correction is out.
  const lessonLink = (() => {
    if (teach !== 'final' || !immediateResult || !['incorrect', 'partial'].includes(String(immediateResult.status))) return null;
    const ch = chaptersOfQuestion(q, { examId: String(q?._source?.exam_id ?? examId), index: q?._source?.exam_id ? undefined : safeIdx })[0];
    const l = lessonForChapter(ch, courses as any[], q);
    if (!l) return null;
    return {
      label: lessonLinkLabel(l.minutes, isCreole),
      onPress: () => {
        // Fetch the re-test while the lesson plays (practice papers only).
        const key = questionKey(q);
        if (!retestRef.current && retestAllowed({ paper: exam, question: q, status: String(immediateResult.status), done: retestedRef.current })) {
          const target: QuestionCandidate = {
            q, examId: String(q?._source?.exam_id ?? examId), subject: subjectAtIndex(safeIdx) || subject,
            level: levelIdOf(exam), index: q?._source?.exam_id ? undefined : safeIdx,
          };
          retestRef.current = { after: safeIdx, key, pick: pickRetest(target, new Set(questions.map((x) => questionKey(x)))).catch(() => null) };
        }
        setRevisit(l);
      },
    };
  })();

  const setWidgetValue = (id: string, value: string) => {
    if (!compiled) return;
    setAnswer(safeIdx, responseToStored(compiled, { ...response, [id]: value }));
  };

  // The points alone, muted: the rail already says which question this is.
  // (Screen readers still hear "Question 3".) With a part line above, the
  // points sit right-aligned on it instead.
  const pointsLabel = points > 0 ? `${points} pt${points > 1 ? 's' : ''}` : '';
  const pointsA11y = `${t(`Question ${safeIdx + 1}`, `Kesyon ${safeIdx + 1}`)}, ${pointsLabel}`;
  // A one-chapter set (Au Bac: the title says "Au Bac", the line under it the
  // chapter) needs no subject line above each question; mixed sets keep it.
  // R20: on a practice set the line names the question's chapter too
  // ("Mathématiques / Nombres complexes"): an interleaved daily shows why each
  // item is there, and the take screen's title stays the action's name.
  const chapterLine = (() => {
    if (!practiceSet) return '';
    const src = q?._source?.exam_id;
    const ch = chaptersOfQuestion(q, { examId: String(src ?? examId), index: src ? undefined : safeIdx })[0];
    const info = chapterInfo(ch);
    return String((isCreole && info?.titleHt) || info?.title || '').trim();
  })();
  const subjectLine = chapterLine && sectionTitle && !String(sectionTitle).includes(chapterLine) ? `${sectionTitle} / ${chapterLine}` : sectionTitle;
  const partLineTitle = route.params?.paperSub && (exam?.sections?.length ?? 0) <= 1 ? '' : subjectLine;
  const pointsOnPartLine = points > 0 && !!String(partLineTitle ?? '').trim();
  const questionHeader = points > 0 && !pointsOnPartLine ? (
    <Text
      accessibilityRole="header"
      accessibilityLabel={`${t(`Question ${safeIdx + 1}`, `Kesyon ${safeIdx + 1}`)}, ${points} pt${points > 1 ? 's' : ''}`}
      style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}
    >
      {`${points} pt${points > 1 ? 's' : ''}`}
    </Text>
  ) : null;

  const lowTime = secondsLeft != null && secondsLeft < 300;
  // R20: "6/10" keeps the planned length; a re-ask does not raise it.
  const progress = plannedProgress(questions, safeIdx);
  // Short header title: the paper's own name ("Graphe"), else the subject.
  // The nickname lives in the paper's naming (examHeading, as on the list and
  // the overview), not in the title's topic part — reading only the topic is
  // why "Graphe" fell back to "Mathématiques".
  const headerTitle = (() => {
    // The overview passes the catalogue's paper name; the full exam doc often
    // lacks it, which is why the header fell back to the subject.
    const passed = String(route.params?.paperName ?? '').trim();
    if (passed) return passed;
    const parts = examTitleParts(exam) as { subject?: string; topic?: string; year?: string | number };
    const subj = String(subjectDisplayName(normalizeSubject(String(exam?.subject ?? parts?.subject ?? ''))) || '').trim();
    const lang = isCreole ? 'ht' : 'fr';
    const withSubject = subj ? examHeading(exam, subj, lang).title : '';
    const own = examHeading(exam, '', lang).title;
    const named = subj && withSubject === subj ? '' : own;
    const name = String(named || parts?.topic || subj || '').trim();
    return name || normalizeExamTitle(exam);
  })();

  // "À revoir": save the current question (its source paper and chapter, so
  // the list and the revision set work wherever it was answered).
  const savedQKey = savedKeyOf({ q, examId });
  const isQSaved = saved.isSaved(savedQKey);
  const toggleSavedQ = () => {
    tapMedium();
    const src = q?._source?.exam_id;
    const chapter = chaptersOfQuestion(q, { examId: String(src ?? examId), index: src ? undefined : safeIdx })[0];
    const subj = subjectAtIndex(safeIdx) || subject;
    saved.toggle({
      q,
      examId,
      index: safeIdx,
      subject: String(subjectDisplayName(subj) || subj || sectionTitle || '').trim(),
      chapter: chapter || null,
    });
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {/* Top bar — flat: close, the paper (opens the question sheet, which
          also holds "Rendre ma copie"), a quiet timer (red only in the last five
          minutes). */}
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingRight: 16, paddingVertical: 6, backgroundColor: colors.bg }}>
        {/* 6 + 98 on the left = 88 + 16 on the right, so the title is centred. */}
        <View style={{ width: 98, flexDirection: 'row', alignItems: 'center' }}>
          <TouchableOpacity onPress={handleBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')}>
            <Icon as={X} color={colors.azure} size="lg" />
          </TouchableOpacity>
          {/* Fits the 98pt column beside the X: the title stays centred. */}
          <TouchableOpacity
            onPress={toggleSavedQ}
            style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
            accessibilityRole="button"
            accessibilityState={{ selected: isQSaved }}
            accessibilityLabel={isQSaved ? t('Retirer', 'Retire') : t('Enregistrer la question', 'Anrejistre kesyon an')}
          >
            <Icon as={Bookmark} color={colors.azure} fill={isQSaved ? colors.azure : 'transparent'} size="md" />
          </TouchableOpacity>
        </View>
        {/* Title centred over the full width: the X and the timer sit in equal
            side columns so it never drifts off-centre. */}
        <TouchableOpacity
          style={{ flex: 1, minWidth: 0, alignItems: 'center', paddingHorizontal: 8 }}
          onPress={() => setGridOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('Voir toutes les questions', 'Wè tout kesyon yo')}
        >
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.ink, textAlign: 'center' }} numberOfLines={1}>{headerTitle}</Text>
          {route.params?.paperSub ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, textAlign: 'center' }} numberOfLines={1}>
              {String(route.params.paperSub)}
            </Text>
          ) : null}
          {/* Only a failed save is worth a line; a working autosave is silent. */}
          {user?.uid && saveState?.kind === 'failed' ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.warnInk, textAlign: 'center' }} numberOfLines={1}>
              {t('Non enregistré', 'Pa anrejistre')}
            </Text>
          ) : null}
        </TouchableOpacity>
        <View style={{ width: 88, alignItems: 'flex-end' }}>
          {secondsLeft != null ? (
            // Direction A: the clock as an icon + Jakarta number pair.
            <View
              accessible
              accessibilityRole="timer"
              accessibilityLabel={`${t('Temps restant', 'Tan ki rete')} : ${formatTime(secondsLeft)}`}
              accessibilityLiveRegion={lowTime ? 'polite' : 'none'}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}
            >
              <Icon as={Clock} color={lowTime ? colors.warnInk : colors.azure} size="sm" />
              <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, color: lowTime ? colors.warnInk : colors.ink, fontVariant: ['tabular-nums'] }}>
                {formatTime(secondsLeft)}
              </Text>
            </View>
          ) : practiceSet && questions.length > 0 ? (
            // Practice sets have no clock: "3/20" says how long the run is.
            <Text
              accessibilityLabel={t(`Question ${progress.n} sur ${progress.total}`, `Kesyon ${progress.n} sou ${progress.total}`)}
              style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}
            >
              {`${progress.n}/${progress.total}`}
            </Text>
          ) : null}
        </View>
      </View>

      {/* Practice sets: a thin segment track (right / wrong / open), no
          numbered tabs and no rule. The timed paper keeps its numbered rail
          (the full grid opens from the title), hairline under it so the
          content scrolls behind a clear edge. */}
      {practiceSet ? (
        <SessionTrack
          {...plannedTrack(questions, questions.map((_, i) => markOfStatus(questionResults[i]?.status)), safeIdx, questionKey)}
          label={t(`Question ${progress.n} sur ${progress.total}`, `Kesyon ${progress.n} sou ${progress.total}`)}
          style={{ marginHorizontal: 16, marginTop: 6, marginBottom: 4 }}
        />
      ) : (
        <View style={{ backgroundColor: colors.bg, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <QuestionNav
            current={safeIdx}
            total={questions.length}
            answers={answers}
            sections={sectionMeta}
            onGoto={setCurrentIdx}
          />
        </View>
      )}

      <ExamQuestionGrid
        visible={gridOpen}
        onClose={() => setGridOpen(false)}
        sections={sectionMeta}
        total={questions.length}
        current={safeIdx}
        filled={(i) => isAnswerFilled(answers[i])}
        onGoto={setCurrentIdx}
        onSubmit={() => { setGridOpen(false); tapMedium(); handleSubmit(); }}
        submitting={submitting}
        isExtra={(i) => !isPlannedQuestion(questions[i])}
        practice={practiceSet}
      />

      {/* Question */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView ref={questionScrollRef} scrollEnabled={!dragging} style={{ flex: 1 }} contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 32 }, centerColumn]}>
          {/* Section context: part line, the consigne in full, the reading
              text folded to 4 lines. The text's open state lives here
              (openPassageKey), so it survives the per-question remount. */}
          <ExamSectionContext
            key={safeIdx}
            title={partLineTitle}
            instructions={sectionInstructions}
            passage={sectionPassage}
            isSectionStart={isSectionStart}
            flat={practiceSet}
            trailing={pointsOnPartLine ? pointsLabel : undefined}
            trailingA11y={pointsOnPartLine ? pointsA11y : undefined}
            statement={shared?.stem}
            statementFigure={shared?.figure}
            openPassageKey={openPassageKey}
            onPassageToggle={setOpenPassageKey}
          />

          {/* Question card: header row + stem in one card (the web's
              exam-take__question-card). Engine questions draw the same card
              themselves, with their blanks inside the sentence. */}
          {usesEngine || regexBlanks || workshop ? null : (
            <View style={{ gap: 12, marginBottom: 16 }}>
              {questionHeader}
              <MathText text={questionText} autoMath={autoMathOn} style={{ fontSize: 16, color: colors.ink, lineHeight: 24 }} />
              {q?.has_figure && q?.figure_description ? (
                <ExamFigure description={String(q.figure_description)} />
              ) : null}
            </View>
          )}

          {/* Answer area — locked once checked in "Résultat immédiat". */}
          <View pointerEvents={locked ? 'none' : 'auto'} style={locked && !choiceToneOf && !(fieldTone && singleField) ? { opacity: 0.75 } : undefined}>
          {Array.isArray(q?.conditions) && q.conditions.length > 0 ? (
            // Guided condition builder (domain / sign / inequality) — pre-filled
            // left expr + operator picker + value; graded by gradeConditionsAnswer.
            <ConditionBuilder
              question={q}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
            />
          ) : proof ? (
            <ProofAnswer
              questionText={rawQuestionText}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
            />
          ) : ladder && compiled ? (
            <QuestionView
              header={questionHeader}
              question={compiled}
              response={response}
              onChange={setWidgetValue}
              mathy={MATH_SUBJECTS.has(questionSubject)}
              autoMath={autoMathOn}
              tone={fieldTone}
            />
          ) : task ? (
            <TaskAnswer
              key={safeIdx}
              task={task}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
              onDragChange={setDragging}
              toneOf={choiceToneOf}
              marks={locked && !choiceQuestion ? shownResult?.result?.blankResults : undefined}
            />
          ) : ['mcq', 'multiple_choice', 'qcm'].includes(qType) ? (
            <MCQQuestion
              question={q}
              answer={answers[safeIdx] ?? null}
              onAnswer={(a) => setAnswer(safeIdx, a)}
              isCreole={isCreole}
              toneOf={choiceToneOf}
            />
          ) : regexBlanks ? (
            <View style={{ gap: 12 }}>
              <InlineFillBlank
                header={questionHeader}
                text={rawQuestionText}
                value={answerText}
                onChange={(v) => setAnswer(safeIdx, v)}
              />
              {q?.has_figure && q?.figure_description ? <ExamFigure description={String(q.figure_description)} /> : null}
            </View>
          ) : multiSelect ? (
            <MultiSelectAnswer
              question={q}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
            />
          ) : structuredMatching ? (
            <MatchingAnswer
              question={q}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
            />
          ) : qType === 'true_false' ? (
            <TrueFalseQuestion
              answer={answers[safeIdx] ?? null}
              onAnswer={(a) => setAnswer(safeIdx, a)}
              isCreole={isCreole}
              toneOf={choiceToneOf}
            />
          ) : scaffolded ? (
            // Step-by-step scaffold (PWA parity): authored solution text with
            // numbered blanks; persists {scaffold:[…]} through the same
            // answers/autosave/submit flow.
            <ScaffoldAnswer
              question={q}
              value={typeof answers[safeIdx] === 'string' ? (answers[safeIdx] as string) : ''}
              onChange={(v) => setAnswer(safeIdx, v)}
              mathMode={scaffoldNeedsMath(q, questionSubject)}
              showDemarche={feedbackMode !== 'immediate' && !bacBlanc}
              flat={practiceSet}
              tone={fieldTone}
            />
          ) : qType === 'essay' && !workshop ? (
            <WritingAnswer value={answerText} onChange={(v) => setAnswer(safeIdx, v)} />
          ) : workshop ? (
            // The essay workshop: plan → write → practice feedback + rewrite.
            <EssayWorkshop
              header={questionHeader}
              question={q}
              subject={questionSubject}
              level={normalizeLevel(String(exam?.level ?? ''))}
              value={answerText}
              onChange={(v) => setAnswer(safeIdx, v)}
              state={essayWork[safeIdx] ?? emptyWorkshop()}
              onState={(st) => setEssayWork((prev) => ({ ...prev, [safeIdx]: st }))}
              practiceFeedback={!bacBlanc}
            />
          ) : usesEngine && compiled ? (
            // The prompt and its inputs come from the compiled question: a
            // blank mid-sentence is answered in the sentence, and a numeric
            // answer gets a number pad rather than the full keyboard.
            <QuestionView
              header={questionHeader}
              question={compiled}
              response={response}
              onChange={setWidgetValue}
              mathy={
                MATH_SUBJECTS.has(questionSubject) &&
                looksMathy(typeof q?.correct === 'string' ? q.correct : undefined, questionText)
              }
              autoMath={autoMathOn}
              tone={fieldTone}
            />
          ) : blankCount > 1 ? (
            // 21 multi-blank questions the engine hands back — an unsplittable
            // key, or an answer containing the "|" it would be stored with.
            // They still get one input per blank rather than one box for two
            // answers, which is the bug this component exists to prevent.
            <FillBlankAnswer
              text={rawQuestionText}
              value={answerText}
              onChange={(v) => setAnswer(safeIdx, v)}
            />
          ) : (
            <ExamAnswerInput
              value={answerText}
              onChangeText={(v) => setAnswer(safeIdx, v)}
              placeholder={answerFormatExample(q?.correct) ?? t('Ta réponse', 'Repons ou')}
              tone={fieldTone}
              mathy={
                MATH_SUBJECTS.has(questionSubject) &&
                looksMathy(typeof q?.correct === 'string' ? q.correct : undefined, questionText)
              }
            />
          )}
          </View>

          {/* Résultat immédiat: "Vérifier" is the footer primary; once checked,
              the correction shows here with the help that would have leaked
              the method before an attempt: the hint (an icon on the verdict
              line) and "Voir la démarche". Essays have their own loop. */}
          {feedbackMode === 'immediate' && (qType !== 'essay' || !!task) ? (
            teach === 'retrying' ? (
              // Second try: the hint stays, the correction waits.
              <View style={{ marginTop: 20 }}>
                <ExamHint
                  key={`hint-${safeIdx}`}
                  hints={q?.hints}
                  isCreole={isCreole}
                  shown={hintsShown[safeIdx] ?? 0}
                  onShown={(n) => setHintsShown((m) => ({ ...m, [safeIdx]: n }))}
                  onReveal={revealHint}
                />
              </View>
            ) : shownResult ? (
              <View style={{ marginTop: 20, gap: 12 }}>
                <ImmediateFeedback
                  key={`fb-${safeIdx}`}
                  result={shownResult}
                  question={q}
                  pending={teach === 'pending'}
                  lesson={lessonLink}
                  guess={guessOffer}
                  keyMarked={choiceQuestion}
                  showPoints={!practiceSet && teach !== 'pending' && !secondResults[safeIdx]}
                  // The hint bulb only after a miss that can still be retried:
                  // after a right answer or the revealed key it has no use.
                  trailing={hintOpen && hintList(q?.hints).length && !hintsShown[safeIdx] ? (
                    <TouchableOpacity
                      onPress={() => setHintsShown((m) => ({ ...m, [safeIdx]: 1 }))}
                      hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                      accessibilityRole="button"
                      accessibilityLabel={t('Voir un indice', 'Wè yon endis')}
                      style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center' }}
                    >
                      <Icon as={Lightbulb} color={colors.azure} size="md" />
                    </TouchableOpacity>
                  ) : null}
                  onMoreLikeThis={subjectAtIndex(safeIdx) ? () => openSimilar(safeIdx) : undefined}
                  moreBusy={similar.busy}
                />
                {scaffolded && teach !== 'pending' ? <ScaffoldDemarche key={`dm-${safeIdx}`} question={q} /> : null}
                {/* R20: the hint only while the miss can still be retried; once
                    solved or the key is revealed it is noise. */}
                {hintOpen ? (
                  <ExamHint
                    key={`hint-${safeIdx}`}
                    hints={q?.hints}
                    isCreole={isCreole}
                    shown={hintsShown[safeIdx] ?? 0}
                    onShown={(n) => setHintsShown((m) => ({ ...m, [safeIdx]: n }))}
                    onReveal={revealHint}
                  />
                ) : null}
              </View>
            ) : null
          ) : (
            // The classic paper: progressive hints on demand, as before.
            // Keyed distinctly from ExamSectionContext (same parent) + per
            // question so the reveal state resets when navigating.
            // Bac blanc: no hint during the paper.
            bacBlanc ? null : <ExamHint key={`hint-${safeIdx}`} hints={q?.hints} isCreole={isCreole} onReveal={revealHint} />
          )}
        </ScrollView>
        {/* The correction scrolls under the footer: fade it out, as on the tabs. */}
        <BottomFade style={{ bottom: 0 }} />
      </KeyboardAvoidingView>

      {/* Bottom bar — the r6 session footer: « Précédente » as ink-blue text
          on the left margin (hidden on question 1), the primary
          on the right half. */}
      {submitAsk ? (
        <Text accessibilityLiveRegion="polite" style={[{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink, paddingHorizontal: 20, paddingTop: 10 }, centerColumn]}>
          {submitAsk.line}
        </Text>
      ) : null}
      <SessionFooter
        bottomInset={insets.bottom}
        secondary={submitAsk ? {
          label: submitAsk.secondary,
          accessibilityLabel: submitAsk.secondary,
          onPress: () => setSubmitAsk(null),
        } : teach === 'pending' || teach === 'retrying' ? {
          // Out of the loop: show the full correction now.
          icon: Eye,
          label: t('Voir la réponse', 'Wè repons lan'),
          accessibilityLabel: t('Voir la bonne réponse', 'Wè bon repons lan'),
          onPress: () => {
            // Mid second try: the first answer goes back on screen with its correction.
            if (teach === 'retrying' && firstTry[safeIdx] !== undefined) setAnswers((prev) => ({ ...prev, [safeIdx]: firstTry[safeIdx] }));
            setRevealed((m) => ({ ...m, [safeIdx]: true }));
          },
        } : checkFirst ? {
          // Practice: skip without answering, a low-weight miss (it comes back in Révision).
          icon: SkipForward,
          label: t('Passer', 'Sote'),
          accessibilityLabel: t('Passer cette question', 'Sote kesyon sa a'),
          onPress: () => { skipQuestion(safeIdx); if (isLast) { tapMedium(); handleSubmit(); } else setCurrentIdx(Math.min(questions.length - 1, safeIdx + 1)); },
        } : feedbackMode === 'immediate' ? null : {
          icon: ChevronLeft,
          label: t('Précédente', 'Anvan'),
          // Shown on question 1 too (disabled), so the bar always reads
          // Précédente / Suivante.
          disabled: isFirst,
          accessibilityLabel: t('Question précédente', 'Kesyon anvan'),
          onPress: () => setCurrentIdx(Math.max(0, safeIdx - 1)),
        }}
        primary={submitAsk ? {
          icon: submitAsk.kind === 'empty' ? undefined : Send,
          label: submitAsk.primary,
          accessibilityLabel: submitAsk.primary,
          loading: submitting,
          onPress: () => {
            const kind = submitAsk.kind;
            setSubmitAsk(null);
            if (kind === 'empty') navigation.goBack();
            else { tapMedium(); doSubmit(); }
          },
        } : teach === 'pending' ? {
          icon: RotateCcw,
          label: t('Réessayer', 'Eseye ankò'),
          accessibilityLabel: t('Réessayer cette question', 'Eseye kesyon sa a ankò'),
          onPress: () => startRetry(safeIdx),
        } : checkFirst ? {
          // Commit to an answer first: "Vérifier", disabled until answered.
          icon: Check,
          label: t('Vérifier', 'Verifye'),
          accessibilityLabel: t('Vérifier ma réponse', 'Verifye repons mwen'),
          disabled: !isAnswerFilled(answers[safeIdx]) || (checking != null && checking !== safeIdx),
          loading: checking === safeIdx,
          onPress: () => checkAnswer(safeIdx, questionSubject, scaffolded),
        } : isLast ? {
          icon: Send,
          label: practiceSet ? t('Voir mon score', 'Wè nòt mwen') : t('Rendre ma copie', 'Remèt kopi mwen'),
          accessibilityLabel: practiceSet ? t('Voir mon score', 'Wè nòt mwen') : t('Rendre ma copie', 'Remèt kopi mwen'),
          loading: submitting,
          onPress: () => { tapMedium(); handleSubmit(); },
        } : {
          icon: ArrowRight,
          label: t('Suivante', 'Pwochen'),
          accessibilityLabel: t('Question suivante', 'Kesyon pwochen'),
          onPress: () => setCurrentIdx(Math.min(questions.length - 1, safeIdx + 1)),
        }}
      />
      <LessonRevisitSheet lesson={revisit} onClose={() => { void closeRevisit(); }} isCreole={isCreole} uid={user?.uid ?? null} />
    </SafeAreaView>
  );
}
