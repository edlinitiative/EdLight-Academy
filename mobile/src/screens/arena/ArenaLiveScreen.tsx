import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Text, TouchableOpacity, View } from 'react-native';
import { useFocusEffect, useNavigation, useRoute } from '@react-navigation/native';
import Svg, { Circle, Line } from 'react-native-svg';
import Animated, {
  useSharedValue, useAnimatedStyle, withTiming, withSequence, withSpring, withRepeat, Easing,
} from 'react-native-reanimated';
import { Check, X, Zap } from 'lucide-react-native';
import useStore from '../../contexts/store';
import MathText, { HAS_MATH } from '../../components/MathText';
import StageEnter from '../../components/trivia/StageEnter';
import PlayLayout from '../../components/games/PlayLayout';
import ScoreCounter from '../../components/trivia/ScoreCounter';
import CorrectFlash from '../../components/trivia/CorrectFlash';
import { useArenaLive, useArenaAnswer } from '../../hooks/useArena';
import { tierRing } from '../../services/arenaService';
import { useFocusLossCounter, useBlockScreenCapture, useScreenshotNotice } from '../../utils/integrity';
import { classifyAnswerResult, type AnswerReceiptStatus } from '../../utils/arenaAnswerReceipt';
import { useColors, typeScale, fonts } from '../../theme/theme';
import { useArenaColors, arenaType, arenaBoard as C } from '../../theme/arenaTheme';
import { warn } from '../../utils/haptics';
import arenaHaptics from '../../components/arena/arenaHaptics';
import { ArenaScreen, ArenaStateView, ArenaPanel, StaleBanner, ARENA_GUTTER } from '../../components/arena/ArenaKit';
import { phaseLine } from '../../components/arena/arenaPhaseCopy';
import { useReduceMotion } from '../../utils/motion';
import { spring, duration, easing } from '../../theme/motion';
import Icon from '../../components/ui/Icon';
import { CORNER } from '../../theme/theme';
import { lockAssessment, unlockAssessment } from '../../services/assessmentLock';

const LETTER_LABELS = ['A', 'B', 'C', 'D'];
const RING_CIRC = 2 * Math.PI * 52;

/**
 * Live — the existing trivia frame, stripped and tightened.
 *
 * Three departures from the practice quiz, each of which is the tournament
 * rather than a preference:
 *
 *  1. ONE TAP LOCKS. There is no Confirmer step and no changing your mind: the
 *     submission IS the commitment, and a two-step flow at 20 seconds a
 *     question just taxes slow readers twice.
 *  2. THE CLOCK IS A TIER, NOT A COUNTDOWN. The ring carries the full/half
 *     boundary as a visible mark and changes colour crossing it, because the
 *     tier has to be legible WHILE answering — explaining afterwards that the
 *     answer scored 500 instead of 1000 teaches nothing anybody can use.
 *  3. NO GLOBAL LEADERBOARD. Between questions the only thing on screen is the
 *     student's school position and whether they are in its five. Watching
 *     yourself drop mid-round is demoralising and it invites tab-switching —
 *     and your school's five is the tension that makes the next question
 *     matter.
 */
