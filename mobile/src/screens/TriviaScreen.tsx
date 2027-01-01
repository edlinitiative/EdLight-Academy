import React, { useState, useEffect, useCallback, useRef, useMemo } from 'react';
import { View, Text, ScrollView, Dimensions, Alert } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { IconGrid, IconTile } from '../components/games/IconGrid';
import Flag from '../components/games/Flag';
import { GAMES } from '../data/games';
import { ActionBar, actionBarSpace, Press } from '../components/bd';
import SubpageHeader from '../components/ui/SubpageHeader';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, withRepeat, withSequence, withSpring, Easing } from 'react-native-reanimated';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import { Flame, Check, X, RefreshCw, ChevronRight, ChevronLeft, Share2, Crown, Snowflake, Swords, Zap, Clock, Shuffle, ArrowRight, LogIn } from 'lucide-react-native';
import { TRIVIA_CATEGORIES, TRIVIA_QUESTIONS } from '../data/triviaData';
import type { DealtQuestion, DuelDriver, DuelPlayResult } from '../../../shared/duelPlay';
import { getDailyChallengeQuestions } from '../utils/dailyChallenge';
import { todayStr, awardStreakFreeze } from '../services/streakService';
import { xpBreakdown } from '../services/triviaService';
import { countQuizzesThisWeek, WEEKLY_QUIZ_GOAL } from '../utils/weeklyActivity';
import { getWeeklyTop } from '../services/leaderboardService';
import useStore from '../contexts/store';
import { useTrivia } from '../hooks/useTrivia';
import { useStreak } from '../hooks/useStreak';
import PressableScale from '../components/ui/PressableScale';
import { fonts } from '../theme/theme';
import { arenaBoard as C, arenaType } from '../theme/arenaTheme';
import { success, warn, select, tapMedium, tapLight } from '../utils/haptics';
import { useReduceMotion } from '../utils/motion';
import { shuffleAligned } from '../utils/shuffleAligned';
import { mathToText } from '../utils/mathText';
import PopIn from '../components/ui/PopIn';
import StageEnter from '../components/trivia/StageEnter';
import PlayLayout from '../components/games/PlayLayout';
import ScoreCounter from '../components/trivia/ScoreCounter';
import CorrectFlash from '../components/trivia/CorrectFlash';
import SchoolRace from '../components/trivia/SchoolRace';
import { notifyLeaderboardRank } from '../services/notificationService';
import { logAnswerEvent } from '../services/answerEventsService';
import JeuxHub from '../components/games/JeuxHub';
import DailyChallengeBanner from '../components/games/DailyChallengeBanner';
import NightResult, { RewardChip } from '../components/games/NightResult';
import { NightIconButton, NightRow, nightType } from '../components/games/night';
import ShareCardCapture, { type ShareCardCaptureHandle } from '../components/share/ShareCardCapture';
import ShareCard from '../components/share/ShareCard';
import { startServerDuel, buildChallengeShareMessage, type CreatedChallenge } from '../services/challengeService';
import { DuelSetup, DuelSendPanel, sendDuelWhatsApp, cleanDuelFriend, type DuelFriend } from '../components/games/DuelKit';
import VraiFauxGame from '../components/games/VraiFauxGame';
import MemoireGame from '../components/games/MemoireGame';
import MoKacheGame from '../components/games/MoKacheGame';
import CalculGame from '../components/games/CalculGame';
import { useDeadlineCountdown } from '../components/games/RoundTimer';
import type { BackgroundPolicy } from '../utils/deadlineTimer';
import SuitesGame from '../components/games/SuitesGame';
import { ArenaButton } from '../components/arena/ArenaKit';
import Avatar from '../components/arena/art/avatars/Avatar';
import { useMyAvatar } from '../hooks/useMyAvatar';
import useNightStatusBar from '../components/arena/useNightStatusBar';
import { intentPlan, parseTriviaIntent, pickerCopy, resultPrimary, roundSizeFor, CHALLENGE_ROUND, type TriviaIntent } from '../utils/triviaIntent';
import { CORNER } from '../theme/theme';
import Icon from '../components/ui/Icon';
import { useCompetitiveRound } from '../services/assessmentLock';

// ─── Types ───────────────────────────────────────────────────────────────────

// 'hub' = the Jeux arcade landing; 'arcade' = one of the non-trivia games;
// the remaining phases are the classic trivia flow.
type TriviaPhase = 'hub' | 'arcade' | 'categories' | 'roundPicker' | 'playing' | 'results';

export interface PreparedQuestion {
  q: string;
  qHt: string;
  options: string[];
  correctAnswer: string;
  /** Kreyòl option strings, index-aligned with `options` (same shuffle). */
  optionsHt?: string[];
  correctAnswerHt?: string;
  flag?: string;
  explanation?: string;
  explanationHt?: string;
  /** Bank index of the source question — lets a category round be reproduced
      exactly for "Défi d'un ami" (utils/seededDraw). Absent in daily rounds,
      whose draw spans banks. */
  idx?: number;
}

