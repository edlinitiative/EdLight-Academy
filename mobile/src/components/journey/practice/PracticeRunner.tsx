/**
 * PracticeRunner — one question at a time, for every practice surface (LJ-07).
 *
 *   quiz      fixed deck, "Question X sur N", one try, correction after each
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
import Animated, { useSharedValue, useAnimatedStyle, withTiming, Easing } from 'react-native-reanimated';
import { useTheme, fonts } from '../../../theme/theme';
import { TextLink } from '../../bd';
import { useReduceMotion } from '../../../utils/motion';
import { select, tapMedium, success, warn } from '../../../utils/haptics';
import Button from '../../ui/Button';
import { AnswerOption, Correction, Rich } from './Answer';
import { questionsLabel, type Tx } from './copy';
import { reviewOutcomeOf, statusOf, type LogEntry, type SessionItem, type SessionMode } from './session';
import type { ExplainSurface } from '../../../../../shared/explainContext';

export type FinishReason = 'done' | 'stopped';

function ProgressBar({ pct }: { pct: number }) {
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const w = useSharedValue(pct);
  useEffect(() => {
    w.value = reduce ? pct : withTiming(pct, { duration: 240, easing: Easing.out(Easing.cubic) });
  }, [pct, reduce, w]);
  const style = useAnimatedStyle(() => ({ width: `${w.value}%` }));
  return (
    <View style={{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.border, marginTop: 6 }}>
      <Animated.View style={[style, { height: 4, borderRadius: 2, backgroundColor: colors.azure }]} />
    </View>
  );
}

export default function PracticeRunner({
  items,
  mode,
  t,
  title,
  context,
  onAnswer,
  onFinish,
  onExit,
  chrome = 'full',
  explainSurface,
  liveExplain = false,
}: {
  items: SessionItem[];
  mode: SessionMode;
  t: Tx;
  title: string;
  /** "Chimie NS1 · Chapitre 2" */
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

  const position = mode === 'quiz'
    ? t(`Question ${idx + 1} sur ${items.length}`, `Kesyon ${idx + 1} sou ${items.length}`)
    : t(`Question ${idx + 1} · ${questionsLabel(items.length, t)} dans ce chapitre`, `Kesyon ${idx + 1} · ${items.length} kesyon nan chapit sa a`);
  const pct = Math.round(((idx + (checked ? 1 : 0)) / Math.max(1, items.length)) * 100);
  const headerTitle = title
    ? `${mode === 'quiz' ? t('Quiz', 'Kwiz') : t('Pratique', 'Pratik')} · ${title}`
    : '';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      {/* Top (web bd-practice-run__top): Quitter · where · count, then the bar. */}
      <View style={{ paddingHorizontal: 16, paddingTop: chrome === 'full' ? 6 : 12 }}>
        {chrome === 'full' ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
            <Pressable
              onPress={requestExit}
              hitSlop={10}
              accessibilityRole="button"
              accessibilityLabel={mode === 'quiz' ? t('Quitter le quiz', 'Kite kwiz la') : t('Quitter', 'Kite')}
              style={{ minHeight: 44, justifyContent: 'center' }}
            >
              {({ pressed }) => (
                <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: pressed ? colors.ink : colors.muted }}>{t('Quitter', 'Kite')}</Text>
              )}
            </Pressable>
            <Text numberOfLines={1} accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.medium, fontSize: 13, color: colors.faint, textAlign: 'center' }}>
              {headerTitle}
            </Text>
            {mode === 'practice' ? (
              answeredAny ? (
                <TextLink
                  small
                  label={t('Terminer', 'Fini')}
                  accessibilityLabel={t('Terminer et voir mon bilan', 'Fini epi wè rezilta m')}
                  onPress={() => finish('stopped')}
                />
              ) : <View style={{ width: 60 }} />
            ) : (
              <Text accessibilityLabel={position} style={{ fontFamily: fonts.heading, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] }}>
                {`${idx + 1}`}<Text style={{ color: colors.faint }}>{` / ${items.length}`}</Text>
              </Text>
            )}
          </View>
        ) : (
          <Text accessibilityRole="text" style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, marginBottom: 8 }}>{position}</Text>
        )}
        {mode === 'quiz' ? <ProgressBar pct={pct} /> : <View style={{ height: 1, backgroundColor: colors.border }} />}
      </View>

      <ScrollView ref={scrollRef} contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 20, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        {context || (mode === 'practice' && chrome === 'full') ? (
          <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint, marginBottom: 6 }}>
            {[context, mode === 'practice' && chrome === 'full' ? t(`Question ${idx + 1}`, `Kesyon ${idx + 1}`) : ''].filter(Boolean).join(' · ')}
          </Text>
        ) : null}
        <View accessibilityRole="header" style={{ marginBottom: 20 }}>
          <Rich text={item.question} style={{ fontFamily: fonts.heading, fontSize: 19, lineHeight: 27, letterSpacing: -0.25, color: colors.ink }} />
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
            />
          ))}
        </View>

        {checked ? (
          <View
            style={{ marginTop: 12 }}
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
              item={item}
              entry={entry}
              t={t}
              explainSurface={explainSurface && (mode === 'practice' || liveExplain) ? explainSurface : undefined}
            />
          </View>
        ) : null}
      </ScrollView>

      {/* The one primary, pinned above a hairline. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 12, paddingBottom: 12, backgroundColor: colors.bg, borderTopWidth: 1, borderTopColor: colors.border }}>
        {!checked ? (
          <Button
            label={t('Vérifier', 'Verifye')}
            accessibilityLabel={t('Vérifier ma réponse', 'Verifye repons mwen')}
            onPress={check}
            disabled={pending == null}
            size="lg"
            fullWidth
          />
        ) : (
          <Button
            label={isLast ? t('Voir mon bilan', 'Wè rezilta m') : t('Question suivante', 'Kesyon swivan')}
            onPress={advance}
            size="lg"
            fullWidth
          />
        )}
        {!checked && pending == null ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, textAlign: 'center', marginTop: 8 }}>
            {t('Choisis une réponse, puis vérifie.', 'Chwazi yon repons, epi verifye.')}
          </Text>
        ) : null}
      </View>
    </View>
  );
}
