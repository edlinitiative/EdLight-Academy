import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { ClipboardList, Flag, ChevronRight, Lock, GraduationCap } from 'lucide-react-native';
import PressableScale from '../../ui/PressableScale';
import { useTheme } from '../../../theme/theme';
import { lessonEvidence } from '../home/homeJourney';
import { evidenceLabel } from '../../../utils/learningJourney';
import { formatMinutes, lessonMinutes, rowState } from '../../courses/courseOutline';
import type { ProgressMap } from '../../../utils/mastery';
import Icon from '../../ui/Icon';

/**
 * The lesson rows of one chapter, shared by the course overview (an expanded
 * chapter) and the lesson page (the chapter list under the quick check).
 *
 * Boards: plain rows on the chapter's grid — the lesson number ("1.2") in a
 * fixed 32pt tabular column under the chapter number, the title (17 regular)
 * on the 32 edge, the duration flush right (17 regular muted). No rules
 * between rows (R6): the 52pt rhythm separates them. Same row
 * geometry on the course page and the lesson page. Current: the number and
 * title bold ink blue, on the same columns as the other rows. Watched = a
 * small ink dot before the duration, amber when the chapter's skill is weak
 * (unwatched lessons carry no dot; status = dot, R10). State is always said
 * in words to screen readers (LJ-04).
 *
 * The chapter test closes the list as a unit-level action, never counted as
 * a lesson: its glyph in the number column, ink blue once open, a lock until.
 * When the chapter has tagged Bac questions, one quiet "Au Bac" row follows
 * (`bac`): the count on the right, a 5–10 question set on tap.
 *
 * Chevrons (R8): every tappable row ends in the same faint chevron (lessons,
 * the open test, Au Bac); the locked test has none, only a spacer so its
 * "Après 1.7" sits on the durations' column.
 */
