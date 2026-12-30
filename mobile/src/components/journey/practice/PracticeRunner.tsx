/**
 * PracticeRunner — one question at a time, for every practice surface (LJ-07).
 *
 *   quiz      fixed deck, "1/N" in the header over a 2pt progress line, one try, correction after each
 *   practice  open: draws until the pool is exhausted or the student taps
 *             « Terminer »; no score
 *
 * Leaving after at least one checked answer asks first, and offers the
 * summary instead of throwing the work away. Android back is the same exit.
 * Motion: none beyond the option fill change and a progress bar that snaps
 * under reduced motion.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { View, Text, ScrollView, Alert, BackHandler, Pressable } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import { X, Check, ArrowRight, Flag, BarChart3 } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import SessionFooter from '../../question/SessionFooter';
import { useReduceMotion } from '../../../utils/motion';
import { select, tapMedium, success, warn } from '../../../utils/haptics';
import { AnswerOption, Correction, Rich } from './Answer';
import type { Tx } from './copy';
import { reviewOutcomeOf, statusOf, type LogEntry, type SessionItem, type SessionMode } from './session';
import type { ExplainSurface } from '../../../../../shared/explainContext';
import Icon from '../../ui/Icon';

export type FinishReason = 'done' | 'stopped';

export default function PracticeRunner({
  items,
  mode,
  t,
  title,
  onAnswer,
  onFinish,
  onExit,
  chrome = 'full',
  explainSurface,
  liveExplain = false,
  afterCorrection,
  compact = false,
}: {
  /**
   * P4-R5 (a lesson's practice sheet, handoff 03-quiz / 04-feedback): the
   * question 17 semibold, options 15 in 52pt rows with the kit's 10pt corner,
   * the verdict « Bonne réponse ! », and a 200ms fade between questions
   * (none under Reduce Motion). Off = the original sizes for other hosts.
   */
  compact?: boolean;
  items: SessionItem[];
  mode: SessionMode;
  t: Tx;
  title: string;
  /** "Chimie NS1 · Chapitre 2". No longer drawn: the header title and the
   *  1/N counter carry the place. Kept so hosts need not change. */
  context?: string;
  /** Each checked answer, with the Révision outcome (null = do not record). */
  onAnswer?: (item: SessionItem, entry: LogEntry, reviewOutcome: boolean | null) => void;
  onFinish: (log: Array<LogEntry | null>, reason: FinishReason) => void;
  /** Leave without a summary. */
  onExit: () => void;
  /**
   * 'minimal' when a host (a lesson's practice sheet) already draws the
   * title and close button: only the position line and progress remain, and
   * the host's own close handles Android back.
   */
  chrome?: 'full' | 'minimal';
  /** Where "Explique-moi" is reported from (needs an ExplainProvider above). */
  explainSurface?: ExplainSurface;
  /**
   * Offer it on the live correction too. Practice always does; a quiz only
   * when it is not scored for mastery (Révision), otherwise it waits for the
   * result list.
   */
  liveExplain?: boolean;
  /** A quiet extra under the live correction (e.g. "3 de plus comme celle-ci"). */
  afterCorrection?: (item: SessionItem, entry: LogEntry) => React.ReactNode;
}) {
  const { colors } = useTheme();
  const [idx, setIdx] = useState(0);
  const [log, setLog] = useState<Array<LogEntry | null>>(() => items.map(() => null));
  const [pending, setPending] = useState<number | null>(null);
  const scrollRef = useRef<ScrollView>(null);
  const reduceMotion = useReduceMotion();
  /** The question whose correction was already scrolled to (once each). */
  const scrolledFor = useRef<number | null>(null);

  const item = items[idx];
  const entry = log[idx];
  const checked = entry?.selected != null;
  const isLast = idx >= items.length - 1;
  const answeredAny = useMemo(() => log.some((e) => e?.selected != null), [log]);

  // The deck is frozen by the parent; a new deck restarts the session.
  useEffect(() => { setIdx(0); setPending(null); setLog(items.map(() => null)); }, [items]);
  useEffect(() => { setPending(null); scrollRef.current?.scrollTo({ y: 0, animated: false }); }, [idx]);

  const finish = useCallback((reason: FinishReason) => onFinish(log, reason), [log, onFinish]);

  const requestExit = useCallback(() => {
    if (!answeredAny) { onExit(); return; }
    if (mode === 'practice') { finish('stopped'); return; }
    Alert.alert(
      t('Quitter le quiz ?', 'Kite kwiz la ?'),
      t('Tes réponses jusqu’ici restent dans ton bilan. Les questions ratées sont déjà dans ta Révision.',
        'Repons ou bay deja yo rete nan rezilta ou. Kesyon ou rate yo deja nan Revizyon ou.'),
      [
        { text: t('Continuer', 'Kontinye'), style: 'cancel' },
        { text: t('Voir mon bilan', 'Wè rezilta m'), onPress: () => finish('stopped') },
        { text: t('Quitter', 'Kite'), style: 'destructive', onPress: onExit },
      ],
    );
  }, [answeredAny, mode, finish, onExit, t]);

  useEffect(() => {
    if (chrome === 'minimal') return undefined;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { requestExit(); return true; });
    return () => sub.remove();
  }, [requestExit, chrome]);

  if (!item) return null;

  const check = () => {
    if (checked || pending == null) return;
    tapMedium();
    const next: LogEntry = { selected: pending };
    const s = statusOf(item, next);
    if (s === 'correct') success(); else if (s === 'incorrect') warn();
    setLog((prev) => { const copy = [...prev]; copy[idx] = next; return copy; });
    onAnswer?.(item, next, reviewOutcomeOf(item, next));
  };

  const advance = () => {
    tapMedium();
    if (isLast) { onFinish(log, 'done'); return; }
    setIdx((i) => i + 1);
  };

  const position = t(`Question ${idx + 1} sur ${items.length}`, `Kesyon ${idx + 1} sou ${items.length}`);
  /** Left and right header slots share one width so the title never moves. */
  const SLOT = 72;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Top: close (X, as in an exam) / title / the "1/10" counter. The place
          is said once (no progress line under it). */}
      {chrome === 'full' ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 6, backgroundColor: colors.bg }}>
          <View style={{ width: SLOT, alignItems: 'flex-start' }}>
            <Pressable
              onPress={requestExit}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel={mode === 'quiz' ? t('Quitter le quiz', 'Kite kwiz la') : t('Quitter', 'Kite')}
              style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon as={X} color={colors.azure} size="lg" />
            </Pressable>
          </View>
          <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, fontFamily: compact ? fonts.medium : fonts.heading, fontSize: compact ? 15 : 17, color: colors.ink, textAlign: 'center' }}>
            {title}
          </Text>
          <View style={{ width: SLOT, alignItems: 'flex-end', paddingRight: 10 }}>
            {/* The counter always stays; « Terminer » lives in the footer. */}
            <Text accessibilityLabel={position} style={{ fontFamily: fonts.medium, fontSize: compact ? 13 : 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {`${idx + 1}/${items.length}`}
            </Text>
          </View>
        </View>
      ) : null}

      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: compact ? 20 : 16, paddingTop: chrome === 'full' ? (compact ? 16 : 24) : 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {/* Without the header (a host draws it), the position sits above the question. */}
        {chrome === 'minimal' ? (
          <Text accessibilityLabel={position} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.faint, marginBottom: 8, fontVariant: ['tabular-nums'] }}>
            {`${idx + 1}/${items.length}`}
          </Text>
        ) : null}
        {/* r8 rhythm: 24pt header → question, 24pt question → options. */}
        <Animated.View key={`q-${idx}`} entering={compact && !reduceMotion ? FadeIn.duration(200) : undefined} exiting={compact && !reduceMotion ? FadeOut.duration(120) : undefined}>
        <View accessibilityRole="header" style={{ marginBottom: compact ? 16 : 24 }}>
          <Rich
            text={item.question}
            style={compact
              ? { fontFamily: fonts.heading, fontSize: 17, lineHeight: 25, letterSpacing: -0.2, color: colors.ink }
              : { fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}
          />
        </View>

        <View accessibilityRole="radiogroup">
          {item.options.map((_, i) => (
            <AnswerOption
              key={`${idx}-${i}`}
              item={item}
              index={i}
              entry={entry}
              selected={pending === i}
              checked={checked}
              onPress={() => { if (!checked) { select(); setPending(i); } }}
              t={t}
              compact={compact}
            />
          ))}
        </View>
        </Animated.View>

        {checked ? (
          <View
            // r10: the verdict sits 16pt under the answers (the last option's
            // 8pt bottom margin + 8).
            style={{ marginTop: 8 }}
            onLayout={(e) => {
              // Bring the correction up once it exists, keeping the options'
              // marks in view above it when they fit.
              if (scrolledFor.current === idx) return;
              scrolledFor.current = idx;
              const y = e.nativeEvent.layout.y;
              scrollRef.current?.scrollTo({ y: Math.max(0, y - 160), animated: !reduceMotion });
            }}
          >
            <Correction
              live
              compact={compact}
              item={item}
              entry={entry}
              t={t}
              explainSurface={explainSurface && (mode === 'practice' || liveExplain) ? explainSurface : undefined}
            />
            {afterCorrection && entry ? afterCorrection(item, entry) : null}
          </View>
        ) : null}
      </ScrollView>

      {/* The r6 session footer: « Terminer » (free practice, once something is
          answered) as ink-blue text on the left margin, the primary on the
          right half — the same width when disabled (nothing chosen yet). */}
      <SessionFooter
        bottomInset={12}
        secondary={chrome === 'full' && mode === 'practice' && answeredAny && !isLast ? {
          icon: Flag,
          label: t('Terminer', 'Fini'),
          accessibilityLabel: t('Terminer et voir mon bilan', 'Fini epi wè rezilta m'),
          onPress: () => finish('stopped'),
        } : null}
        primary={!checked ? {
          icon: Check,
          label: t('Vérifier', 'Verifye'),
          accessibilityLabel: t('Vérifier ma réponse', 'Verifye repons mwen'),
          disabled: pending == null,
          onPress: check,
        } : {
          icon: isLast ? BarChart3 : ArrowRight,
          label: isLast ? t('Voir mon bilan', 'Wè rezilta m') : t('Suivante', 'Pwochen'),
          accessibilityLabel: isLast ? t('Voir mon bilan', 'Wè rezilta m') : t('Question suivante', 'Kesyon swivan'),
          onPress: advance,
        }}
      />
    </View>
  );
}
