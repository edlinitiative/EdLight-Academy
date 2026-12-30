/**
 * The one answer anatomy (LJ-08), shared by the quiz bank, a lesson's
 * Exercices and Révision:
 *
 *   result       icon + words (never colour alone, never a capsule)
 *   your answer  what the student chose
 *   expected     the right option, when the question can be graded
 *   explanation  the authored one, or an honest "no explanation" line
 *   next step    the labelled footer button (owned by the runner)
 *
 * Look (premium pass round 4, 2026-12-27): options are flat square filled
 * rows, never outlined. The pending pick takes the ink-blue tint; after « Vérifier »
 * the right option takes a soft green fill and a trailing check, a wrong pick
 * a soft red fill and a cross, and the rest keep their fill with the words
 * at 40 %. The live correction
 * is one neutral fill: the verdict line (the only colour), the explanation;
 * without an explanation, the verdict line alone sits under the options (no fill).
 * The highlighted options already say which answer was right, so it repeats
 * neither answer. Nothing moves: no shake, no flash.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../../theme/theme';
import { MathText } from '../../MathText';
import { needsKatex } from '../../../utils/mathRouting';
import { answerStatusLabel, type Tx } from './copy';
import { isGradable, statusOf, type AnswerStatusKind, type LogEntry, type SessionItem } from './session';
import ExplainButton from '../../sandra/ExplainButton';
import { quantityLabel, splitEnumerations } from '../../../../../shared/question/layout';
import type { ExplainSurface } from '../../../../../shared/explainContext';
import { Status, usePq } from './bdPractice';
import Icon from '../../ui/Icon';

/** Kept for callers that still colour by status: words colour and tint. */
export function useStatusTone(kind: AnswerStatusKind) {
  const { colors } = useTheme();
  const pq = usePq();
  switch (kind) {
    case 'correct': return { fg: pq.ok, bg: pq.okTint, disc: pq.ok };
    case 'incorrect': return { fg: pq.bad, bg: pq.badTint, disc: pq.bad };
    case 'partial': return { fg: pq.warn, bg: pq.warnTint, disc: pq.warn };
    default: return { fg: colors.muted, bg: colors.surface, disc: colors.faint };
  }
}

/** Rich text when the string carries math, plain themed text otherwise. */
export function Rich({ text, style, numberOfLines }: { text: string; style?: any; numberOfLines?: number }) {
  const { colors } = useTheme();
  // MathText spreads its style into a WebView: give it none, it themes itself.
  if (needsKatex(text)) return <MathText text={text} />;
  return <Text numberOfLines={numberOfLines} style={[{ color: colors.ink }, style]}>{text}</Text>;
}

export function AnswerStatus({ kind, t, label }: { kind: AnswerStatusKind; t: Tx; label?: string }) {
  return <Status kind={kind} words={label || answerStatusLabel(kind, t)} />;
}

const LETTERS = 'ABCDEFGHIJ';
/** The one corner for option rows and the live correction (one per screen). */
export const OPTION_RADIUS = 14;

/**
 * The verdict in words, on its tint. For hosts that show the verdict apart
 * from the correction; the quiz runner puts it at the top of the correction
 * fill instead.
 */
export function VerdictStrip({ item, entry, t }: { item: SessionItem; entry?: LogEntry | null; t: Tx }) {
  const { colors } = useTheme();
  const kind = statusOf(item, entry);
  const tone = useStatusTone(kind);
  const letter = isGradable(item) ? LETTERS[item.correctIndex] ?? String(item.correctIndex + 1) : null;
  const words = kind === 'correct'
    ? t('Bonne réponse', 'Bon repons')
    : kind === 'incorrect'
      ? t('Pas tout à fait', 'Se pa sa')
      : t('Réponse enregistrée', 'Repons anrejistre');
  const detail = kind === 'incorrect' && letter
    ? t(`La bonne réponse est ${letter}.`, `Bon repons lan se ${letter}.`)
    : null;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={detail ? `${words}. ${detail}` : words}
      style={{ backgroundColor: tone.bg, paddingVertical: 12, paddingHorizontal: 14, gap: 2 }}
    >
      <Status kind={kind === 'correct' || kind === 'incorrect' ? kind : 'ungraded'} words={words} size={17} />
      {detail ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginLeft: 23 }}>{detail}</Text> : null}
    </View>
  );
}

/**
 * One option. Before checking: a quiet fill, the pending pick tinted blue
 * with a blue ring. After checking: the right option (when known) green, the
 * student's wrong pick red, each with a mark and words for VoiceOver.
 */
