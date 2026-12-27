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
 * Look (Boards, web src/styles/bd-practice.css, 2026-12-27): options are
 * quiet fills with a small square key. The pending pick takes the blue tint
 * and a blue ring; after « Vérifier » the right option takes the green tint
 * and ring, a wrong pick the red ones, and the rest step back. The live
 * correction is one tinted fill: verdict, the two answers, the explanation.
 * Nothing moves: no shake, no flash.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { MathText } from '../../MathText';
import { needsKatex } from '../../../utils/mathRouting';
import { answerStatusLabel, type Tx } from './copy';
import { isGradable, statusOf, type AnswerStatusKind, type LogEntry, type SessionItem } from './session';
import ExplainButton from '../../sandra/ExplainButton';
import type { ExplainSurface } from '../../../../../shared/explainContext';
import { Status, usePq } from './bdPractice';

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
    ? t(`La bonne réponse est ${letter}. L’explication est juste au-dessus.`, `Bon repons lan se ${letter}. Eksplikasyon an anwo a.`)
    : kind === 'correct'
      ? t('L’explication est juste au-dessus.', 'Eksplikasyon an anwo a.')
      : null;
  return (
    <View
      accessible
      accessibilityRole="text"
      accessibilityLiveRegion="polite"
      accessibilityLabel={detail ? `${words}. ${detail}` : words}
      style={{ backgroundColor: tone.bg, paddingVertical: 12, paddingHorizontal: 14, gap: 2 }}
    >
      <Status kind={kind === 'correct' || kind === 'incorrect' ? kind : 'ungraded'} words={words} size={16} />
      {detail ? <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginLeft: 23 }}>{detail}</Text> : null}
    </View>
  );
}

/**
 * One option. Before checking: a quiet fill, the pending pick tinted blue
 * with a blue ring. After checking: the right option (when known) green, the
 * student's wrong pick red, each with a mark and words for VoiceOver.
 */