export default function ArenaLiveScreen() {
  const route = useRoute<any>();
  const tid: string | null = route?.params?.tournamentId ?? null;

  const colors = useArenaColors();
  // The question itself sits on the calm reading surface, like a lesson.
  const calm = useColors();
  const language = useStore((s) => s.language);
  const setFocusMode = useStore((s) => s.setFocusMode);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const reduceMotion = useReduceMotion();

  // The presence heartbeat runs inside useArenaLive: a student watching the
  // round IS in the room, and qualification is decided on who is.
  const live = useArenaLive(tid);
  const { tournament, question, mySchool, me, inFive, answerable, inPause, phase, stale, accessDenied, now } = live;
  const navigation = useNavigation<any>();

  /*
   * The last question has closed. Hand over to the result screen with `replace`
   * rather than `navigate`: there is nothing to go back to, and leaving the
   * live screen on the stack lets a student swipe back into a tournament that
   * has ended and sit on a dead question.
   */
  const over = !!tournament && tournament.state !== 'live' && tournament.state !== 'doors';
  useEffect(() => {
    if (over && tid) navigation.replace('ArenaResult', { tournamentId: tid });
  }, [over, tid, navigation]);
  const answer = useArenaAnswer(tid);

  // Sandra stays away until the championship is over, wherever the student goes.
  useEffect(() => {
    if (over) unlockAssessment(`arena:${tid}`);
    else if (tournament) lockAssessment(`arena:${tid}`, 'competition', Date.now() + 60 * 60 * 1000);
  }, [over, tid, !!tournament]); // eslint-disable-line react-hooks/exhaustive-deps

  // The Arena takes over the screen on tournament night: anything that lets a
  // student wander into Cours mid-round and lose their place is a defect.
  useFocusEffect(useCallback(() => {
    setFocusMode(true);
    return () => setFocusMode(false);
  }, [setFocusMode]));

  // ── One question's local state ─────────────────────────────────────────
  const index = question?.index ?? null;
  const [choice, setChoice] = useState<number | null>(null);
  const [locked, setLocked] = useState(false);
  // When THIS device painted the question. The clock starts here, not when the
  // server opened it — otherwise a slow connection is taxed for the network.
  const shownAt = useRef<number>(Date.now());
  const takeFocusReading = useFocusLossCounter(answerable);

  /*
   * CORRECTION, from an external audit (E7): `useBlockScreenCapture` and
   * `useScreenshotNotice` were written for this screen, documented as "scoped
   * to the live screen ONLY, and that scope is the point", and then never
   * called from anywhere. The dependency was declared and installed; only the
   * call site was missing, so the deterrent the design describes did not exist.
   *
   * Gated on `answerable` rather than on the screen, which is a deliberate
   * narrowing of even that scope. The window worth blocking is the one where a
   * capture could still buy something — photograph the question, ask an AI,
   * type the answer back. Once the key is revealed there is nothing left to
   * protect, and the reveal is precisely the moment a student wants to screenshot
   * their streak and send it to four friends. That referral loop is the growth
   * mechanic this product runs on, and the hook's own comment warns against
   * trading it away.
   */
  useBlockScreenCapture(answerable);

  const [captureBlocked, setCaptureBlocked] = useState(false);
  useScreenshotNotice(answerable, useCallback(() => {
    // On iOS the file is already blank by the time this fires. Saying so is
    // the whole point — a student who thinks the app is broken is worse off
    // than one who knows the rule.
    warn();
    setCaptureBlocked(true);
  }, []));

  // The mutation's own resolved value, not just "did the promise settle" —
  // submitAnswer() never throws, so a dropped connection or a window that
  // had already closed comes back as an ordinary `{ok:false}` result. See
  // utils/arenaAnswerReceipt.ts for why that distinction matters here.
  const [receipt, setReceipt] = useState<AnswerReceiptStatus | null>(null);
  // Captured once per commit, not re-read on retry: useFocusLossCounter's
  // takeReading() resets its counters when called, so calling it a second
  // time for a retry would silently zero out the first attempt's reading.
  const focusReadingRef = useRef<{ focusLosses: number; awayMs: number } | null>(null);

  useEffect(() => {
    if (index == null) return;
    setChoice(null);
    setLocked(false);
    setReceipt(null);
    // The capture notice belongs to the question it fired on, and must never
    // outlive it onto the next one.
    setCaptureBlocked(false);
    focusReadingRef.current = null;
    shownAt.current = Date.now();
  }, [index]);

  const elapsed = Math.max(0, now - shownAt.current);
  const ring = tierRing(elapsed);

  const options = isCreole && question?.optionsHt?.length ? question.optionsHt : question?.options ?? [];
  const prompt = isCreole && question?.promptHt ? question.promptHt : question?.prompt ?? '';
  const revealed = question?.state === 'closed' ? question.answerIndex : null;
  const wasCorrect = revealed != null && choice != null && choice === revealed;

  useEffect(() => {
    if (revealed == null || choice == null) return;
    if (choice === revealed) arenaHaptics.correct(); else arenaHaptics.wrong();
  }, [revealed, choice]);

  /**
   * The tap that commits.
   *
   * Local state locks BEFORE the request is in flight — the student is
   * committed the instant they touch the option, and a spinner between the tap
   * and the lock is where double-answers come from. The composite answer ID
   * makes a duplicate a no-op server-side, so the optimism is safe.
   */
  const pick = (i: number) => {
    if (locked || !answerable || index == null) return;
    arenaHaptics.commit();
    setChoice(i);
    setLocked(true);
    setReceipt('sending');
    focusReadingRef.current = takeFocusReading();
    answer.mutate(
      {
        questionIndex: index,
        choice: i,
        clientShownAt: shownAt.current,
        focusLosses: focusReadingRef.current.focusLosses,
      },
      { onSuccess: (result) => setReceipt(classifyAnswerResult(result)) },
    );
  };

  /**
   * The tap never reached the server, or the server couldn't tell why it
   * failed — offline, a timeout, a 5xx. Retrying is safe: the composite
   * answer id makes a second attempt a no-op if the first one actually
   * landed (see submitAnswer's own doc comment).
   */
  const retry = () => {
    if (receipt !== 'retryable' || choice == null || index == null) return;
    setReceipt('sending');
    answer.mutate(
      {
        questionIndex: index,
        choice,
        clientShownAt: shownAt.current,
        focusLosses: focusReadingRef.current?.focusLosses ?? 0,
      },
      { onSuccess: (result) => setReceipt(classifyAnswerResult(result)) },
    );
  };

  const schoolLine = useMemo(() => {
    if (!mySchool) return null;
    return {
      rank: mySchool.rank,
      short: mySchool.shortName || mySchool.label,
      teamAvg: mySchool.teamAvg,
      inFive,
      teamSize: tournament?.teamSize ?? 5,
      qualified: mySchool.qualified,
    };
  }, [mySchool, inFive, tournament?.teamSize]);

  // Faults with nothing to show get their own screen; a fault with a
  // tournament on screen keeps the round visible under a reconnecting label.
  if (phase === 'loading' || phase === 'unavailable' || phase === 'denied' || (phase === 'reconnecting' && !tournament)) {
    return (
      <ArenaScreen edges={['top', 'bottom']}>
        <ArenaStateView
          status={phase}
          t={t}
          onRetry={live.retry}
          onReturn={() => navigation.navigate('ArenaHub')}
        />
      </ArenaScreen>
    );
  }

  const qNumber = tournament?.currentQuestion ? tournament.currentQuestion.index + 1 : null;

  const asked = !!question && (answerable || locked || question.state === 'closed');

  return (
    <ArenaScreen world={false} edges={['top', 'bottom']}>
      <PlayLayout
        gutter={ARENA_GUTTER}
        safeBottom={false}
        header={(
          <>
      {/* ── Head: where we are, and what this answer is worth ───────────── */}
      <View style={{ paddingHorizontal: ARENA_GUTTER, paddingTop: 10, paddingBottom: 12 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ flex: 1, gap: 4 }}>
            <Text style={[arenaType.name, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>
              {t('Question', 'Kesyon')} {(index ?? 0) + 1} / {tournament?.questionCount ?? '—'}
            </Text>
            {question?.category ? (
              <Text numberOfLines={1} style={[arenaType.label, { color: colors.muted }]}>
                {question.category}
              </Text>
            ) : null}
          </View>

          {/* The score moves only when a question CLOSES, because it comes off
              the standings document and not off a player row. That is the
              integrity rule showing through the UI: a score that ticked the
              instant an answer landed would tell five friends which option was
              right while the question was still open for everyone else. */}
          {me ? (
            <View style={{
              flexDirection: 'row', alignItems: 'center', gap: 6, height: 40,
              backgroundColor: C.surface, borderRadius: CORNER, paddingHorizontal: 14,
            }}>
              <Icon as={Zap} color={C.ink} size="sm" />
              <ScoreCounter value={me.score} style={{ ...arenaType.num, color: C.ink }} />
            </View>
          ) : null}

          <TierRing ring={ring} active={answerable && !locked} isCreole={isCreole} />
        </View>
        {/* Progress through the round: a thin calm track, like the lesson quiz. */}
        {tournament?.questionCount ? (
          <View
            accessible={false}
            importantForAccessibility="no-hide-descendants"
            style={{ height: 4, borderRadius: 2, marginTop: 22, backgroundColor: C.surfaceRaised, overflow: 'hidden' }}
          >
            <View style={{ height: 4, borderRadius: 2, backgroundColor: C.signal, width: `${Math.min(100, Math.round((((index ?? 0) + 1) / tournament.questionCount) * 100))}%` }} />
          </View>
        ) : null}
      </View>
          </>
        )}
        question={(
          <>
            {stale || phase === 'reconnecting' ? <StaleBanner t={t} onRetry={live.retry} /> : null}

            {accessDenied ? (
              <ArenaPanel tone="warn">
                <Text style={[arenaType.status, { color: colors.ink }]}>
                  {t(
                    'Après vérification, ton compte ne peut pas marquer de points dans ce championnat. Tu peux suivre la partie.',
                    'Apre verifikasyon, kont ou pa ka make pwen nan chanpyona sa a. Ou ka swiv pati a.',
                  )}
                </Text>
              </ArenaPanel>
            ) : null}

            {/* Not an interval: the question exists on the server and is on its
                way, or the room has not started. Said as such. */}
            {phase === 'questionLoading' || phase === 'waitingStart' ? (
              <View style={{ alignItems: 'center', paddingVertical: 28, gap: 12 }} accessibilityLiveRegion="polite">
                <ActivityIndicator color={colors.coral} />
                <Text style={[arenaType.status, { color: colors.muted, textAlign: 'center' }]}>
                  {phaseLine({
                    phase, state: tournament?.state ?? null, questionNumber: qNumber,
                    questionCount: tournament?.questionCount ?? 0, secondsLeft: null, revealed: false, t,
                  })}
                </Text>
              </View>
            ) : null}

            {asked ? (
              <StageEnter playKey={index ?? 0} index={0} springy>
                {HAS_MATH.test(prompt) ? (
                  // KaTeX stays on the calm reading surface (legible math).
                  <View style={{ borderRadius: CORNER, padding: 16, backgroundColor: calm.surface }}>
                    <MathText text={prompt} />
                  </View>
                ) : (
                  <View style={{ paddingVertical: 4 }}>
                    {/* The category already sits under "Question n / N" in the
                        head; the question reads as plain text, no box (sweep). */}
                    <Text accessibilityRole="header" style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 24, letterSpacing: -0.2, color: C.ink }}>{prompt}</Text>
                  </View>
                )}
              </StageEnter>
            ) : null}
          </>
        )}
        feedback={(
          <>
            {asked && locked && revealed == null ? (
              <AnswerReceiptLine receipt={receipt} onRetry={retry} t={t} />
            ) : null}

            {/* Only after they actually try. Announcing the rule up front
                would read as an accusation to the overwhelming majority who
                were never going to screenshot anything. */}
            {asked && captureBlocked ? (
              <Text style={[arenaType.status, { color: colors.muted, textAlign: 'center' }]}>
                {t(
                  'Les captures d’écran sont désactivées pendant une question. Tu pourras partager ton score à la fin.',
                  'Kaptí ekran dezaktive pandan yon kesyon. W ap ka pataje nòt ou nan fen an.',
                )}
              </Text>
            ) : null}

            {/* ── Between questions: your school, and your five. Nothing else. ── */}
            {inPause ? (
              <StageEnter playKey={`pause-${index ?? 0}`} index={0}>
                <SchoolPosition line={schoolLine} isCreole={isCreole} />
              </StageEnter>
            ) : null}
          </>
        )}
        answers={asked ? (
          <View style={{ gap: 10 }}>
            {wasCorrect ? <CorrectFlash playKey={index ?? 0} streak={me?.streak ?? 0} /> : null}
            {options.map((opt, i) => (
              <StageEnter key={i} playKey={index ?? 0} index={i + 1}>
                <AnswerOption
                  opt={opt}
                  label={LETTER_LABELS[i] ?? String(i + 1)}
                  isSelected={choice === i}
                  isCorrectOpt={revealed === i}
                  revealed={revealed != null}
                  locked={locked || !answerable}
                  onPress={() => pick(i)}
                  reduceMotion={reduceMotion}
                />
              </StageEnter>
            ))}
          </View>
        ) : null}
      />
    </ArenaScreen>
  );
}

