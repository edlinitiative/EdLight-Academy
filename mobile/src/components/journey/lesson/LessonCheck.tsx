/**
 * LessonCheck — "Vérifie que tu as compris", the one flat block under the
 * lesson (Boards; web LessonPracticeCard).
 *
 *  - Question 1 is live: a real bank question of this chapter (rows tagged to
 *    the lesson first), answerable in place. The pick shows right/wrong and
 *    the right answer at once. No qualifying question, no block (never
 *    invented).
 *  - The scope is said truthfully: the session behind it is the CHAPTER's,
 *    so the count reads "1/N" of that session (≤ 10, the quiz length).
 *  - The page's one solid action ("Faire les exercices") sits in the bottom
 *    bar; after an answer, the way on here is a text link to the same handoff.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { Check, X } from 'lucide-react-native';
import { TextLink, Press } from '../../bd';
import { useTheme } from '../../../theme/theme';
import { selectCardsScoped, type PracticeCard } from '../../../utils/practiceCards';
import { tapLight } from '../../../utils/haptics';
import { CORNER } from '../../../theme/theme';
import Icon from '../../ui/Icon';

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
  // App-wide answer fills (same as the practice quiz): soft tints, no outlines.
  const rightFill = isDark ? colors.successSoft : '#E8F5EC';
  const wrongFill = isDark ? colors.dangerSoft : '#FDECEC';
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

  return (
    <View style={{ paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 12 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.5, color: colors.ink, flex: 1 }}>
          {t('Vérifie que tu as compris', 'Verifye ou konprann')}
        </Text>
        {n > 0 ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {`1/${n}`}
          </Text>
        ) : null}
      </View>
      {/* Inline check question (r7, binding): Source Sans semibold 17 — body
          text, not a second headline — 12pt under the 22 section header. */}
      <Text nativeID="lesson-check-stem" style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 23, color: colors.ink, marginTop: 12 }}>
        {card.question.trim()}
      </Text>
      <View accessibilityRole="radiogroup" style={{ gap: 8, marginTop: 14 }}>
        {card.options.map((opt, i) => {
          const isRight = answered && i === card.correctIndex;
          const isWrong = answered && i === picked && !isRight;
          const dim = answered && !isRight && !isWrong;
          return (
            <Press
              key={`${i}-${opt}`}
              disabled={answered}
              onPress={() => { tapLight(); setPicked(i); }}
              accessibilityRole="radio"
              accessibilityState={{ selected: picked === i, disabled: answered }}
              accessibilityLabel={`${LETTERS[i]}. ${opt}${isRight ? `, ${t('bonne réponse', 'bon repons')}` : isWrong ? `, ${t('pas juste', 'pa bon')}` : ''}`}
              style={({ pressed }) => ({
                // Single column, square, filled (same answers as the quiz).
                minHeight: 52,
                flexDirection: 'row', alignItems: 'center', gap: 10,
                paddingHorizontal: 16, paddingVertical: 12,
                borderRadius: CORNER,
                backgroundColor: isRight ? rightFill : isWrong ? wrongFill : (pressed ? colors.azureSoft : colors.surface),
              })}
            >
              <View style={{ width: 16, alignItems: 'center' }}>
                <Text style={{ fontFamily: fonts.bold, fontSize: 13, lineHeight: 17, color: colors.faint, opacity: dim ? 0.4 : 1 }}>{LETTERS[i]}</Text>
              </View>
              {/* Dimmed options keep their fill; only the text fades. */}
              <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 20, color: colors.ink, opacity: dim ? 0.4 : 1 }}>{opt}</Text>
              {isRight ? <Icon as={Check} color={colors.successInk} size="sm" />
                : isWrong ? <Icon as={X} color={colors.dangerInk} size="sm" /> : null}
            </Press>
          );
        })}
      </View>
      {answered ? (
        <View accessibilityLiveRegion="polite" style={{ marginTop: 12 }}>
          {/* The verdict line, as in the quiz: 17 semibold, green/red. */}
          <Text style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 22, color: right ? colors.successInk : colors.dangerInk }}>
            {right
              ? t('Juste.', 'Se sa.')
              : t('Pas tout à fait.', 'Pa tout bon.')}
          </Text>
          <View style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' }}>
            <TextLink label={t('Continuer l’exercice', 'Kontinye egzèsis la')} small onPress={onContinue} />
          </View>
        </View>
      ) : null}
    </View>
  );
}