export function AnswerOption({
  item, index, entry, selected, checked, onPress, t,
}: {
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
  const onBlue = isDark ? '#06101F' : '#ffffff';

  let bg = colors.surface;
  let ring: string | null = null;
  let keyBg = colors.bg;
  let keyFg = colors.muted;
  let state = '';
  let mark: 'ok' | 'bad' | null = null;

  if (checked) {
    if (isKey) {
      bg = pq.okTint; ring = pq.ok; keyBg = pq.ok; keyFg = pq.onKey; mark = 'ok';
      state = t('bonne réponse', 'bon repons');
    } else if (isPick) {
      if (graded) {
        bg = pq.badTint; ring = pq.bad; keyBg = pq.bad; keyFg = pq.onKey; mark = 'bad';
        state = t('ta réponse, incorrecte', 'repons ou, pa kòrèk');
      } else {
        // No key to compare with: the pick is shown as the student's, never as wrong.
        bg = colors.azureSoft; ring = colors.azure; keyBg = colors.azure; keyFg = onBlue;
        state = t('ta réponse', 'repons ou');
      }
    }
  } else if (isPick) {
    bg = colors.azureSoft; ring = colors.azure; keyBg = colors.azure; keyFg = onBlue;
  }

  // Once checked, the options that carry no outcome (neither the key nor the
  // pick) step back so the eye goes straight to the comparison.
  const faded = checked && !isKey && !isPick;
  const letter = LETTERS[index] ?? String(index + 1);

  return (
    <Pressable
      onPress={onPress}
      disabled={checked}
      accessibilityRole="radio"
      accessibilityState={{ checked: isPick, disabled: checked }}
      accessibilityLabel={`${letter}. ${opt}${state ? `. ${state}` : ''}`}
      style={[
        {
          flexDirection: 'row', alignItems: 'center', gap: 14,
          backgroundColor: bg, borderRadius: 10,
          paddingVertical: 12, paddingLeft: 12, paddingRight: 16, marginBottom: 8, minHeight: 52,
          borderWidth: 1.5, borderColor: ring ?? 'transparent',
        },
        faded ? { opacity: 0.5 } : null,
      ]}
    >
      <View style={{ width: 30, height: 30, borderRadius: 7, backgroundColor: keyBg, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 13, lineHeight: 16, color: keyFg }}>{letter}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Rich text={opt} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 22, color: colors.ink }} />
      </View>
      {mark === 'ok' ? <Check color={pq.ok} size={18} strokeWidth={3} /> : null}
      {mark === 'bad' ? <X color={pq.bad} size={18} strokeWidth={3} /> : null}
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
  item, entry, t, showQuestion = false, index, explainSurface, live = false,
}: {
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
  const tone = useStatusTone(kind);
  const yours = entry?.selected != null ? item.options[entry.selected] : null;
  const expected = isGradable(item) ? item.options[item.correctIndex] : null;
  const letter = isGradable(item) ? LETTERS[item.correctIndex] ?? String(item.correctIndex + 1) : null;
  // Hints are authored "think about…" lines; worth repeating after the answer
  // as a reminder, never instead of the explanation.
  const rappel = item.hint && item.hint.trim() && item.hint.trim() !== (item.explanation ?? '').trim() ? item.hint.trim() : '';

  const verdictWords = kind === 'correct'
    ? t('Bonne réponse', 'Bon repons')
    : kind === 'incorrect'
      ? t('Pas tout à fait', 'Se pa sa')
      : answerStatusLabel(kind, t);
  const letterLine = kind === 'incorrect' && letter ? t(`La bonne réponse est ${letter}.`, `Bon repons lan se ${letter}.`) : '';

  const body = (
    <>
      {live ? (
        <View accessible accessibilityRole="text" accessibilityLiveRegion="polite"
          accessibilityLabel={letterLine ? `${verdictWords}. ${letterLine}` : verdictWords}
          style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 12, rowGap: 4 }}>
          <Status kind={kind === 'incorrect' || kind === 'correct' || kind === 'partial' ? kind : 'ungraded'} words={verdictWords} size={16} />
          {letterLine ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{letterLine}</Text> : null}
        </View>
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.faint, fontVariant: ['tabular-nums'] }}>
            {index != null ? t(`Question ${index}`, `Kesyon ${index}`) : t('Correction', 'Koreksyon')}
          </Text>
          <AnswerStatus kind={kind} t={t} />
        </View>
      )}
      {showQuestion ? <Rich text={item.question} style={{ fontFamily: fonts.bold, fontSize: 16, lineHeight: 23, color: colors.ink }} /> : null}

      {yours != null && !(live && kind === 'correct') ? (
        <ValueRow label={t('Ta réponse', 'Repons ou')} value={yours} color={kind === 'incorrect' ? pq.bad : undefined} />
      ) : null}
      {expected != null && kind !== 'correct' ? (
        <ValueRow label={t('Bonne réponse', 'Bon repons')} value={expected} color={pq.ok} bold />
      ) : null}

      {kind === 'ungraded' ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>
          {t('Cette question n’a pas de corrigé enregistré : elle n’est pas comptée et ne va pas dans Révision.',
            'Kesyon sa a pa gen koreksyon anrejistre : li pa konte e li pa ale nan Revizyon.')}
        </Text>
      ) : null}

      {kind !== 'unanswered' || showQuestion ? (
        item.explanation ? (
          <View style={{ gap: 2 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.faint }}>{t('Explication', 'Eksplikasyon')}</Text>
            <Rich text={item.explanation} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 23, color: colors.ink }} />
            {rappel ? (
              <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.muted, marginTop: 6 }}>{`${t('Rappel', 'Rapèl')} : ${rappel}`}</Text>
            ) : null}
          </View>
        ) : (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>
            {t('Pas d’explication rédigée pour cette question.', 'Pa gen eksplikasyon ekri pou kesyon sa a.')}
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
  const fill = kind === 'correct' || kind === 'incorrect' || kind === 'partial' ? tone.bg : colors.surface;
  return <View style={{ gap: 12, backgroundColor: fill, paddingVertical: 18, paddingHorizontal: 18 }}>{body}</View>;
}