// ── The tier clock ──────────────────────────────────────────────────────────

/**
 * A ring that shows the BOUNDARY, not just the time.
 *
 * The arc burns down over the 20s in which an answer can still score anything.
 * The hairline across it sits at 12s — the full/half edge — and the arc changes
 * colour the moment it passes, so a student watching the ring knows, without
 * being told, that the answer they are about to give is now worth half. The
 * number in the middle counts down to the NEXT tier rather than to zero, which
 * is the only version of that number anyone can act on.
 */
function TierRing({ ring, active, isCreole }: {
  ring: ReturnType<typeof tierRing>;
  active: boolean;
  isCreole: boolean;
}) {
  const colors = useArenaColors();
  const reduceMotion = useReduceMotion();
  const tone = ring.tier === 'full' ? colors.success : ring.tier === 'half' ? colors.warn : colors.danger;

  const beat = useSharedValue(1);
  useEffect(() => {
    if (reduceMotion || !active || ring.tier !== 'half') {
      beat.value = withTiming(1, { duration: duration.instant });
      return;
    }
    // A soft pulse only in the half band — the seconds that are still worth
    // something but are visibly worth less.
    beat.value = withRepeat(
      withSequence(
        withTiming(1.08, { duration: 420, easing: easing.standard }),
        withTiming(1, { duration: 420, easing: easing.standard }),
      ),
      -1,
      false,
    );
  }, [ring.tier, active, reduceMotion, beat]);

  const pulse = useAnimatedStyle(() => ({ transform: [{ scale: beat.value }] }));

  // The boundary mark, in ring coordinates: the arc starts at the top and runs
  // clockwise, so the full/half edge sits `1 - boundary` of the way round.
  const boundaryAngle = (1 - ring.boundary) * 360 - 90;
  const rad = (boundaryAngle * Math.PI) / 180;

  return (
    <Animated.View style={[{ width: 46, height: 46, alignItems: 'center', justifyContent: 'center' }, pulse]}>
      <Svg width={46} height={46} viewBox="0 0 120 120">
        <Circle cx={60} cy={60} r={52} fill="none" stroke={C.surfaceRaised} strokeWidth={10} />
        <Circle
          cx={60} cy={60} r={52} fill="none"
          stroke={tone} strokeWidth={10}
          strokeDasharray={`${ring.remaining * RING_CIRC} ${RING_CIRC}`}
          strokeLinecap="round"
          rotation="-90"
          origin="60, 60"
        />
        {/* The full/half edge, drawn ON the track so it is legible before it
            is reached — a boundary you only see once you cross it is a report,
            not a warning. */}
        <Line
          x1={60 + 45 * Math.cos(rad)} y1={60 + 45 * Math.sin(rad)}
          x2={60 + 59 * Math.cos(rad)} y2={60 + 59 * Math.sin(rad)}
          stroke={colors.ink} strokeWidth={4} strokeLinecap="round" opacity={0.55}
        />
      </Svg>
      <View style={{ position: 'absolute', alignItems: 'center' }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: tone, fontVariant: ['tabular-nums'] }}>
          {ring.secondsInTier}
        </Text>
      </View>
      <Text
        style={{ position: 'absolute', bottom: -18, fontFamily: fonts.bold, fontSize: 13, color: tone }}
        accessibilityLabel={isCreole ? 'Nivo pwen an' : 'Palier de points'}
      >
        {ring.tier === 'full' ? '1000' : ring.tier === 'half' ? '500' : '0'}
      </Text>
    </Animated.View>
  );
}

