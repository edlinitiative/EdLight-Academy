import React, { useState } from 'react';
import { Text, View, Pressable } from 'react-native';
import { Check, CircleDashed, Lock, X } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { usePq } from './journey/practice/bdPractice';
import { classifyEssayResponse } from '../../../shared/essayGradeCore';
import MathText from './MathText';
import MathRunsText from './MathRunsText';

/**
 * "Résultat immédiat" — the correction shown right after a checked answer,
 * the phone twin of the web's ImmediateFeedback (src/pages/ExamTake.tsx):
 * status + points, the AI note for a written answer, the expected answer on a
 * miss, per-blank results for a scaffold, and the explanation on demand. The
 * answer above it is locked once checked.
 */
export default function ImmediateFeedback({ result, question }: { result: any; question: any }) {
  const colors = useColors();
  const pq = usePq();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [open, setOpen] = useState(false);
  const status: string = result?.status ?? 'manual';

  // Boards (web pq-correction): one tinted fill per verdict, status in words.
  const cfg: Record<string, { label: string; bg: string; ink: string; Icon: any }> = {
    correct: { label: t('Correct', 'Kòrèk'), bg: pq.okTint, ink: pq.ok, Icon: Check },
    'scaffold-complete': { label: t('Complété', 'Konplè'), bg: pq.okTint, ink: pq.ok, Icon: Check },
    partial: { label: t('Partiellement correct', 'Kòrèk an pati'), bg: pq.warnTint, ink: pq.warn, Icon: CircleDashed },
    incorrect: { label: t('Incorrect', 'Pa kòrèk'), bg: pq.badTint, ink: pq.bad, Icon: X },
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
    if (status !== 'incorrect' || !question?.correct || question?.type === 'essay') return '';
    const k = String(question.correct);
    const opts = question?.options;
    if (opts && typeof opts === 'object' && !Array.isArray(opts) && opts[k]) return `${k.toUpperCase()}. ${opts[k]}`;
    return k;
  })();
  const explanation = String(question?.explanation || question?.model_answer || '').trim();

  const label = { fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint } as const;
  return (
    <View style={{ backgroundColor: c.bg, paddingVertical: 18, paddingHorizontal: 18, gap: 12 }}>
      <View accessible accessibilityLiveRegion="polite" accessibilityLabel={`${c.label}${status !== 'ungraded' ? `, ${awarded} sur ${maxPts}` : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <c.Icon color={c.ink} size={17} strokeWidth={2.6} />
        <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 16, color: c.ink }}>{c.label}</Text>
        {status !== 'ungraded' ? (
          <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: colors.ink, fontVariant: ['tabular-nums'] }}>{awarded}<Text style={{ color: colors.faint }}>{` / ${maxPts} pt${maxPts > 1 ? 's' : ''}`}</Text></Text>
        ) : null}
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
                text={`${b.label ? `${b.label} : ` : ''}${b.correct ? String(b.userValue ?? '') : `${b.userValue || '—'} → ${b.expectedAnswer ?? ''}`}`}
                style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, flex: 1, color: colors.ink }}
              />
            </View>
          ))}
        </View>
      ) : null}

      {explanation ? (
        <View style={{ gap: 4 }}>
          <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }} hitSlop={6} style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.bold, fontSize: 14, color: colors.azure }}>{open ? t('Masquer l’explication', 'Kache eksplikasyon an') : t('Voir l’explication', 'Wè eksplikasyon an')}</Text>
          </Pressable>
          {open ? <MathText text={explanation} style={{ fontSize: 15, lineHeight: 23, color: colors.ink }} /> : null}
        </View>
      ) : null}

      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <Lock color={colors.faint} size={13} />
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.faint, flex: 1 }}>{t('Réponse vérifiée : elle ne peut plus être modifiée.', 'Repons verifye : ou pa ka chanje l ankò.')}</Text>
      </View>
    </View>
  );
}
