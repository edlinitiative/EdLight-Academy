import React from 'react';
import { Text, View } from 'react-native';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { mathToText } from '../../utils/mathText';
import type { RoundMistake } from '../../screens/TriviaScreen';

/**
 * Revoir mes erreurs — after a duel (TF 66 item 8): each missed question with
 * your answer, the right one and the explanation, in the language you played.
 * `chosen` was captured as the DISPLAYED string, so it already matches.
 */
export default function DuelReview({ mistakes, isCreole }: { mistakes: RoundMistake[]; isCreole: boolean }) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  return (
    <View testID="duel-review" style={{ gap: 10 }}>
      {mistakes.map((m, i) => {
        const correct = isCreole && m.q.optionsHt && m.q.correctAnswerHt ? m.q.correctAnswerHt : m.q.correctAnswer;
        const expl = isCreole ? (m.q.explanationHt ?? m.q.explanation) : m.q.explanation;
        return (
          <View key={i} style={{ paddingVertical: 14, gap: 8, borderBottomWidth: 1, borderBottomColor: C.hairline }}>
            <Text style={[arenaType.name, { fontSize: 15, lineHeight: 20, color: C.ink }]}>{mathToText(isCreole ? m.q.qHt : m.q.q)}</Text>
            <Text style={[arenaType.status, { color: C.danger }]}>{t('Toi : ', 'Ou : ')}{m.chosen ?? t('temps écoulé', 'tan an fini')}</Text>
            <Text style={[arenaType.status, { color: C.success }]}>{t('Réponse : ', 'Repons : ')}{correct}</Text>
            {expl ? <Text style={[arenaType.body, { color: C.muted }]}>{expl}</Text> : null}
          </View>
        );
      })}
    </View>
  );
}