/** A missed question captured during play for the end-of-round review. */
export interface RoundMistake {
  q: PreparedQuestion;
  /** What the player picked — null when the timer ran out with nothing selected. */
  chosen: string | null;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function shuffle<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/**
 * Prepare questions for a round.
 * Raw question shape: { q, qHt, options: string[], answer: number (index), flag?, explanation? }
 * count=0 → use all questions.
 */
/** Map a raw bank question to its playable form (options re-shuffled).
 *  FR and HT option arrays get the SAME permutation so they stay paired. */
export function toPrepared(q: any, idx?: number): PreparedQuestion {
  const { primary: options, aligned: optionsHt } = shuffleAligned<string>(
    q.options,
    Array.isArray(q.optionsHt) ? q.optionsHt : null,
  );
  return {
    q: q.q,
    qHt: q.qHt ?? q.q,
    options,
    correctAnswer: q.options[q.answer],
    ...(optionsHt ? { optionsHt, correctAnswerHt: q.optionsHt[q.answer] } : {}),
    flag: q.flag ?? null,
    explanation: q.explanation ?? null,
    explanationHt: q.explanationHt ?? null,
    ...(idx != null ? { idx } : {}),
  };
}

function prepareQuestions(categoryId: string, count: number): PreparedQuestion[] {
  const raw: any[] = (TRIVIA_QUESTIONS as Record<string, any[]>)[categoryId] ?? [];
  // Shuffle bank INDEXES (not items) so each prepared question keeps its bank
  // idx — that's what lets a finished round become a shareable challenge.
  const idxs = shuffle(raw.map((_: any, i: number) => i)).slice(0, count === 0 ? raw.length : count);
  return idxs.map((i) => toPrepared(raw[i], i));
}

/**
 * Reproduce a challenger's exact round from bank indexes ("Défi d'un ami").
 * Null when any index is out of range — i.e. the two devices run different
 * bank versions and the duel can't be replayed faithfully.
 */
export function prepareChallengeQuestions(categoryId: string, idxs: number[]): PreparedQuestion[] | null {
  const raw: any[] = (TRIVIA_QUESTIONS as Record<string, any[]>)[categoryId] ?? [];
  if (!idxs.length || idxs.some((i) => !Number.isInteger(i) || i < 0 || i >= raw.length)) return null;
  return idxs.map((i) => toPrepared(raw[i], i));
}

/**
 * Prepare today's Daily Challenge: the same 10 questions for everyone,
 * deterministically drawn across ALL categories (seeded by today's date).
 * Option order is still shuffled per-play — only the question *set* is shared.
 */
function prepareDailyQuestions(count = 10): PreparedQuestion[] {
  const pool = getDailyChallengeQuestions(TRIVIA_QUESTIONS as Record<string, any[]>, todayStr(), count);
  return pool.map((q: any) => toPrepared(q));
}

/** A mixed round: `count` questions drawn at random across every theme. */
export function prepareMixedQuestions(count = 10): PreparedQuestion[] {
  const banks = TRIVIA_QUESTIONS as Record<string, any[]>;
  const all: any[] = [];
  for (const id of Object.keys(banks)) for (const q of banks[id] ?? []) all.push(q);
  // No bank idx: a mixed draw spans banks, so it cannot become a duel.
  return shuffle(all).slice(0, count).map((q) => toPrepared(q));
}

const LETTER_LABELS = ['A', 'B', 'C', 'D'];

/** Seconds per practice / duel question. */
const QUESTION_SECONDS = 15;

const SIDE = 16;

// ─── Night header for the pre-game phases ──────────────────────────────────────

function PhaseHeader({ title, onBack, backLabel }: { title: string; onBack: () => void; backLabel: string }) {
  // R6: the app's one pushed-screen header (back arrow, 22 title).
  return (
    <View style={{ paddingHorizontal: SIDE }}>
      <SubpageHeader inset={false} onBack={onBack} backLabel={backLabel} title={title} />
    </View>
  );
}

// ─── CategoryPicker ───────────────────────────────────────────────────────────

// Boards (2026-12-27): two columns of hairline rows, the theme's small art at
// the left and its name beside it — the website's "choisis un thème".

// Grade-relevant ordering: when a student has chosen a filière (track), surface
// the trivia decks whose subject matches that track FIRST, keeping every other
// deck afterwards in its original order. Matching is a light keyword test
// against each category's id / name / description — no fragile id mapping — so
// new decks are picked up automatically and an unknown/empty track is a no-op.
const TRACK_TRIVIA_KEYWORDS: Record<string, string[]> = {
  SVT: ['svt', 'corps', 'bio', 'cellule', 'chim', 'scien', 'nature', 'math', 'géométri', 'geometri'],
  SMP: ['math', 'chim', 'physi', 'scien', 'formule', 'calcul', 'géométri', 'geometri'],
  SES: ['écono', 'econo', 'monnaie', 'social', 'gestion'],
  LET: ['angl', 'langue', 'lettre', 'littér', 'litter', 'proverbe', 'vocab', 'français', 'francais'],
  ARTS: ['art', 'musique', 'culture', 'cuisine'],
};

function orderCategoriesForTrack(cats: any[], track: string | null | undefined) {
  const keywords = track ? TRACK_TRIVIA_KEYWORDS[track] : undefined;
  if (!keywords || keywords.length === 0) return { list: cats, recommendedId: null as string | null };
  const relevant: any[] = [];
  const rest: any[] = [];
  for (const cat of cats) {
    const hay = `${cat.id} ${cat.name} ${cat.description ?? ''}`.toLowerCase();
    (keywords.some((k) => hay.includes(k)) ? relevant : rest).push(cat);
  }
  if (relevant.length === 0) return { list: cats, recommendedId: null as string | null };
  return { list: [...relevant, ...rest], recommendedId: relevant[0].id as string };
}

function CategoryPicker({
  onSelect, onMixed, onBack, header, isCreole, intent = 'practice', isAuthed = true, onSignIn, duelFriend = null,
}: {
  /** Mes amis › Défier: the friend this duel is for. */
  duelFriend?: DuelFriend | null;
  onSelect: (id: string) => void;
  onMixed: () => void;
  onBack: () => void;
  /** Rendered above the grid (the Défi du jour card). */
  header?: React.ReactNode;
  isCreole: boolean;
  /** Practice, or a friend challenge (a duel-able round only). */
  intent?: TriviaIntent;
  isAuthed?: boolean;
  onSignIn?: () => void;
}) {
  const track = useStore((s) => s.track);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const plan = intentPlan(intent);
  const copy = pickerCopy(intent, t);
  const { list: orderedCategories, recommendedId } = useMemo(
    () => orderCategoriesForTrack(TRIVIA_CATEGORIES as any[], track),
    [track],
  );
  const insets = useSafeAreaInsets();
  const guestDuel = intent === 'challenge' && !isAuthed;
  const hasBar = plan.allowMixed || guestDuel;
  // A guest cannot send a duel: a theme tap opens sign-in instead of a round they could not send.
  const pick = (id: string) => (guestDuel && onSignIn ? onSignIn() : onSelect(id));
  // "Défier un ami" has its own entry (TF 66 item 8): how it works, a received
  // code, your duels waiting for an answer, your rivals and results, then the themes.
  if (intent === 'challenge') {
    return (
      <DuelSetup
        categories={orderedCategories}
        recommendedId={recommendedId}
        onSelect={onSelect}
        onBack={onBack}
        isAuthed={isAuthed}
        onSignIn={onSignIn}
        isCreole={isCreole}
        friend={duelFriend}
      />
    );
  }
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <ScrollView contentContainerStyle={{ paddingBottom: hasBar ? actionBarSpace(insets.bottom) : 120 }} showsVerticalScrollIndicator={false}>
        <PhaseHeader
          title={copy.title}
          onBack={onBack}
          backLabel={t('Retour aux jeux', 'Tounen nan jwèt yo')}
        />
        <View style={{ paddingHorizontal: SIDE }}>
          {plan.showDaily && header ? <View style={{ marginTop: 8 }}>{header}</View> : null}
          {/* The same icon grid as Jeux › Quiz à thème (shared component). The
              suggested theme leads, marked "Suggéré". */}
          <IconGrid testID="picker-grid" style={{ marginTop: 20 }}>
            {orderedCategories.map((cat: any) => {
              const name = isCreole ? (cat.nameHt ?? cat.name) : cat.name;
              const recommended = cat.id === recommendedId;
              return (
                <IconTile
                  key={cat.id}
                  tid={`picker-theme-${cat.id}`}
                  art={cat.id}
                  name={name}
                  line={recommended ? t('Suggéré', 'Sijere') : undefined}
                  lineTone="accent"
                  a11y={`${name}${recommended ? t(', suggéré pour ta filière', ', sijere pou filyè w') : ''}`}
                  onPress={() => pick(cat.id)}
                />
              );
            })}
          </IconGrid>
        </View>
      </ScrollView>
      {/* Practice: the mixed draw is the primary. A guest duel: the one sign-in primary. */}
      {plan.allowMixed ? (
        <ActionBar primary={{ label: t('Jouer un mélange', 'Jwe yon melanj'), icon: Shuffle, onPress: onMixed, accessibilityLabel: t('Jouer un mélange de thèmes, 10 questions', 'Jwe yon melanj tèm, 10 kesyon') }} />
      ) : guestDuel && onSignIn ? (
        <ActionBar primary={{ label: t('Se connecter pour défier', 'Konekte pou defye'), icon: LogIn, onPress: onSignIn }} />
      ) : null}
    </View>
  );
}

// ─── RoundPicker ──────────────────────────────────────────────────────────────

const ROUND_OPTIONS = [
  { count: 10, label: '10 questions', labelHt: '10 kesyon', time: '~2 min', timeHt: '~2 min', desc: 'Rapide', descHt: 'Rapid' },
  { count: 25, label: '25 questions', labelHt: '25 kesyon', time: '~5 min', timeHt: '~5 min', desc: 'Standard', descHt: 'Estanda' },
  { count: 50, label: '50 questions', labelHt: '50 kesyon', time: '~10 min', timeHt: '~10 min', desc: 'Long', descHt: 'Long' },
  { count: 0, label: 'Tout', labelHt: 'Tout', time: 'Complet', timeHt: 'Konplè', desc: 'Toutes les questions', descHt: 'Tout kesyon yo' },
];

function RoundPicker({
  category, onPick, onBack, isCreole,
}: {
  category: any;
  onPick: (count: number) => void;
  onBack: () => void;
  isCreole: boolean;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const totalQuestions = (TRIVIA_QUESTIONS as Record<string, any[]>)[category.id]?.length ?? 0;
  const name = isCreole ? (category.nameHt ?? category.name) : category.name;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: C.bg }} contentContainerStyle={{ paddingBottom: 120 }} showsVerticalScrollIndicator={false}>
      <PhaseHeader
        title={name}
        onBack={onBack}
        backLabel={t('Retour aux thèmes', 'Tounen nan tèm yo')}
      />
      <View style={{ paddingHorizontal: SIDE, paddingTop: 12, gap: 10 }}>
        {ROUND_OPTIONS.filter((opt) => opt.count === 0 || opt.count <= totalQuestions).map((opt) => {
          const actualCount = opt.count === 0 ? totalQuestions : Math.min(opt.count, totalQuestions);
          if (actualCount === 0) return null;
          return (
            <NightRow
              key={opt.count}
              title={opt.count === 0 ? `${t('Tout', 'Tout')} (${totalQuestions})` : (isCreole ? opt.labelHt : opt.label)}
              meta={`${isCreole ? opt.descHt : opt.desc} / ${isCreole ? opt.timeHt : opt.time}`}
              onPress={() => onPick(opt.count)}
            />
          );
        })}
      </View>
    </ScrollView>
  );
}