export default function ChapterOutline({
  lessons, currentId, progress, isCreole, onLessonPress, testReady, onChapterTest, rowHeight = 52, chapterNo, startIndex = 0,
  chapterLength, indent = 0, ruleAbove = false, bleed = 16, bac, weak = false, compact = false,
}: {
  /**
   * P4-R5 (lesson page, owner: "sizes way too big"): titles 15, numbers and
   * durations 13, 48pt rows — the handoff's compact list.
   */
  compact?: boolean;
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
   * Kept for callers; no rules since R6 (spacing separates the rows).
   */
  ruleAbove?: boolean;
  /** The page margin the list sits in: the current row's tint reaches past it to the screen edge. */
  bleed?: number;
  /** Tagged Bac questions of this chapter (components/courses/auBac); hidden when absent. */
  bac?: { count: number; onPress: () => void; busy?: boolean } | null;
  /** The chapter's skill is weak (skill model): amber dots on its lessons. */
  weak?: boolean;
}) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const minHeight = compact ? 48 : Math.max(44, rowHeight);
  // Type steps: body (title) and meta (number, duration, notes).
  const TITLE = compact ? { fontSize: 15, lineHeight: 21 } : { fontSize: 17, lineHeight: 22 };
  const META = compact ? { fontSize: 13, lineHeight: 18 } : { fontSize: 15, lineHeight: 20 };
  const chevronSize = compact ? 'sm' as const : 'md' as const;
  const numCol = { width: 32, justifyContent: 'center' as const, minHeight };
  const body = {
    flex: 1, minWidth: 0, minHeight, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 10,
    paddingVertical: 8,
  };

  // The lesson after which the test opens: "Après 1.7".
  const total = chapterLength ?? startIndex + lessons.length;
  const lastNo = total > 0 ? (chapterNo != null ? `${chapterNo}.${total}` : `${total}`) : null;

  return (
    <View style={indent ? { paddingLeft: indent } : null}>
      {lessons.map((lesson: any, i: number) => {
        const state = rowState(lesson.id, currentId, progress);
        const ev = lessonEvidence(lesson.id, progress);
        // Direction A (2026-12-28): no tinted band; current = the number and title in bold ink blue.
        const current = state === 'current';
        const dur = formatMinutes(lessonMinutes(lesson));
        const words = [
          current ? t('Leçon actuelle', 'Leson kounye a') : null,
          ev ? evidenceLabel(ev, isCreole) : t('À faire', 'Pou fè'),
          weak ? t('Chapitre à travailler', 'Chapit pou travay') : null,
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
            <View style={numCol}>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={{ fontFamily: current ? fonts.bold : fonts.regular, ...META, color: current ? colors.azure : colors.muted, fontVariant: ['tabular-nums'] }}>{num}</Text>
            </View>
            <View style={body}>
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text numberOfLines={2} style={{ fontFamily: current ? fonts.heading : fonts.regular, ...TITLE, letterSpacing: current && !compact ? -0.2 : 0, color: current ? colors.azure : colors.ink }}>
                  {lesson.title}
                </Text>
                {sub ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, marginTop: 1 }}>{sub}</Text> : null}
              </View>
              {state === 'done' ? (
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: weak ? colors.warn : colors.azure }} />
              ) : null}
              {lesson.type && lesson.type !== 'video' && state !== 'done' ? <Icon as={ClipboardList} color={colors.muted} size="sm" /> : null}
              {dur ? (
                <Text style={{ fontFamily: fonts.regular, ...META, color: colors.muted, fontVariant: ['tabular-nums'] }}>{dur}</Text>
              ) : null}
              <Icon as={ChevronRight} color={colors.faint} size={chevronSize} />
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
            ? <Icon as={Flag} color={colors.azure} size="sm" />
            : <Icon as={Lock} color={colors.faint} size="sm" />}
        </View>
        <View style={body}>
          {/* Locked: the label stays ink (legible); only the lock is grey. */}
          <Text style={{ flex: 1, fontFamily: testReady ? fonts.bold : fonts.regular, ...TITLE, color: testReady ? colors.azure : colors.ink }}>
            {t('Test du chapitre', 'Tès chapit la')}
          </Text>
          {testReady ? <Icon as={ChevronRight} color={colors.faint} size={chevronSize} /> : lastNo ? (
            <Text style={{ fontFamily: fonts.regular, ...META, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {t(`Après ${lastNo}`, `Apre ${lastNo}`)}
            </Text>
          ) : null}
          {/* Locked: no chevron (not tappable), but the same right column so
              "Après 1.7" lines up with the durations above it. */}
          {!testReady ? <View style={{ width: compact ? 16 : 18 }} /> : null}
        </View>
      </PressableScale>

      {bac && bac.count > 0 ? (
        <PressableScale
          onPress={bac.busy ? undefined : bac.onPress}
          pressedScale={0.99}
          accessibilityRole="button"
          accessibilityState={{ busy: !!bac.busy }}
          accessibilityLabel={t(`Au Bac, ${bac.count} questions. S’entraîner sur 10`, `Nan Bak, ${bac.count} kesyon. Antrene w sou 10`)}
          style={{ flexDirection: 'row', alignItems: 'stretch' }}
        >
          <View style={numCol}>
            <Icon as={GraduationCap} color={colors.muted} size="sm" />
          </View>
          <View style={body}>
            <Text style={{ flex: 1, fontFamily: fonts.regular, ...TITLE, color: colors.ink }}>
              {t('Au Bac', 'Nan Bak')}
            </Text>
            {bac.busy ? <ActivityIndicator size="small" color={colors.muted} /> : (
              <Text style={{ fontFamily: fonts.regular, ...META, color: colors.muted, fontVariant: ['tabular-nums'] }}>
                {t(`${bac.count} questions`, `${bac.count} kesyon`)}
              </Text>
            )}
            <Icon as={ChevronRight} color={colors.faint} size={chevronSize} />
          </View>
        </PressableScale>
      ) : null}
    </View>
  );
}
