import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { Check, ClipboardList, Flag, ChevronRight, Lock } from 'lucide-react-native';
import PressableScale from '../../ui/PressableScale';
import { useTheme } from '../../../theme/theme';
import { lessonEvidence } from '../home/homeJourney';
import { evidenceLabel } from '../../../utils/learningJourney';
import { formatMinutes, lessonMinutes, rowState } from '../../courses/courseOutline';
import type { ProgressMap } from '../../../utils/mastery';

/**
 * The lesson rows of one chapter, shared by the course overview (an expanded
 * chapter) and the lesson page (the chapter list under the quick check).
 *
 * Boards: plain rows on the chapter's grid — the lesson number ("1.2") in a
 * fixed 32pt tabular column under the chapter number, the title (17 regular)
 * on the 32 edge, the duration flush right (17 regular muted). One hairline
 * (StyleSheet.hairlineWidth) inset at 32 for every row, 52pt rhythm. Same row
 * geometry on the course page and the lesson page. Current (r11): ONE
 * treatment on both pages — the number, title and duration stay on exactly
 * the other rows' columns; a colors.surface tint bleeds behind the row to the
 * screen edges (`bleed`), with full-width hairlines above and below it; the
 * number and title bold ink blue. Done = a muted check
 * before the duration (green is for right/wrong only). State is always said
 * in words to screen readers (LJ-04).
 *
 * The chapter test closes the list as a unit-level action, never counted as
 * a lesson: its glyph in the number column, ink blue once open, a lock until.
 */