export function AnswerOption({
  item, index, entry, selected, checked, onPress, t, compact = false,
}: {
  /** P4-R5 lesson sheet: 15pt option text in a 52pt row, 10pt corner, a quieter pick. */
  compact?: boolean;
  item: SessionItem;
  index: number;
  entry?: LogEntry | null;
  /** The pending (unchecked) selection. */
  selected: boolean;
  checked: boolean;
  onPress: () => void;
  t: Tx;
}) {
  const { colors, isDark } = useTheme();
  const pq = usePq();
  const opt = item.options[index];
  const graded = isGradable(item);
  const isKey = graded && index === item.correctIndex;
  const isPick = checked ? entry?.selected === index : selected;

  // Direction A quiz rows (same as the Arène QuizPlayer): tonal rows, radius
  // 14, no border; the letter in a 28pt white circle that becomes a green ✓
  // or red ✕ circle once checked. The pending pick takes a 1.5 ink outline.
  let bg = colors.surface;
  let state = '';
  let mark: 'ok' | 'bad' | null = null;
  if (checked) {
    if (isKey) {
      bg = isDark ? pq.okTint : '#E8F5EE'; mark = 'ok';
      state = t('bonne réponse', 'bon repons');
    } else if (isPick) {
      if (graded) {
        bg = isDark ? pq.badTint : '#FCECEC'; mark = 'bad';
        state = t('ta réponse, incorrecte', 'repons ou, pa kòrèk');
      } else {
        // No key to compare with: the pick is shown as the student's, never as wrong.
        bg = colors.azureSoft;
        state = t('ta réponse', 'repons ou');
      }
    }
  }
  // Once checked, the options that carry no outcome step back to 60 %.
  const faded = checked && !isKey && !isPick;
  const letter = LETTERS[index] ?? String(index + 1);
  const circleBg = mark === 'ok' ? pq.ok : mark === 'bad' ? pq.bad : isDark ? colors.bg : '#FFFFFF';

  return (
    <Pressable
      onPress={onPress}
      disabled={checked}
      accessibilityRole="radio"
      accessibilityState={{ checked: isPick, disabled: checked }}
      accessibilityLabel={`${letter}. ${opt}${state ? `. ${state}` : ''}`}
      style={{ marginBottom: compact ? 8 : 10 }}
    >
      {({ pressed }) => (
        <View
          style={{
            flexDirection: 'row', alignItems: 'center', gap: compact ? 12 : 14,
            // Compact: the pending pick is a soft azure fill + thin ring (quiet), not a heavy outline.
            backgroundColor: compact && !checked && isPick ? colors.azureSoft : bg,
            borderRadius: compact ? CORNER : OPTION_RADIUS,
            borderWidth: compact ? 1 : 1.5,
            borderColor: (!checked && (isPick || pressed)) ? colors.azure : 'transparent',
            paddingVertical: compact ? 10 : 12, paddingHorizontal: 14, minHeight: compact ? 52 : 56,
            transform: compact && pressed && !checked ? [{ scale: 0.99 }] : undefined,
          }}
        >
          <View style={{ width: compact ? 26 : 28, height: compact ? 26 : 28, borderRadius: 14, backgroundColor: circleBg, alignItems: 'center', justifyContent: 'center', opacity: faded ? 0.6 : 1 }}>
            {mark === 'ok' ? <Icon as={Check} color={pq.onKey} size="sm" />
              : mark === 'bad' ? <Icon as={X} color={pq.onKey} size="sm" />
                : <Text style={{ fontFamily: compact ? fonts.medium : fonts.heading, fontSize: 13, color: compact ? colors.muted : colors.ink }}>{letter}</Text>}
          </View>
          <View style={{ flex: 1, opacity: faded ? 0.6 : 1 }}>
            <Rich text={quantityLabel(opt) ?? opt} style={compact
              ? { fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink }
              : { fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }} />
          </View>
        </View>
      )}
    </Pressable>
  );
}

/** "Ta réponse" over its value (pq-row on a phone): label above, value below. */
function ValueRow({ label, value, color, bold }: { label: string; value: string; color?: string; bold?: boolean }) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 1 }}>
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint }}>{label}</Text>
      <Rich text={value} style={{ fontFamily: bold ? fonts.bold : fonts.regular, fontSize: 15, lineHeight: 22, color: color ?? colors.ink }} />
    </View>
  );
}

/**
 * The correction under a checked question (and in the result list).
 * `showQuestion` repeats the prompt: the result list needs it, the live
 * question already shows it above. `live` draws it as the tinted feedback
 * fill (verdict first); otherwise it is bare and the caller owns the frame.
 */