// ─── QuizPlayer ───────────────────────────────────────────────────────────────

/** One answer row: 72h, a letter square, the answer text — and nothing else
 *  (no formula or symbol hints beside an answer: they give it away). */
function AnswerOption({
  opt, label, isCorrectOpt, isPicked, confirmed, onPress, reduceMotion, isCreole,
}: {
  opt: string;
  label: string;
  isCorrectOpt: boolean;
  isPicked: boolean;
  confirmed: boolean;
  onPress: () => void;
  reduceMotion: boolean;
  isCreole: boolean;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const scale = useSharedValue(1);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (!confirmed || reduceMotion) return;
    if (isCorrectOpt) {
      scale.value = withSequence(
        withTiming(1.04, { duration: 130, easing: Easing.out(Easing.quad) }),
        withSpring(1, { damping: 8, stiffness: 220, mass: 0.6 }),
      );
    } else if (isPicked) {
      shake.value = withSequence(
        withTiming(-6, { duration: 50, easing: Easing.linear }),
        withRepeat(withTiming(6, { duration: 70, easing: Easing.linear }), 4, true),
        withTiming(0, { duration: 50, easing: Easing.linear }),
      );
    }
  }, [confirmed, isCorrectOpt, isPicked, reduceMotion, scale, shake]);

  const animStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }, { translateX: shake.value }] }));

  // State is a tonal wash, never an edge: right = success wash, your wrong
  // pick = danger wash, the rest step back.
  const right = confirmed && isCorrectOpt;
  const wrong = confirmed && isPicked && !isCorrectOpt;
  // Direction A: tonal rows, no borders; state is a soft tint + a filled circle.
  const bg = right ? '#E8F5EE' : wrong ? '#FCECEC' : C.surface;
  const circleBg = right ? C.success : wrong ? C.danger : '#FFFFFF';
  const quiet = confirmed && !right && !wrong;

  return (
    <Animated.View style={animStyle}>
      <Press
        onPress={onPress}
        disabled={confirmed}
        accessibilityRole="button"
        accessibilityState={{ disabled: confirmed, selected: isPicked }}
        accessibilityLabel={`${label}. ${opt}${right ? t(', bonne réponse', ', bon repons') : wrong ? t(', ta réponse, incorrecte', ', repons ou, li pa bon') : ''}`}
        style={({ pressed }) => ({
          flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 56,
          paddingHorizontal: 14, paddingVertical: 12, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: bg,
          borderWidth: 1.5, borderColor: pressed && !confirmed ? C.signal : 'transparent',
          opacity: quiet ? 0.6 : 1,
        })}
      >
        <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: circleBg, alignItems: 'center', justifyContent: 'center' }}>
          {right ? <Icon as={Check} color="#FFFFFF" size="sm" />
            : wrong ? <Icon as={X} color="#FFFFFF" size="sm" />
              : <Text style={{ fontFamily: fonts.heading, fontSize: 13, color: C.ink }}>{label}</Text>}
        </View>
        <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: C.ink }}>{opt}</Text>
      </Press>
    </Animated.View>
  );
}

export interface QuizOpponent {
  seed: string;
  name: string;
  /** Their chosen avatar (wire string), when they made one. */
  avatar?: string | null;
  /** Their final score for this draw (duel), shown as the bar to beat. */
  score: number;
}