export default function ChapterOutline({
  lessons, currentId, progress, isCreole, onLessonPress, testReady, onChapterTest, rowHeight = 52, chapterNo, startIndex = 0,
  chapterLength, indent = 0, ruleAbove = false, bleed = 16,
}: {
  lessons: any[];
  currentId: string | null;
  progress: ProgressMap;
  isCreole: boolean;
  onLessonPress: (lesson: any) => void;
  testReady: boolean;
  onChapterTest: () => void;
  rowHeight?: number;
  /** 1-based chapter number: rows read "1.2 Title". */
  chapterNo?: number;
  /** 0-based index of lessons[0] in its chapter, when a window of the chapter is shown. */
  startIndex?: number;
  /** Lessons in the whole chapter (when a window is shown); the locked test says "Après 1.7". */
  chapterLength?: number;
  /** Left indent of every row: the overview puts the lesson rows on the chapter title's column (32). */
  indent?: number;
  /** Kept for callers; since r10 both pages mark the current lesson the same way. */
  mark?: 'band' | 'next';
  /**
   * r10 (lesson page): a full-width 1pt rule under the section header, like
   * every other header's list; the first row then drops its own inset rule.
   */
  ruleAbove?: boolean;
  /** The page margin the list sits in: the current row's tint reaches past it to the screen edge. */
  bleed?: number;
}) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const minHeight = Math.max(44, rowHeight);
  const numCol = { width: 32, justifyContent: 'center' as const, minHeight };
  const body = {
    flex: 1, minWidth: 0, minHeight, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10,
    paddingVertical: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border,
  };

  // The lesson after which the test opens: "Après 1.7".
  const total = chapterLength ?? startIndex + lessons.length;
  const lastIsBand = lessons.length > 0
    && rowState(lessons[lessons.length - 1].id, currentId, progress) === 'current';
  const lastNo = total > 0 ? (chapterNo != null ? `${chapterNo}.${total}` : `${total}`) : null;

  return (
    <View style={[indent ? { paddingLeft: indent } : null, ruleAbove ? { borderTopWidth: 1, borderTopColor: colors.border } : null]}>
      {lessons.map((lesson: any, i: number) => {
        const state = rowState(lesson.id, currentId, progress);
        const ev = lessonEvidence(lesson.id, progress);
        const current = state === 'current';
        const band = current;
        // The row right under the tint drops its hairline (no rule touching
        // the tint's lower edge).
        const afterBand = i > 0 && rowState(lessons[i - 1].id, currentId, progress) === 'current';
        const dur = formatMinutes(lessonMinutes(lesson));
        const words = [
          current ? t('Leçon actuelle', 'Leson kounye a') : null,
          ev ? evidenceLabel(ev, isCreole) : t('À faire', 'Pou fè'),
        ].filter(Boolean).join(', ');
        // A practised/mastered lesson says so under its title; "Terminée" is the check.
        const sub = !current && ev && ev !== 'completed' && ev !== 'opened' ? evidenceLabel(ev, isCreole) : null;
        const num = chapterNo != null ? `${chapterNo}.${startIndex + i + 1}` : `${startIndex + i + 1}`;
        return (
          <PressableScale
            key={lesson.id}
            onPress={() => onLessonPress(lesson)}
            pressedScale={0.99}
            haptic={false}
            accessibilityRole="button"
            accessibilityState={{ selected: current }}
            accessibilityLabel={`${lesson.title}. ${words}${dur ? `, ${dur}` : ''}`}
            style={{ flexDirection: 'row', alignItems: 'stretch' }}
          >
            {band ? (
              // r11: the tint sits BEHIND the row and bleeds to the screen
              // edges (the row keeps its columns), hairlines above and below
              // at full width. Under a ruleAbove header it covers that rule.
              <View
                pointerEvents="none"
                style={{
                  position: 'absolute', top: ruleAbove && i === 0 ? -1 : 0, bottom: 0,
                  left: -(bleed + indent), right: -bleed,
                  backgroundColor: colors.surface,
                  borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border,
                }}
              />
            ) : null}
            <View style={numCol}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: current ? fonts.bold : fonts.regular, fontSize: 15, lineHeight: 20, color: current ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>{num}</Text>
            </View>
            <View style={band || afterBand || (ruleAbove && i === 0) ? { ...body, borderTopWidth: 0 } : body}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ fontFamily: band ? fonts.bold : fonts.regular, fontSize: 17, lineHeight: 22, color: band ? colors.azureInk : colors.ink }}>
                  {lesson.title}
                </Text>
                {sub ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              {state === 'done' ? <Check color={colors.muted} size={16} strokeWidth={2} /> : null}
              {lesson.type && lesson.type !== 'video' && state !== 'done' ? <ClipboardList color={colors.muted} size={15} strokeWidth={2} /> : null}
              {dur ? (
                <Text style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: colors.muted, fontVariant: ['tabular-nums'] }}>{dur}</Text>
              ) : null}
            </View>
          </PressableScale>
        );
      })}

      <PressableScale
        onPress={testReady ? onChapterTest : undefined}
        disabled={!testReady}
        disabledOpacity={1}
        pressedScale={0.99}
        accessibilityRole="button"
        accessibilityState={{ disabled: !testReady }}
        accessibilityLabel={testReady
          ? t('Test du chapitre', 'Tès chapit la')
          : `${t('Test du chapitre', 'Tès chapit la')}. ${t('Verrouillé', 'Fèmen')}${lastNo ? `, ${t(`après ${lastNo}`, `apre ${lastNo}`)}` : ''}`}
        style={{ flexDirection: 'row', alignItems: 'stretch' }}
      >
        <View style={numCol}>
          {testReady
            ? <Flag color={colors.azure} size={16} strokeWidth={2} />
            : <Lock color={colors.faint} size={16} strokeWidth={2} />}
        </View>
        <View style={lastIsBand ? { ...body, borderTopWidth: 0 } : body}>
          {/* Locked: the label stays ink (legible); only the lock is grey. */}
          <Text style={{ flex: 1, fontFamily: testReady ? fonts.bold : fonts.regular, fontSize: 17, lineHeight: 22, color: testReady ? colors.azure : colors.ink }}>
            {t('Test du chapitre', 'Tès chapit la')}
          </Text>
          {testReady ? <ChevronRight color={colors.faint} size={18} /> : lastNo ? (
            <Text style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {t(`Après ${lastNo}`, `Apre ${lastNo}`)}
            </Text>
          ) : null}
        </View>
      </PressableScale>
    </View>
  );
}
