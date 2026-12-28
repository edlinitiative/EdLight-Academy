import React from 'react';
import { Text, View } from 'react-native';
import { Check, CircleDashed, X } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { usePq } from './journey/practice/bdPractice';
import { classifyEssayResponse } from '../../../shared/essayGradeCore';
import MathText from './MathText';
import MathRunsText from './MathRunsText';
import { TextLink } from './bd';

/**
 * "Résultat immédiat" — the correction shown right after a checked answer,
 * the phone twin of the web's ImmediateFeedback (src/pages/ExamTake.tsx):
 * status + points, the AI note for a written answer, the expected answer on a
 * miss, per-blank results for a scaffold, and the explanation (no box). The
 * answer above it is locked once checked.
 *
 * `pending` (utils/teachLoop): a first wrong answer that earns a second try.
 * The verdict alone shows; the key, the expected blanks, the explanation and
 * "3 de plus" wait until the second try or "Voir la réponse". `lesson`:
 * "Revoir la leçon · N min" under a revealed correction. `guess`: after a
 * right first try on a choice question (utils/teachLoop canMarkGuess), one
 * quiet optional link "C'était au hasard"; once tapped, a muted line says it
 * comes back tomorrow (services/examOutcomes recordGuess).
 */
export default function ImmediateFeedback({ result, question, onMoreLikeThis, moreBusy = false, showPoints = true, trailing, pending = false, lesson, guess }: {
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
  const correctText = (() => {
    if (pending || status !== 'incorrect' || !question?.correct || question?.type === 'essay') return '';
    const k = String(question.correct);
    const opts = question?.options;
    if (opts && typeof opts === 'object' && !Array.isArray(opts) && opts[k]) return `${k.toUpperCase()}. ${opts[k]}`;
    return k;
  })();
  const explanation = pending ? '' : String(question?.explanation || question?.model_answer || '').trim();

  const label = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint } as const;
  // Nothing beyond the verdict: the verdict line alone, inline (no empty fill).
  // Direction A (as the Arène QuizPlayer and practice): no box — one icon
  // line with the verdict, then the details and the explanation in grey.
  return (
    <View style={{ gap: 10 }}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${c.label}${showPoints && status !== 'ungraded' ? `, ${awarded} sur ${maxPts}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        <c.Icon color={c.ink} size={20} strokeWidth={2.5} />
        <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, color: c.ink }}>{c.label}</Text>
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

      {blanks.length ? (
        <View style={{ gap: 6 }}>
          {blanks.map((b, i) => (
            <View key={i} style={{ flexDirection: 'row', gap: 6 }}>
              {b.correct ? <Check color={pq.ok} size={15} style={{ marginTop: 3 }} /> : <X color={pq.bad} size={15} style={{ marginTop: 3 }} />}
              <MathRunsText
                text={`${b.label ? `${b.label} : ` : ''}${b.correct || pending ? String(b.userValue || '—') : `${b.userValue || '—'} → ${b.expectedAnswer ?? ''}`}`}
                style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, flex: 1, color: colors.ink }}
              />
            </View>
          ))}
        </View>
      ) : null}

      {explanation ? (
        // Shown straight away, in grey, math typeset (MathText routes KaTeX).
        <MathText text={explanation} style={{ fontSize: 15, lineHeight: 21, color: colors.muted }} />
      ) : null}

      {lesson && !pending ? (
        <View style={{ alignSelf: 'flex-start' }}>
          <TextLink small label={lesson.label} accessibilityLabel={lesson.label} onPress={lesson.onPress} />
        </View>
      ) : null}

      {guess ? (
        <View style={{ alignSelf: 'flex-start' }}>
          {guess.marked ? (
            <Text accessibilityLiveRegion="polite" style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.faint }}>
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
          )}
        </View>
      ) : null}

      {onMoreLikeThis && !pending && (status === 'incorrect' || status === 'partial') ? (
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
  );
}