export function QuizPlayer({
  duel = null,
  questions,
  category,
  isCreole,
  onFinish,
  timerPolicy = 'pause',
  onQuit,
  title,
  opponent = null,
}: {
  questions?: PreparedQuestion[];
  /** A server-played duel: questions are dealt and graded one at a time. */
  duel?: DuelDriver | null;
  category: any;
  isCreole: boolean;
  /** `picks`: the French option text chosen per question (null = timeout) —
   *  what the server grades a duel from (shared/duelGrading). */
  onFinish: (score: number, total: number, mistakes: RoundMistake[], picks: (string | null)[], duel?: { result?: DuelPlayResult; error?: string }) => void;
  /**
   * What leaving the app does to the 15s question clock — see the TIMING
   * POLICY in utils/deadlineTimer.ts. 'pause' for solo practice (default),
   * 'run' for a scored duel, where the other player's clock did not stop.
   */
  timerPolicy?: BackgroundPolicy;
  /** The 44 close control; the host confirms before discarding progress. */
  onQuit?: () => void;
  /** Centred header title ("Trivia · Sciences"). */
  title?: string;
  /** A duel's challenger: the score strip reads "Toi vs <name>". */
  opponent?: QuizOpponent | null;
}) {
  const reduceMotion = useReduceMotion();
  const me = useStore((s) => s.user);
  const { avatar: myAvatar } = useMyAvatar();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [idx, setIdx] = useState(() => duel?.startK || 0);
  const [picked, setPicked] = useState<string | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [score, setScore] = useState(0);
  // Consecutive correct answers in THIS round — drives how much light a right
  // answer throws. Reset on a miss, so the build is something to protect.
  const [run, setRun] = useState(0);
  const mistakesRef = useRef<RoundMistake[]>([]);
  // Per-question outcome for the header's segments (true = right).
  const [outcomes, setOutcomes] = useState<boolean[]>([]);
  const picksRef = useRef<(string | null)[]>([]);

  // A server duel fills this in as it goes; any other round arrives complete.
  const [dealt, setDealt] = useState<(PreparedQuestion | null)[]>(() => (duel ? Array(duel.total).fill(null) : []));
  const rounds: (PreparedQuestion | null)[] = duel ? dealt : questions ?? [];
  const total = rounds.length;
  const q = rounds[idx] ?? undefined;
  const [seconds, setSeconds] = useState(QUESTION_SECONDS);
  // Server duel only: the pick on its way, and what failed.
  const [pending, setPending] = useState(false);
  const pendingRef = useRef(false);
  const [netError, setNetError] = useState<'deal' | 'send' | null>(null);
  const [dealNonce, setDealNonce] = useState(0);
  const duelEnd = useRef<{ result?: DuelPlayResult; error?: string }>({});

  useEffect(() => {
    if (!duel || q) return undefined;
    let live = true;
    duel.question(idx).then((r) => {
      if (!live) return;
      if (!r.question) { setNetError('deal'); return; }
      setNetError(null);
      setSeconds(Math.max(1, QUESTION_SECONDS - Math.floor((r.elapsedMs || 0) / 1000)));
      const d: DealtQuestion = r.question;
      // No answer until the server grades the pick.
      setDealt((all) => all.map((x, i) => (i === idx ? {
        q: d.q, qHt: d.qHt ?? d.q, options: d.options, correctAnswer: '',
        ...(d.optionsHt ? { optionsHt: d.optionsHt } : {}),
        flag: d.flag ?? undefined,
      } : x)));
    });
    return () => { live = false; };
  }, [duel, idx, q, dealNonce]);
  // Language-resolved view: Kreyòl options only when the pair exists (the
  // aligned shuffle in toPrepared guarantees FR/HT share one permutation).
  // Selection and correctness both operate on the DISPLAYED strings.
  const correctFor = useCallback(
    (question?: PreparedQuestion) =>
      isCreole && question?.optionsHt && question.correctAnswerHt
        ? question.correctAnswerHt
        : question?.correctAnswer,
    [isCreole],
  );
  const displayOptions = isCreole && q?.optionsHt ? q.optionsHt : q?.options ?? [];
  const isCorrect = confirmed && picked === correctFor(q);

  // Deadline-based: re-derived from Date.now() on every tick, so a suspended
  // interval can never make the clock drift. Frozen once answered.
  const { timeLeft } = useDeadlineCountdown(duel ? seconds : QUESTION_SECONDS, {
    policy: timerPolicy,
    paused: confirmed || pending || !q,
    // A dealt question restarts the clock: it had none while it loaded.
    resetKey: duel ? `${idx}:${q ? 1 : 0}` : idx,
    tickMs: 100,
  });

  useEffect(() => {
    setPicked(null);
    setConfirmed(false);
  }, [idx]);

  // Marks a pick against a question whose answer is known.
  const grade = useCallback((asked: PreparedQuestion, choice: string | null, correct: boolean) => {
    setConfirmed(true);
    // Canonical French text of the pick: FR and HT options share one order.
    const shown = isCreole && asked.optionsHt ? asked.optionsHt : asked.options;
    const at = choice === null ? -1 : shown.indexOf(choice);
    picksRef.current[idx] = at >= 0 ? asked.options[at] ?? null : null;
    setOutcomes((o) => { const n = [...o]; n[idx] = correct; return n; });
    if (correct) {
      success();
      setScore((s) => s + 1);
      setRun((r) => r + 1);
    } else {
      warn();
      setRun(0);
      mistakesRef.current.push({ q: asked, chosen: choice });
    }
    // Crowd-difficulty logging (canonical FR stem so IDs match across langs).
    if (asked.q) logAnswerEvent(asked.q, correct);
  }, [isCreole, idx]);

  /** Server duel: send the pick, then learn the answer. Safe to send again. */
  const send = useCallback(async (choice: string | null) => {
    if (!duel || !q) return;
    setNetError(null);
    const shown = isCreole && q.optionsHt ? q.optionsHt : q.options;
    const at = choice === null ? -1 : shown.indexOf(choice);
    const r = await duel.answer(idx, at < 0 ? null : at);
    if (!r.grade) { setNetError('send'); return; }
    const g = r.grade;
    if (g.result || g.resultError) duelEnd.current = { result: g.result, error: g.resultError };
    const graded: PreparedQuestion = {
      ...q,
      correctAnswer: q.options[g.answerIndex],
      ...(q.optionsHt ? { correctAnswerHt: q.optionsHt[g.answerIndex] } : {}),
      explanation: g.explanation,
      explanationHt: g.explanationHt,
    };
    setDealt((all) => all.map((x, i) => (i === idx ? graded : x)));
    pendingRef.current = false;
    setPending(false);
    // A right pick that arrived too late is shown as time up.
    grade(graded, !g.correct && at === g.answerIndex ? null : choice, g.correct);
  }, [duel, q, idx, isCreole, grade]);

  // A tap IS the answer (one tap, no confirm step) — committed at once.
  const commit = useCallback((choice: string | null) => {
    if (confirmed || pendingRef.current || !q) return;
    setPicked(choice);
    if (duel) {
      pendingRef.current = true;
      setPending(true);
      void send(choice);
      return;
    }
    grade(q, choice, choice !== null && choice === correctFor(q));
  }, [confirmed, q, duel, send, grade, correctFor]);

  // Time ran out with nothing chosen → a miss.
  useEffect(() => {
    if (timeLeft === 0 && !confirmed) commit(null);
  }, [timeLeft, confirmed, commit]);

  const handleNext = () => {
    tapLight();
    if (idx + 1 >= total) {
      // The server's count is the real one (a resumed round missed some here).
      const { result, error } = duelEnd.current;
      onFinish(result ? result.score : score, total, mistakesRef.current, Array.from({ length: total }, (_, i) => picksRef.current[i] ?? null), duel ? { result, error } : undefined);
    }
    else setIdx((i) => i + 1);
  };

  if (!q) {
    if (!duel) return null;
    return (
      <View style={{ flex: 1, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', gap: 16, padding: SIDE }}>
        <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.regular, fontSize: 17, color: C.muted, textAlign: 'center' }}>
          {netError ? t('La question n’a pas pu être chargée.', 'Nou pa t ka chaje kesyon an.') : t('Chargement…', 'N ap chaje…')}
        </Text>
        {netError ? <ArenaButton label={t('Réessayer', 'Eseye ankò')} onPress={() => { setNetError(null); setDealNonce((n) => n + 1); }} /> : null}
        {onQuit ? (
          <Press onPress={onQuit} accessibilityRole="button" accessibilityLabel={t('Quitter la partie', 'Kite pati a')} style={{ minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: C.muted }}>{t('Quitter', 'Kite')}</Text>
          </Press>
        ) : null}
      </View>
    );
  }

  const questionText = mathToText(isCreole ? q.qHt : q.q);
  const urgent = !confirmed && timeLeft <= 5;
  const categoryName = category ? (isCreole ? (category.nameHt ?? category.name) : category.name) : '';
  const explanation = isCreole ? (q.explanationHt ?? q.explanation) : q.explanation;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Direction A header: a plain ✕, the round as segments (right ink, wrong
          muted red, current outlined), the clock. The segments say "3 / 10". */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SIDE, paddingTop: 8, minHeight: 44 }}>
        {onQuit ? (
          <Press onPress={onQuit} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Quitter la partie', 'Kite pati a')} style={({ pressed }) => ({ width: 32, height: 44, justifyContent: 'center', opacity: pressed ? 0.5 : 1 })}>
            <Icon as={X} color={C.ink} size="lg" />
          </Press>
        ) : null}
        <View
          accessible
          accessibilityRole="progressbar"
          accessibilityLabel={`${title ?? `Trivia / ${categoryName}`}. ${t('Question', 'Kesyon')} ${idx + 1} / ${total}`}
          style={{ flex: 1, flexDirection: 'row', gap: 4 }}
        >
          {rounds.map((_, i) => {
            const o = outcomes[i];
            const bgSeg = o === true ? C.signal : o === false ? '#E8A3A3' : i === idx ? '#B9C7DC' : '#E1E7F0';
            return <View key={i} style={{ flex: 1, height: 5, borderRadius: 3, backgroundColor: bgSeg }} />;
          })}
        </View>
        <View
          accessible
          accessibilityRole="timer"
          accessibilityLabel={t(`${timeLeft} secondes`, `${timeLeft} segonn`)}
          accessibilityLiveRegion={urgent ? 'polite' : 'none'}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minWidth: 44, justifyContent: 'flex-end' }}
        >
          <Icon as={Clock} color={urgent ? C.danger : C.muted} size="sm" />
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: urgent ? C.danger : C.ink, fontVariant: ['tabular-nums'], minWidth: 20, textAlign: 'right' }}>{timeLeft}</Text>
        </View>
      </View>

      <PlayLayout
        gutter={SIDE}
        reserveFooter
        question={(
          <>
        {/* Score: one compact line, no rules. In a duel, the score to beat on the right. */}
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar seed={me?.uid || 'toi'} config={myAvatar} size={28} mood={confirmed ? (isCorrect ? 'celebrating' : 'recovering') : 'focused'} />
          <ScoreCounter value={score} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: C.ink, fontVariant: ['tabular-nums'] }} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: C.muted, marginLeft: -6 }}>pts</Text>
          <View style={{ flex: 1 }} />
          {opponent ? (
            <View accessible accessibilityLabel={t(`${opponent.name} : ${opponent.score}`, `${opponent.name} : ${opponent.score}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1 }}>
              <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, color: C.muted }}>{opponent.name}</Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: C.ink, fontVariant: ['tabular-nums'] }}>{opponent.score}</Text>
              <Avatar seed={opponent.seed} config={opponent.avatar} size={28} />
            </View>
          ) : (
            <View accessible accessibilityLabel={t(`Série ${run}`, `Seri ${run}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
              <Icon as={Flame} color={run > 1 ? '#F97316' : C.muted} size="md" />
              <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: run > 1 ? C.ink : C.muted, fontVariant: ['tabular-nums'] }}>{run}</Text>
            </View>
          )}
        </View>

        {/* The flag IS the question in the flags theme — it stays. */}
        {/* Real flag artwork (bundled SVG); nothing when we have none — never the emoji. */}
        {q.flag != null ? (
          <View style={{ alignItems: 'center', marginTop: 4 }}>
            <Flag emoji={q.flag} width={180} accessibilityLabel={t('Drapeau', 'Drapo')} />
          </View>
        ) : null}

        {/* Question card */}
        <StageEnter playKey={idx} index={0} springy>
          <View style={{ paddingVertical: 8, gap: 10 }}>
            {/* No category eyebrow here: every caller's header title already
                names the round ("Défi du jour", "Trivia / Sciences",
                "Défi / Sciences"), so a dot-label repeated it. */}
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 31, letterSpacing: -0.4, color: C.ink }}>
              {questionText}
            </Text>
          </View>
        </StageEnter>

          </>
        )}
        feedback={netError === 'send' ? (
          <View accessibilityLiveRegion="polite" style={{ gap: 8 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: C.danger }}>{t('Ta réponse n’est pas partie.', 'Repons ou pa pati.')}</Text>
            <ArenaButton label={t('Renvoyer', 'Voye ankò')} onPress={() => void send(picked)} />
          </View>
        ) : confirmed ? (
          <PopIn from={0.96} style={{ gap: 6 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {isCorrect ? <Icon as={Check} color={C.success} size="md" /> : picked === null ? <Icon as={Clock} color={C.danger} size="md" /> : <Icon as={X} color={C.danger} size="md" />}
              <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.heading, fontSize: 17, color: isCorrect ? C.success : C.danger }}>
                {isCorrect ? t('Bravo !', 'Bravo !') : picked === null ? t('Temps écoulé', 'Tan an fini') : t('Pas tout à fait', 'Pa tout bon')}
              </Text>
            </View>
            {explanation ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: C.muted }}>{explanation}</Text> : null}
          </PopIn>
        ) : null}
        answers={(
        <View style={{ gap: 10 }}>
          {confirmed && isCorrect ? <CorrectFlash playKey={idx} streak={run} /> : null}
          {displayOptions.map((opt, i) => (
            <StageEnter key={i} playKey={idx} index={i + 1}>
              <AnswerOption
                opt={opt}
                label={LETTER_LABELS[i] ?? String(i + 1)}
                isPicked={opt === picked}
                isCorrectOpt={opt === correctFor(q)}
                confirmed={confirmed}
                onPress={() => { select(); commit(opt); }}
                reduceMotion={reduceMotion}
                isCreole={isCreole}
              />
            </StageEnter>
          ))}
        </View>
        )}
        footer={confirmed ? (
          <Press
            onPress={handleNext}
            accessibilityRole="button"
            accessibilityLabel={idx + 1 >= total ? t('Voir le résultat', 'Wè rezilta a') : t('Question suivante', 'Pwochen kesyon')}
            style={({ pressed }) => ({ height: 52, borderRadius: CORNER, borderCurve: 'continuous', backgroundColor: C.coral, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
          >
            <Text style={{ fontFamily: fonts.heading, fontSize: 17, letterSpacing: -0.2, color: C.onCoral }}>
              {idx + 1 >= total ? t('Voir le résultat', 'Wè rezilta a') : t('Question suivante', 'Pwochen kesyon')}
            </Text>
            <Icon as={ArrowRight} color={C.onCoral} size="md" />
          </Press>
        ) : null}
      />
    </View>
  );
}

// ─── TriviaResults ─────────────────────────────────────────────────────────────

function TriviaResults({
  score, total, category, reward, dailyReplay, mistakes, freezeEarned,
  onRetry, onChooseCategory, onChallenge, isCreole, intent = 'practice', sentDuel = null, duelFriend = null,
}: {
  duelFriend?: DuelFriend | null;
  /** The duel minted from this round (the waiting state shows once it exists). */
  sentDuel?: CreatedChallenge | null;
  score: number;
  total: number;
  category: any;
  /** The real reward from recordResult (arrives async; null while pending). */
  reward: any | null;
  /** True when this round replayed an already-completed Daily (earns 0 XP). */
  dailyReplay: boolean;
  mistakes: RoundMistake[];
  freezeEarned: boolean;
  onRetry: () => void;
  onChooseCategory: () => void;
  /** "Défier un ami" — present only when this round can become a duel. */
  onChallenge?: (() => Promise<void>) | null;
  isCreole: boolean;
  /** A round started from "Défier un ami" leads with sending the duel. */
  intent?: TriviaIntent;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const { streak } = useStreak();
  const [challenging, setChallenging] = useState(false);
  const [review, setReview] = useState(false);
  const pct = total > 0 ? Math.round((score / total) * 100) : 0;
  // The service's real numbers the moment they land; until then the same math
  // the service runs (xpBreakdown), so the chip never lies about bonuses.
  const isDaily = category?.id === 'daily';
  const breakdown = reward?.breakdown ?? xpBreakdown({ score, total, isDaily, dailyAlreadyDone: dailyReplay });
  const xpEarned = reward?.xpEarned ?? breakdown.total;
  const categoryName = isCreole ? (category.nameHt ?? category.name) : category.name;
  const shareRef = useRef<ShareCardCaptureHandle>(null);
  // Share by the canonical (FR) category name so the same card reads
  // consistently; the card localizes its own chrome via `lang`.
  const shareSubject = `Trivia / ${category.name ?? categoryName}`;
  const days = streak?.currentStreak ?? 0;

  useEffect(() => {
    if (pct >= 80) success();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const headline = pct >= 100
    ? t('Sans faute', 'San fot')
    : pct >= 80
      ? t('Excellent', 'Ekselan')
      : pct >= 60
        ? t('Bon travail', 'Bon travay')
        : t('Continue à t’entraîner', 'Kontinye antrene w');

  const winW = Dimensions.get('window').width;
  const previewW = Math.min(winW - SIDE * 2, 380) * 0.72;

  const leadChallenge = resultPrimary(intent, !!onChallenge) === 'challenge';
  const shareAction = {
    label: t('Partager', 'Pataje'),
    icon: <Icon as={Share2} color={C.onCoral} size="md" />,
    onPress: () => shareRef.current?.share({ mode: 'score', subject: shareSubject, score, total }),
  };
  const challengeAction = onChallenge ? {
    label: challenging
      ? t('Préparation du défi…', 'N ap prepare defi a…')
      : leadChallenge ? t('Envoyer le défi', 'Voye defi a') : t('Défier un ami', 'Defye yon zanmi'),
    icon: <Icon as={Swords} color={leadChallenge ? C.onCoral : C.ink} size="md" />,
    busy: challenging,
    accessibilityHint: t('Joue une manche défi sur ce thème, puis envoie-la', 'Jwe yon pati defi sou tèm sa a, epi voye l'),
    onPress: async () => {
      if (challenging) return;
      setChallenging(true);
      try { await onChallenge(); } finally { setChallenging(false); }
    },
  } : null;

  // Once the duel exists, the pinned primary sends it on WhatsApp (the panel
  // above carries the code and "any other app").
  const whatsappAction = sentDuel ? {
    label: t('Envoyer sur WhatsApp', 'Voye sou WhatsApp'),
    icon: <Icon as={Swords} color={C.onCoral} size="md" />,
    onPress: async () => {
      const message = await buildChallengeShareMessage({ categoryLabel: categoryName, score, total, url: sentDuel.url, lang: isCreole ? 'ht' : 'fr' });
      await sendDuelWhatsApp(message);
    },
  } : null;

  return (
    <>
      <ShareCardCapture ref={shareRef} />
      <NightResult
        title={t('Résultat', 'Rezilta')}
        subtitle={isDaily ? categoryName : `Trivia / ${categoryName}`}
        onClose={onChooseCategory}
        closeLabel={t('Fermer', 'Fèmen')}
        me={{ seed: user?.uid || 'toi', label: t('Toi', 'Ou') }}
        winner={pct >= 80 ? 'me' : null}
        headline={headline}
        score={score}
        total={total}
        scoreEarned={score > 0}
        scoreLine={t(`${pct} % de bonnes réponses`, `${pct} % bon repons`)}
        chips={(
          <>
            {xpEarned > 0 ? <RewardChip earned icon={<Icon as={Zap} color={C.gold} size="sm" />} label={`+${xpEarned} XP`} /> : null}
            {breakdown.perfect > 0 ? <RewardChip earned label={t(`+${breakdown.perfect} sans faute`, `+${breakdown.perfect} san fot`)} /> : null}
            {breakdown.dailyBonus > 0 ? <RewardChip earned label={t(`+${breakdown.dailyBonus} défi du jour`, `+${breakdown.dailyBonus} defi jodi a`)} /> : null}
            {reward?.leveledUp ? <RewardChip earned icon={<Icon as={Crown} color={C.gold} size="sm" />} label={t(`Niveau ${reward.newLevel}`, `Nivo ${reward.newLevel}`)} /> : null}
            {freezeEarned ? <RewardChip earned icon={<Icon as={Snowflake} color={C.gold} size="sm" />} label={t('Gel de série gagné', 'Jèl seri genyen')} /> : null}
            {days > 0 ? <RewardChip icon={<Icon as={Flame} color={C.coral} size="sm" />} label={t(`Série ${days} jours`, `Seri ${days} jou`)} /> : null}
          </>
        )}
        primary={whatsappAction ?? (leadChallenge && challengeAction ? challengeAction : shareAction)}
        secondary={[
          ...(leadChallenge ? [{ ...shareAction, icon: <Icon as={Share2} color={C.ink} size="md" /> }] : []),
          { label: t('Rejouer', 'Rejwe'), icon: <Icon as={RefreshCw} color={C.ink} size="md" />, onPress: onRetry },
          ...(!leadChallenge && challengeAction && !sentDuel ? [challengeAction] : []),
        ]}
        link={mistakes.length > 0
          ? { label: review ? t('Masquer mes erreurs', 'Kache erè m yo') : t(`Revoir mes erreurs (${mistakes.length})`, `Revize erè m yo (${mistakes.length})`), onPress: () => setReview((r) => !r) }
          : { label: t('Choisir un autre thème', 'Chwazi yon lòt tèm'), onPress: onChooseCategory }}
      >
        {sentDuel && category?.id ? (
          <DuelSendPanel code={sentDuel.code} categoryId={category.id} score={score} total={total} expiresAt={sentDuel.expiresAt} isCreole={isCreole} friend={duelFriend} />
        ) : intent === 'challenge' ? (
          <Text style={[arenaType.body, { color: C.inkSoft, textAlign: 'center' }]}>
            {onChallenge
              ? t(
                `Envoie le lien : ton ami joue ces ${total} questions quand il veut et essaie de battre ton ${score} sur ${total}.`,
                `Voye lyen an : zanmi w jwe ${total} kesyon sa yo lè li vle e li eseye bat ${score} sou ${total} ou a.`,
              )
              : t('Connecte-toi pour envoyer ce défi à un ami.', 'Konekte pou w voye defi sa a bay yon zanmi.')}
          </Text>
        ) : null}
        {dailyReplay || reward?.guest ? (
          <Text style={[arenaType.status, { color: C.muted, textAlign: 'center' }]}>
            {dailyReplay
              ? t("Défi déjà joué aujourd'hui : manche d'entraînement (0 XP).", 'Defi a te fèt deja jodi a : antrennman (0 XP).')
              : t('Connecte-toi pour garder tes XP.', 'Konekte pou kenbe XP ou.')}
          </Text>
        ) : null}

        {/* Revoir mes erreurs — a wrong answer should teach, not just count. */}
        {review && mistakes.length > 0 ? (
          <View style={{ gap: 10 }}>
            {mistakes.map((m, i) => {
              // `chosen` was captured as the DISPLAYED string, so the right
              // answer and explanation resolve in the same language.
              const correct = isCreole && m.q.optionsHt && m.q.correctAnswerHt ? m.q.correctAnswerHt : m.q.correctAnswer;
              const expl = isCreole ? (m.q.explanationHt ?? m.q.explanation) : m.q.explanation;
              return (
                <View key={i} style={{ paddingVertical: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
                  <Text style={[arenaType.name, { fontSize: 15, lineHeight: 20, color: C.ink }]}>{mathToText(isCreole ? m.q.qHt : m.q.q)}</Text>
                  <Text style={[arenaType.status, { color: C.danger }]}>
                    {t('Toi : ', 'Ou : ')}{m.chosen ?? t('temps écoulé', 'tan an fini')}
                  </Text>
                  <Text style={[arenaType.status, { color: C.success }]}>{t('Réponse : ', 'Repons : ')}{correct}</Text>
                  {expl ? <Text style={[arenaType.body, { color: C.muted }]}>{expl}</Text> : null}
                </View>
              );
            })}
          </View>
        ) : null}

        {/* Aperçu du partage — exactly the card that will be posted. */}
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }}>
            <Text style={[nightType.cardTitle, { color: C.ink }]}>{t('Aperçu du partage', 'Apèsi pataj la')}</Text>
            <Text style={[arenaType.status, { color: C.muted }]}>Story / 9:16</Text>
          </View>
          <View accessible accessibilityLabel={t('Aperçu de la carte à partager', 'Apèsi kat pou pataje a')} style={{ alignSelf: 'center', borderRadius: CORNER, overflow: 'hidden' }}>
            <ShareCard data={{ mode: 'score', subject: shareSubject, score, total }} lang={isCreole ? 'ht' : 'fr'} width={previewW} />
          </View>
        </View>

        {/* What that score did to the school race — the reason to play the
            next round, shown at the one moment the player is looking. */}
        <SchoolRace isCreole={isCreole} compact />
      </NightResult>
    </>
  );
}

// ─── Main TriviaScreen ────────────────────────────────────────────────────────

export default function TriviaScreen() {
  const { user, language, incrementGuestInteraction, setFocusMode, pendingDailyChallenge, setPendingDailyChallenge, quizAttempts, recordQuizAttempt } = useStore();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  useNightStatusBar(false);

  const { profile, recordResult, recordGameResult, daily, isAuthed } = useTrivia();
  const { recordActivity } = useStreak();
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const qc = useQueryClient();
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);

  const [phase, setPhase] = useState<TriviaPhase>('hub');
  useCompetitiveRound(phase === 'playing' || phase === 'arcade');
  // Practice or friend challenge — carried from the host to the result (M1).
  const [intent, setIntent] = useState<TriviaIntent>('practice');
  // Mes amis › Défier hands over the friend (uid + alias) with intent 'challenge'.
  const [duelFriend, setDuelFriend] = useState<DuelFriend | null>(null);
  const startTrivia = useCallback((next?: TriviaIntent) => {
    setIntent(parseTriviaIntent(next));
    setSelectedCategory(null);
    setIsDailyRound(false);
    setPhase('categories');
  }, []);
  const [selectedGame, setSelectedGame] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<any>(null);
  const [roundSize, setRoundSize] = useState(10);
  const [questions, setQuestions] = useState<PreparedQuestion[]>([]);
  const [finalScore, setFinalScore] = useState<{ score: number; total: number; picks?: (string | null)[] }>({ score: 0, total: 0 });
  // True while the active round is today's Daily Challenge (drives the +50 XP
  // bonus + completedToday tracking, via recordResult({ isDaily: true })).
  const [isDailyRound, setIsDailyRound] = useState(false);
  // Round outcome surfaced by the results screen: the real reward object from
  // recordResult (async), the review list, and one-shot celebration flags.
  const [lastReward, setLastReward] = useState<any>(null);
  const [roundMistakes, setRoundMistakes] = useState<RoundMistake[]>([]);
  const [wasDailyReplay, setWasDailyReplay] = useState(false);
  const [freezeEarned, setFreezeEarned] = useState(false);
  // The duel minted from the finished round (its waiting state on the result).
  const [sentDuel, setSentDuel] = useState<CreatedChallenge | null>(null);
  // Transient hub note when the home deep-link lands after the daily is done.
  const [dailyDoneNote, setDailyDoneNote] = useState(false);

  // Hide the floating tab bar during an active game / results so it never
  // covers the answers and the next button. Reset when leaving the tab.
  useFocusEffect(
    useCallback(() => {
      setFocusMode(phase === 'playing' || phase === 'results' || phase === 'arcade');
      return () => setFocusMode(false);
    }, [phase, setFocusMode]),
  );

  // Tapping the "Jeux" tab returns to the hub. This screen is phase-based (not
  // a navigation stack), so we reset the local phase ourselves.
  useEffect(() => {
    const unsub = navigation.addListener('tabPress', () => {
      setIntent('practice');
      setDuelFriend(null);
      setPhase('hub');
      setSelectedGame(null);
      setSelectedCategory(null);
      setIsDailyRound(false);
    });
    return unsub;
  }, [navigation]);

  const highScores: Record<string, number> = (profile as any)?.games?.highScores || {};

  // Launch today's Daily Challenge: a fixed, shared 10-question round drawn
  // across all categories, under a synthetic 'daily' category.
  const startDaily = useCallback(() => {
    const qs = prepareDailyQuestions(10);
    if (!qs.length) return;
    setSelectedCategory({ id: 'daily', name: 'Défi du jour', nameHt: 'Defi jodi a' });
    setQuestions(qs);
    setRoundSize(qs.length);
    setIsDailyRound(true);
    setPhase('playing');
  }, []);

  const startMixed = useCallback(() => {
    tapMedium();
    const qs = prepareMixedQuestions(10);
    if (!qs.length) return;
    setSelectedCategory({ id: 'mixed', name: 'Mélange de thèmes', nameHt: 'Melanj tèm' });
    setQuestions(qs);
    setRoundSize(qs.length);
    setIsDailyRound(false);
    setPhase('playing');
  }, []);

  // Deep-link from the home "Défi du jour" widget: it sets a transient store
  // flag, then navigates to this tab. Consume it on focus (once). When today's
  // challenge is already done, acknowledge it instead of a dead tap.
  useFocusEffect(
    useCallback(() => {
      if (pendingDailyChallenge) {
        setPendingDailyChallenge(false);
        if (!daily?.completedToday) startDaily();
        else setDailyDoneNote(true);
      }
    }, [pendingDailyChallenge, setPendingDailyChallenge, daily, startDaily]),
  );

  // The ArenaHub root route hands its intent over as a tab param (practice or
  // challenge, with a nonce so the same intent twice still lands). Consume it
  // once, then clear it so a later tab visit does not replay it.
  const routeIntent = route?.params?.intent;
  const routeNonce = route?.params?.nonce;
  const routeDuelTheme: string | undefined = route?.params?.duelTheme;
  useEffect(() => {
    if (!routeIntent) return;
    startTrivia(parseTriviaIntent(routeIntent));
    setDuelFriend(parseTriviaIntent(routeIntent) === 'challenge' ? cleanDuelFriend(route?.params?.friend) : null);
    // A rematch from a duel result: that theme's duel round, straight away.
    const cat = routeDuelTheme ? TRIVIA_CATEGORIES.find((c: any) => c.id === routeDuelTheme) : null;
    if (cat && parseTriviaIntent(routeIntent) === 'challenge') {
      const available = (TRIVIA_QUESTIONS as Record<string, any[]>)[cat.id]?.length ?? 0;
      const n = roundSizeFor('challenge', available);
      if (n) {
        setSelectedCategory(cat);
        setQuestions(prepareQuestions(cat.id, n));
        setRoundSize(n);
        setPhase('playing');
      }
    }
    navigation.setParams({ intent: undefined, nonce: undefined, duelTheme: undefined, friend: undefined });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the friend rides with the nonce
  }, [routeIntent, routeNonce, routeDuelTheme, startTrivia, navigation]);

  useEffect(() => {
    if (!dailyDoneNote) return;
    const tmr = setTimeout(() => setDailyDoneNote(false), 3500);
    return () => clearTimeout(tmr);
  }, [dailyDoneNote]);

  const challengeable = !!isAuthed && !isDailyRound && !!selectedCategory?.id
    && selectedCategory.id !== 'daily' && selectedCategory.id !== 'mixed';

  // A duel is played on the server's terms, so it is its own round: dealt,
  // timed and graded there (api/challenges/play).
  const [duel, setDuel] = useState<DuelDriver | null>(null);
  const startDuelRound = useCallback(async (categoryId: string) => {
    const available = (TRIVIA_QUESTIONS as Record<string, any[]>)[categoryId]?.length ?? 0;
    const { driver } = await startServerDuel({ categoryId, size: roundSizeFor('challenge', available) ?? CHALLENGE_ROUND });
    if (!driver) {
      Alert.alert(
        isCreole ? 'Defi a pa t louvri' : "Le défi ne s'est pas ouvert",
        isCreole ? 'Verifye koneksyon ou epi eseye ankò.' : 'Vérifie ta connexion et réessaie.',
      );
      return;
    }
    tapMedium();
    setDuel(driver);
    setSentDuel(null);
    setPhase('playing');
  }, [isCreole]);

  // A theme opened from a Jeux tile returns to the hub, not to the theme list.
  const [themeFromHub, setThemeFromHub] = useState(false);
  const handleSelectCategory = useCallback((categoryId: string) => {
    select();
    setThemeFromHub(false);
    const cat = TRIVIA_CATEGORIES.find((c: any) => c.id === categoryId);
    setSelectedCategory(cat ?? null);
    setIsDailyRound(false);
    // A challenge plays a fixed short round straight away: the duel is the
    // point, not the round size.
    const available = (TRIVIA_QUESTIONS as Record<string, any[]>)[categoryId]?.length ?? 0;
    const fixed = cat ? roundSizeFor(intent, available) : null;
    setDuel(null);
    if (fixed && intent === 'challenge' && isAuthed) {
      void startDuelRound(categoryId);
      return;
    }
    if (fixed) {
      setQuestions(prepareQuestions(categoryId, fixed));
      setRoundSize(fixed);
      setPhase('playing');
      return;
    }
    setPhase('roundPicker');
  }, [intent, isAuthed, startDuelRound]);

  // A "Quiz à thème" tile on the Jeux tab: that theme, in practice, straight to the round picker.
  const startTheme = useCallback((categoryId: string) => {
    const cat = TRIVIA_CATEGORIES.find((c: any) => c.id === categoryId);
    if (!cat) return;
    select();
    setThemeFromHub(true);
    setIntent('practice');
    setSelectedCategory(cat);
    setIsDailyRound(false);
    setPhase('roundPicker');
  }, []);

  const handlePickRound = useCallback(
    (count: number) => {
      if (!selectedCategory) return;
      tapMedium();
      setDuel(null);
      const qs = prepareQuestions(selectedCategory.id, count);
      setQuestions(qs);
      setRoundSize(count);
      setPhase('playing');
    },
    [selectedCategory],
  );

  const handleGameFinish = useCallback(
    (score: number, total: number, mistakes: RoundMistake[] = [], picks: (string | null)[] = [], duelEnd?: { result?: DuelPlayResult }) => {
      // Captured BEFORE recording flips completedToday, so the results screen
      // knows whether this round was a 0-XP replay of a finished daily.
      const dailyReplay = isDailyRound && !!daily?.completedToday;
      setFinalScore({ score, total, picks });
      const minted = duelEnd?.result;
      setSentDuel(minted?.url ? { code: minted.code, url: minted.url, appUrl: minted.appUrl!, expiresAt: minted.expiresAt! } : null);
      setRoundMistakes(mistakes);
      setWasDailyReplay(dailyReplay);
      setLastReward(null);
      setFreezeEarned(false);
      setPhase('results');
      incrementGuestInteraction();

      recordActivity('game').catch(console.warn);

      // Weekly-goal bookkeeping: a trivia round is a quiz. Crossing the weekly
      // goal earns a streak freeze (service caps the stash at 2).
      const before = countQuizzesThisWeek(Object.values(quizAttempts as Record<string, any[]>).flat());
      recordQuizAttempt(`trivia:${selectedCategory?.id || 'mixed'}`, { score, total, date: Date.now(), source: 'trivia' });
      if (user?.uid && before < WEEKLY_QUIZ_GOAL && before + 1 >= WEEKLY_QUIZ_GOAL) {
        awardStreakFreeze(user.uid)
          .then(() => {
            setFreezeEarned(true);
            qc.invalidateQueries({ queryKey: ['global-streak'] });
          })
          .catch(() => {});
      }

      // Persist XP/profile via the shared gamification service, and hand the
      // REAL reward (breakdown, level-up, guest flag) to the results screen.
      // Leaderboard submission happens inside recordResult.
      recordResult({ category: selectedCategory?.id, score, total, isDaily: isDailyRound })
        .then((reward) => {
          setLastReward(reward ?? null);
          if (!user?.uid) return null;
          return getWeeklyTop(50).then((top) => {
            const entry = top.find((e: any) => e.id === user.uid);
            if (entry && entry.rank <= 10) notifyLeaderboardRank(entry.rank).catch(() => {});
          });
        })
        .catch(console.warn);
    },
    [recordActivity, user, incrementGuestInteraction, recordResult, selectedCategory, isDailyRound, daily, quizAttempts, recordQuizAttempt, qc],
  );

  // Home's game rail / Explorer hand over `game` (open it directly) or `hub` (a
  // hub segment; the old "records" lands on Classement › Par jeu). Consumed once.
  const routeGame: string | undefined = route?.params?.game;
  const routeHub: string | undefined = route?.params?.hub;
  const [hubRequest, setHubRequest] = useState<{ tab: 'jouer' | 'arene' | 'classement'; scope?: 'game'; nonce: number } | null>(null);
  useEffect(() => {
    if (!routeGame && !routeHub) return;
    if (routeGame) {
      if (routeGame === 'trivia') startTrivia('practice');
      else if (GAMES.some((g) => g.id === routeGame)) { setSelectedGame(routeGame); setPhase('arcade'); }
      else if (TRIVIA_CATEGORIES.some((c: any) => c.id === routeGame)) startTheme(routeGame);
    } else if (routeHub) {
      setPhase('hub');
      setHubRequest(routeHub === 'records'
        ? { tab: 'classement', scope: 'game', nonce: Date.now() }
        : { tab: routeHub === 'jouer' || routeHub === 'classement' ? routeHub : 'arene', nonce: Date.now() });
    }
    navigation.setParams({ game: undefined, hub: undefined });
  }, [routeGame, routeHub, startTrivia, startTheme, navigation]);

  const exitToHub = useCallback(() => {
    setIntent('practice');
    setDuelFriend(null);
    setPhase('hub');
    setSelectedGame(null);
    setSelectedCategory(null);
    setIsDailyRound(false);
  }, []);

  const arcadeProps = { isCreole, onExit: exitToHub, onRecord: recordGameResult };

  // "Rejouer" — the same theme and size; the Daily replays today's fixed set
  // (its +50 XP is awarded once a day; the service dedupes).
  const handleRetry = useCallback(() => {
    tapMedium();
    if (isDailyRound) {
      const qs = prepareDailyQuestions(roundSize || 10);
      if (qs.length) {
        setQuestions(qs);
        setPhase('playing');
      }
      return;
    }
    if (selectedCategory?.id === 'mixed') {
      setQuestions(prepareMixedQuestions(roundSize || 10));
      setPhase('playing');
      return;
    }
    if (!selectedCategory) {
      setPhase('categories');
      return;
    }
    if (duel) {
      void startDuelRound(selectedCategory.id);
      return;
    }
    setQuestions(prepareQuestions(selectedCategory.id, roundSize));
    setPhase('playing');
  }, [isDailyRound, selectedCategory, roundSize, duel, startDuelRound]);

  const handleChooseCategory = useCallback(() => {
    tapLight();
    setPhase('categories');
    setSelectedCategory(null);
    setIsDailyRound(false);
  }, []);

  const confirmQuit = useCallback(() => {
    // Mid-round progress is unrecoverable — never discard it on one tap.
    Alert.alert(
      t('Quitter la partie ?', 'Kite pati a ?'),
      t('La progression de cette manche sera perdue.', 'Pwogrè manch sa a ap pèdi.'),
      [
        { text: t('Continuer', 'Kontinye jwe'), style: 'cancel' },
        {
          text: t('Quitter', 'Kite'),
          style: 'destructive',
          onPress: () => {
            if (isDailyRound || selectedCategory?.id === 'mixed') exitToHub();
            else setPhase('categories');
          },
        },
      ],
    );
  }, [isDailyRound, selectedCategory, exitToHub]); // eslint-disable-line react-hooks/exhaustive-deps

  const playTitle = selectedCategory
    ? (isDailyRound ? t('Défi du jour', 'Defi jodi a') : `Trivia / ${isCreole ? (selectedCategory.nameHt ?? selectedCategory.name) : selectedCategory.name}`)
    : 'Trivia';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      {phase === 'hub' && (
        <>
          <JeuxHub
            onSelectGame={(id) => { setSelectedGame(id); setPhase('arcade'); }}
            onStartTrivia={startTrivia}
            onStartDaily={startDaily}
            onRematch={handleSelectCategory}
            onStartTheme={startTheme}
            request={hubRequest}
          />
          {/* Transient ack for the home deep-link when the daily is done. */}
          {dailyDoneNote && (
            <View pointerEvents="none" style={{ position: 'absolute', top: 10, left: 20, right: 20, zIndex: 10, alignItems: 'center' }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: C.surfaceRaised, borderRadius: CORNER, paddingHorizontal: 16, paddingVertical: 10 }}>
                <Icon as={Check} color={C.success} size="sm" />
                <Text style={[arenaType.status, { color: C.ink }]} numberOfLines={1}>
                  {t(
                    `Défi du jour déjà terminé : ${daily?.score ?? ''}/${daily?.total ?? ''}. Reviens demain.`,
                    `Defi jodi a fini deja : ${daily?.score ?? ''}/${daily?.total ?? ''}. Tounen demen.`,
                  )}
                </Text>
              </View>
            </View>
          )}
        </>
      )}

      {phase === 'arcade' && selectedGame && (
        <View style={{ flex: 1, backgroundColor: C.bg }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: SIDE, paddingTop: 8, paddingBottom: 4 }}>
            <NightIconButton onPress={exitToHub} label={t('Fermer', 'Fèmen')} />
            <Text style={[arenaType.name, { fontSize: 17, color: C.ink }]}>{t('Les jeux', 'Jwèt yo')}</Text>
          </View>
          {selectedGame === 'vrai-faux' && (
            <VraiFauxGame questionsMap={TRIVIA_QUESTIONS as any} highScore={highScores['vrai-faux'] ?? null} {...arcadeProps} />
          )}
          {selectedGame === 'memoire' && <MemoireGame highScore={highScores['memoire'] ?? null} {...arcadeProps} />}
          {selectedGame === 'mo-kache' && <MoKacheGame highScore={highScores['mo-kache'] ?? null} {...arcadeProps} />}
          {selectedGame === 'calcul' && <CalculGame highScore={highScores['calcul'] ?? null} {...arcadeProps} />}
          {selectedGame === 'suites' && <SuitesGame highScore={highScores['suites'] ?? null} {...arcadeProps} />}
        </View>
      )}

      {phase === 'categories' && (
        <CategoryPicker
          onSelect={handleSelectCategory}
          onMixed={startMixed}
          onBack={exitToHub}
          header={<DailyChallengeBanner daily={daily} isCreole={isCreole} onStart={startDaily} compact />}
          isCreole={isCreole}
          intent={intent}
          isAuthed={isAuthed}
          onSignIn={toggleAuthModal}
          duelFriend={intent === 'challenge' ? duelFriend : null}
        />
      )}

      {phase === 'roundPicker' && selectedCategory && (
        <RoundPicker
          category={selectedCategory}
          onPick={handlePickRound}
          onBack={() => { if (themeFromHub) { setThemeFromHub(false); exitToHub(); } else setPhase('categories'); }}
          isCreole={isCreole}
        />
      )}

      {phase === 'playing' && selectedCategory && (duel || questions.length > 0) && (
        <QuizPlayer
          questions={questions}
          duel={duel}
          timerPolicy={duel ? 'run' : undefined}
          category={selectedCategory}
          isCreole={isCreole}
          onFinish={handleGameFinish}
          onQuit={confirmQuit}
          title={playTitle}
        />
      )}

      {phase === 'results' && selectedCategory && (
        <TriviaResults
          score={finalScore.score}
          total={finalScore.total}
          category={selectedCategory}
          reward={lastReward}
          dailyReplay={wasDailyReplay}
          mistakes={roundMistakes}
          freezeEarned={freezeEarned}
          onRetry={handleRetry}
          onChooseCategory={handleChooseCategory}
          onChallenge={challengeable && !sentDuel ? () => startDuelRound(selectedCategory.id) : null}
          sentDuel={sentDuel}
          isCreole={isCreole}
          intent={intent}
          duelFriend={intent === 'challenge' ? duelFriend : null}
        />
      )}
    </SafeAreaView>
  );
}
