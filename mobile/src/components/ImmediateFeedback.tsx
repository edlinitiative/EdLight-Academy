import { taskOf } from '../../../shared/question/task';
import React, { useState } from 'react';
import { Text, View } from 'react-native';
import { Check, CircleDashed, X } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { usePq } from './journey/practice/bdPractice';
import { classifyEssayResponse } from '../../../shared/essayGradeCore';
import MathText from './MathText';
import MathRunsText from './MathRunsText';
import { TextLink } from './bd';
import { stepsOnLines } from '../utils/mathBreaks';
import { unicodeMath, typesetValue } from '../utils/autoMath';
import { HAS_MATH } from './MathText';
import Icon from './ui/Icon';

/**
 * "Résultat immédiat" — the correction shown right after a checked answer,
 * the phone twin of the web's ImmediateFeedback (src/pages/ExamTake.tsx):
 * status + points, the AI note for a written answer, the expected answer on a
 * miss, per-blank results for a scaffold, and the explanation (no box). The
 * answer above it is locked once checked.
 *
 * `pending` (utils/teachLoop): a first wrong answer that earns a second try.
 * The verdict alone shows; the key, the expected blanks, the explanation and
 * "3 de plus" wait until the second try or "Voir la réponse".
 *
 * Order (R24): the verdict line (with "C'était au hasard" at its end after a
 * right first try on a choice question, utils/teachLoop canMarkGuess; the
 * hint bulb, `trailing`, only after a miss) → the key, only for a written
 * answer (a choice question's key is its green row, `keyMarked`; R22: said
 * once: one field = "Bonne réponse", several = the per-field "a → b" lines,
 * their values typeset) → the explanation, folded behind "Voir
 * l'explication" after a right answer (the worked solution matters after an
 * error; after a success it is only more to read) → on a miss, the two
 * remedies together at the end: "Revoir la leçon / N min" and "3 de plus".
 * Partly right is amber (warn), as its segment on the track.
 */