// ── The answer receipt ──────────────────────────────────────────────────────

/**
 * The one line that used to always say "Réponse envoyée" no matter what
 * actually happened to the tap. Four honest states instead of one reassuring
 * one — see utils/arenaAnswerReceipt.ts for what decides between them.
 */
function AnswerReceiptLine({ receipt, onRetry, t }: {
  receipt: AnswerReceiptStatus | null;
  onRetry: () => void;
  t: (fr: string, ht: string) => string;
}) {
  const colors = useArenaColors();

  if (receipt === 'accepted' || receipt === null) {
    return (
      <Text style={[arenaType.status, { color: colors.muted, textAlign: 'center' }]}>
        {t('Réponse envoyée. Pas de retour en arrière.', 'Repons ou ale. Pa gen retounen.')}
      </Text>
    );
  }

  if (receipt === 'sending') {
    return (
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, marginTop: 14 }}>
        <ActivityIndicator size="small" color={colors.muted} />
        <Text style={[arenaType.status, { color: colors.muted }]}>
          {t('Envoi en cours…', 'N ap voye li…')}
        </Text>
      </View>
    );
  }

  if (receipt === 'rejected') {
    return (
      <Text style={[arenaType.status, { color: colors.danger, marginTop: 14, textAlign: 'center' }]}>
        {t(
          'Cette question est fermée — ta réponse n’a pas été comptée.',
          'Kesyon sa a fèmen — repons ou pa konte.',
        )}
      </Text>
    );
  }

  // 'retryable' — a dropped connection or an unrecognised error. The tap may
  // not have reached the server at all, so the honest move is to say so and
  // let the student send it again rather than leave them trusting a receipt
  // that never arrived.
  return (
    <View style={{ alignItems: 'center', marginTop: 14, gap: 8 }}>
      <Text style={[arenaType.status, { color: colors.danger, textAlign: 'center' }]}>
        {t('Ta réponse n’est pas passée. Vérifie ta connexion.', 'Repons ou pa pase. Tcheke koneksyon ou.')}
      </Text>
      <TouchableOpacity
        onPress={onRetry}
        accessibilityRole="button"
        style={{
          paddingHorizontal: 16, paddingVertical: 8, borderRadius: CORNER,
          backgroundColor: colors.dangerSoft,
        }}
      >
        <Text style={[typeScale.label, { color: colors.danger }]}>
          {t('Réessayer', 'Eseye ankò')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

// ── One option ──────────────────────────────────────────────────────────────

/**
 * Same tonal language as the practice quiz, minus the amber "selected but not
 * confirmed" state — there is no such state here, because a tap is the answer.
 */
function AnswerOption({
  opt, label, isSelected, isCorrectOpt, revealed, locked, onPress, reduceMotion,
}: {
  opt: string;
  label: string;
  isSelected: boolean;
  isCorrectOpt: boolean;
  revealed: boolean;
  locked: boolean;
  onPress: () => void;
  reduceMotion: boolean;
}) {
  const scale = useSharedValue(1);
  const shake = useSharedValue(0);

  useEffect(() => {
    if (!revealed || reduceMotion) return;
    if (isCorrectOpt) {
      scale.value = withSequence(
        withTiming(1.03, { duration: 150, easing: Easing.out(Easing.quad) }),
        withSpring(1, spring.select),
      );
    } else if (isSelected) {
      shake.value = withSequence(
        withTiming(-3, { duration: 60, easing: Easing.linear }),
        withRepeat(withTiming(3, { duration: 80, easing: Easing.linear }), 2, true),
        withTiming(0, { duration: 50, easing: Easing.linear }),
      );
    }
  }, [revealed, isCorrectOpt, isSelected, reduceMotion, scale, shake]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: shake.value }],
  }));

  // State is a tonal wash, never an edge. Your locked pick is the coral row
  // (marine text) until the reveal; then the truth takes over.
  let bgColor: string = C.surface;
  let labelBg: string = C.surfaceRaised;
  let labelText: string = C.ink;
  let textColor: string = C.ink;

  if (revealed) {
    if (isCorrectOpt) {
      bgColor = C.successSoft; labelBg = C.success; labelText = C.marine;
    } else if (isSelected) {
      bgColor = C.dangerSoft; labelBg = C.danger; labelText = C.marine;
    }
  } else if (isSelected) {
    bgColor = C.coral; labelBg = 'rgba(255,255,255,0.22)'; labelText = C.onCoral; textColor = C.onCoral;
  }

  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity
        onPress={onPress}
        disabled={locked}
        activeOpacity={0.8}
        accessibilityRole="button"
        accessibilityState={{ disabled: locked, selected: isSelected }}
        style={{
          flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 56,
          paddingHorizontal: 14, paddingVertical: 12, backgroundColor: bgColor, borderRadius: CORNER,
          opacity: locked && !isSelected && !revealed ? 0.6 : 1,
        }}
      >
        <View style={{
          width: 32, height: 32, borderRadius: CORNER,
          alignItems: 'center', justifyContent: 'center', backgroundColor: labelBg,
        }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: labelText }}>{label}</Text>
        </View>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: textColor, flex: 1 }}>
          {opt}
        </Text>
        {revealed && isCorrectOpt ? <Icon as={Check} color={C.success} size="md" /> : null}
        {revealed && isSelected && !isCorrectOpt ? <Icon as={X} color={C.danger} size="md" /> : null}
        {!revealed && isSelected ? (
          <Icon as={Check} color={C.onCoral} size="md" />
        ) : null}
      </TouchableOpacity>
    </Animated.View>
  );
}