export function Correction({
  item, entry, t, showQuestion = false, index, explainSurface, live = false, compact = false,
}: {
  /** P4-R5 lesson sheet: the verdict reads « Bonne réponse ! » (handoff 04-feedback), explanation 15/22. */
  compact?: boolean;
  item: SessionItem;
  entry?: LogEntry | null;
  t: Tx;
  showQuestion?: boolean;
  /** 1-based position, for the result list. */
  index?: number;
  /**
   * Offer "Explique-moi" on a wrong answer, from this surface. Omitted (no
   * button) during a scored quiz: there the explanation waits for the
   * result list. The button also needs an ExplainProvider above it.
   */
  explainSurface?: ExplainSurface;
  /** The tinted fill right after « Vérifier ». */
  live?: boolean;
}) {
  const { colors } = useTheme();
  const pq = usePq();
  const kind = statusOf(item, entry);
  const yours = entry?.selected != null ? item.options[entry.selected] : null;
  const expected = isGradable(item) ? item.options[item.correctIndex] : null;
  const letter = isGradable(item) ? LETTERS[item.correctIndex] ?? String(item.correctIndex + 1) : null;

  const verdictWords = kind === 'correct'
    ? t('Bonne réponse', 'Bon repons')
    : kind === 'incorrect'
      ? t('Pas tout à fait', 'Se pa sa')
      : answerStatusLabel(kind, t);
  // The verdict line already says right/wrong: drop an authored "Vrai." /
  // "Faux :" lead so the explanation doesn't repeat it.
  const explanation = stripVerdictLead(item.explanation);
  const liveWords = kind === 'correct'
    ? (compact ? t('Bonne réponse !', 'Bon repons !') : t('Bravo !', 'Bravo !'))
    : verdictWords;
  const letterLine = kind === 'incorrect' && letter ? t(`La bonne réponse est ${letter}.`, `Bon repons lan se ${letter}.`) : '';

  const body = (
    <>
      {live ? (
        // Direction A (Arène QuizPlayer): one icon line, no box.
        <View accessible accessibilityRole="text" accessibilityLiveRegion="polite"
          accessibilityLabel={letterLine ? `${liveWords}. ${letterLine}` : liveWords}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {kind === 'correct' ? <Icon as={Check} color={pq.ok} size="md" />
            : kind === 'incorrect' ? <Icon as={X} color={pq.bad} size="md" /> : null}
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: kind === 'correct' ? pq.ok : kind === 'incorrect' ? pq.bad : colors.ink }}>{liveWords}</Text>
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.faint, fontVariant: ['tabular-nums'] }}>
            {index != null ? t(`Question ${index}`, `Kesyon ${index}`) : t('Correction', 'Koreksyon')}
          </Text>
          <AnswerStatus kind={kind} t={t} />
        </View>
      )}
      {showQuestion ? <Rich text={splitEnumerations(item.question)} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 23, color: colors.ink }} /> : null}

      {/* Live, the options above carry both answers; the result list repeats them. */}
      {yours != null && !live ? (
        <ValueRow label={t('Ta réponse', 'Repons ou')} value={yours} color={kind === 'incorrect' ? pq.bad : undefined} />
      ) : null}
      {expected != null && kind !== 'correct' && !live ? (
        <ValueRow label={t('Bonne réponse', 'Bon repons')} value={expected} color={pq.ok} bold />
      ) : null}

      {kind === 'ungraded' ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>
          {t('Pas de corrigé : question non comptée.', 'Pa gen koreksyon : kesyon an pa konte.')}
        </Text>
      ) : null}

      {(kind !== 'unanswered' || showQuestion) && !(live && !explanation) ? (
        explanation ? (
          // r8: live, the explanation sits 8pt under the verdict — no hairline.
          <View style={live ? { marginTop: -6 } : undefined}>
            <Rich text={explanation} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: compact ? 22 : 21, color: live ? colors.muted : colors.ink }} />
          </View>
        ) : (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>
            {t('Pas d’explication.', 'Pa gen eksplikasyon.')}
          </Text>
        )
      ) : null}

      {kind === 'incorrect' && explainSurface ? (
        <ExplainButton
          context={{
            surface: explainSurface,
            question: item.question,
            studentAnswer: yours ?? undefined,
            expectedAnswer: expected ?? undefined,
            explanation: item.explanation,
            subject: item.subjectCode,
            questionType: 'mcq',
            status: 'incorrect',
            questionId: item.id || undefined,
          }}
        />
      ) : null}
    </>
  );

  if (!live) return <View style={{ gap: 12 }}>{body}</View>;
  // Live (r6/r8): no fill box, no hairline — the verdict line, then the
  // explanation as plain text 8pt below (gap 12 − 4). r10: no top padding —
  // the host puts the verdict 16pt under the answers.
  return <View style={{ gap: 12 }}>{body}</View>;
}

/** Drops a leading "Vrai." / "Faux :" / "Correct !" (FR, HT, EN) from an explanation. */
export function stripVerdictLead(text?: string | null): string {
  const s = String(text ?? '');
  const out = s.replace(/^\s*(vrai|faux|vre|fo|true|false|correct|incorrect|exact|inexact)\s*[.:!,;\u2014\u2013-]+\s*/i, '');
  if (!out.trim()) return s.trim();
  return out.charAt(0).toUpperCase() + out.slice(1);
}