export default function ImmediateFeedback({ result, question, onMoreLikeThis, moreBusy = false, showPoints = true, trailing, pending = false, lesson, guess, keyMarked = false }: {
  result: any;
  question: any;
  /** "1/2 pts" on the verdict line (off in practice sets: no paper chrome). */
  showPoints?: boolean;
  /** A small control at the end of the verdict line (the hint icon). */
  trailing?: React.ReactNode;
  /** "3 de plus comme celle-ci" after a miss (siblings, utils/similarQuestions). */
  onMoreLikeThis?: () => void;
  moreBusy?: boolean;
  /** First try missed, second try to come: keep the key hidden. */
  pending?: boolean;
  /** "Revoir la leçon · N min" (shown only once the key is revealed). */
  lesson?: { label: string; onPress: () => void } | null;
  /** "C'était au hasard": offered (marked false) or already tapped (marked true). */
  guess?: { marked: boolean; onPress: () => void } | null;
  /** The right option is already marked on the answer rows: no "Bonne réponse" line. */
  keyMarked?: boolean;
}) {
  const colors = useColors();
  const pq = usePq();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const status: string = result?.status ?? 'manual';

  // Boards (web pq-correction): one tinted fill per verdict, status in words.
  const cfg: Record<string, { label: string; bg: string; ink: string; Icon: any }> = {
    correct: { label: t('Bravo !', 'Bravo !'), bg: pq.okTint, ink: pq.ok, Icon: Check },
    'scaffold-complete': { label: t('Complété', 'Konplè'), bg: pq.okTint, ink: pq.ok, Icon: Check },
    partial: { label: t('Partiellement correct', 'Kòrèk an pati'), bg: pq.warnTint, ink: pq.warn, Icon: CircleDashed },
    incorrect: { label: t('Pas tout à fait', 'Pa tout bon'), bg: pq.badTint, ink: pq.bad, Icon: X },
    ungraded: { label: t('Pas encore corrigée', 'Poko korije'), bg: colors.surface, ink: colors.muted, Icon: CircleDashed },
    manual: { label: t('Évaluation manuelle', 'Koreksyon alamen'), bg: colors.surface, ink: colors.muted, Icon: CircleDashed },
    unanswered: { label: t('Sans réponse', 'San repons'), bg: colors.surface, ink: colors.muted, Icon: CircleDashed },
  };
  const c = cfg[status] ?? cfg.manual;
  const awarded = result?.result?.awarded ?? 0;
  const maxPts = result?.result?.maxPoints ?? (Number(question?.points) || 1);
  const essay = result?.essayFeedback;
  const essayOk = essay && classifyEssayResponse(essay) !== 'failed';
  const blanks: any[] = Array.isArray(result?.result?.blankResults) ? result.result.blankResults : [];
  // R22: a written answer says its key ONCE. One field: the field itself is
  // tinted red / green (the take screen), no per-field line, and "Bonne
  // réponse" after the reveal. Several fields: the per-field "a → b" lines
  // carry the key, no separate block.
  const multiField = blanks.length > 1;
  const correctText = (() => {
    if (pending || keyMarked || multiField || (status !== 'incorrect' && status !== 'partial') || question?.type === 'essay') return '';
    // A task's verdict carries its own key in words.
    const k = String((taskOf(question) ? blanks[0]?.expectedAnswer : question?.correct) ?? blanks[0]?.expectedAnswer ?? '').trim();
    if (!k) return '';
    const opts = taskOf(question) ? null : question?.options;
    if (opts && typeof opts === 'object' && !Array.isArray(opts) && opts[k]) return `${k.toUpperCase()}. ${opts[k]}`;
    return k;
  })();
  const explanation = pending ? '' : stepsOnLines(String(question?.explanation || question?.model_answer || '').trim());
  const right = status === 'correct' || status === 'scaffold-complete';
  const [explOpen, setExplOpen] = useState(false);
  const missed = status === 'incorrect' || status === 'partial';

  const label = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint } as const;
  // Nothing beyond the verdict: the verdict line alone, inline (no empty fill).
  // Direction A (as the Arène QuizPlayer and practice): no box — one icon
  // line with the verdict, then the details and the explanation in grey.
  return (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {/* Only the verdict is one accessible element: the links after it stay tappable for VoiceOver. */}
        <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${c.label}${showPoints && status !== 'ungraded' ? `, ${awarded} sur ${maxPts}` : ''}`} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <c.Icon color={c.ink} size={20} strokeWidth={2.5} />
          <Text style={{ flexShrink: 1, fontFamily: fonts.heading, fontSize: 17, color: c.ink }}>{c.label}</Text>
        </View>
        {guess ? (guess.marked ? (
          <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.faint }}>
            {t('On la revoit demain', 'N ap revize l demen')}
          </Text>
        ) : (
          <TextLink
            small
            label={t('C’était au hasard', 'Se te o aza')}
            accessibilityLabel={t('C’était au hasard : revoir cette question demain', 'Se te o aza : revize kesyon sa a demen')}
            onPress={guess.onPress}
            style={{ fontFamily: fonts.medium, color: colors.muted }}
          />
        )) : null}
        {showPoints && status !== 'ungraded' ? (
          <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{awarded}<Text style={{ color: colors.faint }}>{`/${maxPts} pt${maxPts > 1 ? 's' : ''}`}</Text></Text>
        ) : null}
        {trailing}
      </View>

      {essay && !essayOk ? (
        <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted }}>{t('La correction automatique n’a pas abouti. Tu pourras la relancer depuis tes résultats.', 'Koreksyon otomatik la pa t mache. W ap ka relanse l nan rezilta ou yo.')}</Text>
      ) : null}
      {essayOk ? (
        <View style={{ gap: 2 }}>
          <Text style={label}>{t('Note IA', 'Nòt IA')}</Text>
          <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 22, color: colors.ink }}>{String(essay.score)}</Text>
          {essay.feedback ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink, marginTop: 4 }}>{String(essay.feedback)}</Text> : null}
        </View>
      ) : null}

      {correctText ? (
        <View style={{ gap: 2 }}>
          <Text style={label}>{t('Bonne réponse', 'Bon repons')}</Text>
          <MathText text={correctText} style={{ fontSize: 15, lineHeight: 22, color: pq.ok, fontFamily: fonts.bold }} />
        </View>
      ) : null}

      {multiField ? (
        <View style={{ gap: 6 }}>
          {blanks.map((b, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
              {b.correct ? <Icon as={Check} color={pq.ok} size="sm" style={{ marginTop: 3 }} /> : <Icon as={X} color={pq.bad} size="sm" style={{ marginTop: 3 }} />}
              <PartLine
                label={String(b.label ?? '')}
                value={b.correct || pending ? typesetValue(b.userValue || '—') : `${typesetValue(b.userValue || '—')} → ${typesetValue(b.expectedAnswer ?? '')}`}
                color={colors.ink}
              />
            </View>
          ))}
        </View>
      ) : null}

      {explanation && right && !explOpen ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <TextLink small label={t('Voir l’explication', 'Wè eksplikasyon an')} accessibilityLabel={t('Voir l’explication', 'Wè eksplikasyon an')} onPress={() => setExplOpen(true)} />
        </View>
      ) : explanation ? (
        // In grey, math typeset (MathText routes KaTeX).
        <MathText text={explanation} style={{ fontSize: 15, lineHeight: 24, color: colors.muted }} />
      ) : null}

      {/* The remedies, together at the end (R24): the lesson, then "3 de plus". */}
      {!pending && missed && ((lesson) || onMoreLikeThis) ? (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, rowGap: 6 }}>
          {lesson ? <TextLink small label={lesson.label} accessibilityLabel={lesson.label} onPress={lesson.onPress} /> : null}
          {onMoreLikeThis ? (
            <TextLink
              small
              label={moreBusy ? '•••' : t('3 de plus comme celle-ci', '3 lòt tankou sa a')}
              accessibilityLabel={t('3 questions de plus comme celle-ci', '3 lòt kesyon tankou sa a')}
              onPress={moreBusy ? undefined : onMoreLikeThis}
            />
          ) : null}
        </View>
      ) : null}

    </View>
  );
}

/**
 * One line of a multi-part correction, "Label : a → b": with math in it the
 * whole line goes to KaTeX (R24: the values in the explanation's voice, not
 * sans next to a typeset paragraph); otherwise native runs as before.
 */
function PartLine({ label, value, color }: { label: string; value: string; color: string }) {
  const text = `${label ? `${label} : ` : ''}${value}`;
  const style = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color } as const;
  if (HAS_MATH.test(text)) {
    return <View style={{ flex: 1 }}><MathText text={text} style={style} /></View>;
  }
  return <MathRunsText text={unicodeMath(text)} style={[style, { flex: 1 }]} />;
}
