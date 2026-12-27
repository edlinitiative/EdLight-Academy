/**
 * LessonCheck — "Vérifie que tu as compris", the one fill block under the
 * lesson (Boards; web LessonPracticeCard).
 *
 *  - Question 1 is live: a real bank question of this chapter (rows tagged to
 *    the lesson first), answerable in place. The pick shows right/wrong and
 *    the right answer at once. No qualifying question, no block (never
 *    invented).
 *  - The scope is said truthfully: the session behind it is the CHAPTER's,
 *    so the count reads "1/N" of that session (≤ 10, the quiz length).
 *  - The page's one solid action ("Faire les exercices") sits above; after an
 *    answer, the way on here is a text link to the same handoff.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { Fill, TextLink } from '../../bd';
import { useTheme } from '../../../theme/theme';
import { selectCardsScoped, type PracticeCard } from '../../../utils/practiceCards';
import { tapLight } from '../../../utils/haptics';

const LETTERS = ['A', 'B', 'C', 'D'];
/** The quiz-mode deck holds at most this many (QuizzesScreen). */
export const QUIZ_SESSION_MAX = 10;
const RICH = /\$|\\\(|\\\[|\*\*|`|\||<\/?[a-z]/i;
const MAX_STEM = 140;
const MAX_OPTION = 48;

/** Pure: the first card that fits the block honestly (plain text, 2–4 short options, gradable). */
export function pickCheckCard(cards: PracticeCard[]): PracticeCard | null {
  for (const c of cards) {
    if (c.gradable === false || c.correctIndex < 0) continue;
    const stem = String(c.question || '').trim();
    if (!stem || stem.length > MAX_STEM || RICH.test(stem)) continue;
    const opts = c.options || [];
    if (opts.length < 2 || opts.length > 4 || c.correctIndex >= opts.length) continue;
    if (!opts.every((o) => { const s = String(o || '').trim(); return s && s.length <= MAX_OPTION && !RICH.test(s); })) continue;
    return c;
  }
  return null;
}

export default function LessonCheck({
  rawBank, courseCode, unitNo, lessonNo, sessionCount, isCreole, onContinue,
}: {
  rawBank: any[] | null | undefined;
  courseCode: string | null | undefined;
  unitNo: number | null;
  lessonNo?: unknown;
  /** Questions in the chapter session; 0 = unknown. */
  sessionCount: number;
  isCreole: boolean;
  /** Open the chapter practice (same handoff as the primary button). */
  onContinue: () => void;
}) {
  const { colors, fonts, isDark } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const card = useMemo(() => {
    if (!rawBank || !courseCode || unitNo == null) return null;
    try {
      return pickCheckCard(selectCardsScoped(rawBank, courseCode, unitNo, lessonNo).cards);
    } catch {
      return null;
    }
  }, [rawBank, courseCode, unitNo, lessonNo]);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { setPicked(null); }, [card?.id]);
  if (!card) return null;

  const n = Math.min(QUIZ_SESSION_MAX, sessionCount);
  const answered = picked != null;
  const right = answered && picked === card.correctIndex;
  const tile = isDark ? colors.surfaceAlt : '#FFFFFF';

  return (
    <Fill style={{ paddingHorizontal: 16, paddingVertical: 18 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 16, lineHeight: 21, letterSpacing: -0.3, color: colors.ink, flex: 1 }}>
          {t('Vérifie que tu as compris', 'Verifye ou konprann')}
        </Text>
        {n > 0 ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, fontVariant: ['tabular-nums'] }}>
            {`1/${n}`}
          </Text>
        ) : null}
      </View>
      <Text nativeID="lesson-check-stem" style={{ fontFamily: fonts.regular, fontSize: 16, lineHeight: 22, color: colors.ink, marginTop: 10 }}>
        {card.question.trim()}
      </Text>
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 8, marginTop: 14 }}>
        {card.options.map((opt, i) => {
          const isRight = answered && i === card.correctIndex;
          const isWrong = answered && i === picked && !isRight;
          const dim = answered && !isRight && !isWrong;
          return (
            <Pressable
              key={`${i}-${opt}`}
              disabled={answered}
              onPress={() => { tapLight(); setPicked(i); }}
              accessibilityRole="radio"
              accessibilityState={{ selected: picked === i, disabled: answered }}
              accessibilityLabel={`${LETTERS[i]}. ${opt}${isRight ? `, ${t('bonne réponse', 'bon repons')}` : isWrong ? `, ${t('pas juste', 'pa bon')}` : ''}`}
              style={({ pressed }) => ({
                width: card.options.length > 2 ? '48.8%' : '100%',
                minHeight: 48,
                flexDirection: 'row', alignItems: 'center', gap: 10,
                paddingHorizontal: 12, paddingVertical: 10,
                borderRadius: 8,
                backgroundColor: isRight ? colors.successSoft : isWrong ? colors.dangerSoft : tile,
                borderWidth: 1,
                borderColor: isRight ? colors.successInk : isWrong ? colors.dangerInk : (pressed ? colors.azure : 'transparent'),
                opacity: dim ? 0.55 : 1,
              })}
            >
              <View style={{ width: 16, alignItems: 'center' }}>
                {isRight ? <Check color={colors.successInk} size={15} strokeWidth={2.6} />
                  : isWrong ? <X color={colors.dangerInk} size={15} strokeWidth={2.6} />
                    : <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.faint }}>{LETTERS[i]}</Text>}
              </View>
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink }}>{opt}</Text>
            </Pressable>
          );
        })}
      </View>
      {answered ? (
        <View accessibilityLiveRegion="polite" style={{ marginTop: 12 }}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.ink }}>
            {right
              ? t('Juste.', 'Se sa.')
              : t(`Pas tout à fait : c’était « ${card.options[card.correctIndex]} ».`, `Pa tout bon : se te « ${card.options[card.correctIndex]} ».`)}
          </Text>
          <View style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <TextLink label={t('Continuer l’exercice', 'Kontinye egzèsis la')} small onPress={onContinue} />
          </View>
        </View>
      ) : null}
    </Fill>
  );
}