// ── Between questions ───────────────────────────────────────────────────────

/**
 * Your school, and whether you are in its five. That is the whole interstitial.
 *
 * A global board here would answer "am I winning", which nobody mid-round can
 * do anything about. This answers "is my school winning, and am I one of the
 * five carrying it" — which is a question the next twenty seconds can change.
 */
function SchoolPosition({ line, isCreole }: {
  line: { rank: number; short: string; teamAvg: number; inFive: boolean; teamSize: number; qualified: boolean } | null;
  isCreole: boolean;
}) {
  const colors = useArenaColors();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  if (!line) {
    return (
      <View style={{ alignItems: 'center', paddingVertical: 20, gap: 6 }}>
        <Text style={[typeScale.label, { color: colors.muted }]}>
          {t('Question suivante…', 'Pwochen kesyon an…')}
        </Text>
      </View>
    );
  }

  return (
    <View style={{
      gap: 8, padding: 16, borderRadius: CORNER,
      backgroundColor: colors.surface, alignItems: 'center',
    }}>
      <Text style={[arenaType.label, { color: colors.muted }]}>
        {t('Ton école', 'Lekòl ou')}
      </Text>
      <Text numberOfLines={1} style={[arenaType.title, { color: colors.ink }]}>{line.short}</Text>
      {/* `rank` is 0 for a school that cannot compete — "0e" is a number we
          would be inventing, so it is simply not shown. */}
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 6 }}>
        {line.rank > 0 ? (
          <Text style={[typeScale.display, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>
            {line.rank}
            <Text style={[typeScale.label, { color: colors.muted }]}>
              {line.rank === 1 ? t('er', 'yèm') : t('e', 'yèm')}
            </Text>
          </Text>
        ) : null}
        <Text style={[typeScale.label, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>
          {t('moyenne', 'mwayèn')} {Math.round(line.teamAvg)}
        </Text>
      </View>

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: line.inFive ? colors.success : colors.warn }} />
        <Text style={[arenaType.status, { color: colors.ink }]}>
          {line.inFive
            ? t(`Tu es dans les ${line.teamSize}`, `Ou nan ${line.teamSize} yo`)
            : t(`Pas encore dans les ${line.teamSize}`, `Ou poko nan ${line.teamSize} yo`)}
        </Text>
      </View>

      {/* A school that failed to qualify still plays — its students compete
          individually and nobody is turned away. Saying so here is the
          difference between "we are out" and "we are still in this". */}
      {!line.qualified ? (
        <Text style={[arenaType.status, { color: colors.muted, textAlign: 'center' }]}>
          {t(
            'Ton école n\u2019est pas qualifiée ce soir — tu continues en individuel.',
            'Lekòl ou pa kalifye aswè a — ou kontinye pou kont ou.',
          )}
        </Text>
      ) : null}
    </View>
  );
}
