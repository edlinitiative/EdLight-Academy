/**
 * The Cours tab's pieces (Boards, web /courses):
 *
 *  - CourseTile       a course in the two-up grid: its hand-picked board
 *                     (sharp, on a surface backing), the name in bold
 *                     and a real lesson count; a thin bar once started.
 *  - CourseListRow    a course as a full-width row (a class with ≤ 2
 *                     courses): 96×54 board, name, count, chevron.
 *  - CourseResultRow  a search result: one row of the sheet, small board,
 *                     name, level and count, chevron.
 *
 * No cards, no shadows, no pills: the boards carry the page.
 */
import React from 'react';
import { View, Text, type DimensionValue } from 'react-native';
import { ChevronRight, BookOpen } from 'lucide-react-native';
import { Row, Press } from '../bd';
import { useTheme } from '../../theme/theme';
import { courseVideoThumbs } from '../../utils/videoThumb';
import { displayCourseName } from '../../utils/courseName';
import BoardCover, { Bar, boardCropFor, withBoardCover, LIST_THUMB_W, LIST_THUMB_H } from './BoardCover';

export function CourseTile({ course, levelLabel, showLevel, lessons, done, isCreole, mine, onPress, width, title }: {
  course: any;
  /** Shown instead of the course name (the class grid drops the level the tab already says). */
  title?: string;
  levelLabel: string;
  /** Print the level tab on the board (other levels); the class grid omits it. */
  showLevel: boolean;
  lessons: number;
  /** Lessons with completion evidence; 0 hides the bar. */
  done: number;
  isCreole: boolean;
  mine?: boolean;
  onPress: () => void;
  width: DimensionValue;
}) {
  const { colors, fonts } = useTheme();
  const name = displayCourseName(course.name);
  const uris = React.useMemo(() => withBoardCover(course, courseVideoThumbs(course)), [course]);
  const unit = isCreole ? 'leson' : (lessons > 1 ? 'leçons' : 'leçon');
  const meta = done > 0
    ? (isCreole ? `${done} leson sou ${lessons}` : `${done} ${done > 1 ? 'leçons' : 'leçon'} sur ${lessons}`)
    : mine ? (isCreole ? 'Klas mwen' : 'Ma classe') : `${lessons} ${unit}`;
  const pct = lessons > 0 ? Math.round((done / lessons) * 100) : 0;
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${showLevel ? `${levelLabel}, ` : ''}${meta}`}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.85 : 1 })}
    >
      <BoardCover uris={uris} level={showLevel ? levelLabel : null} crop={boardCropFor(course)} />
      {done > 0 ? <Bar pct={pct} style={{ marginTop: 8 }} /> : null}
      <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink, marginTop: done > 0 ? 8 : 10 }}>
        {title ?? name}
      </Text>
      {/* r12: the lesson count carries the one meta micro icon. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
        {mine && done === 0 ? null : <BookOpen size={15} color={colors.muted} strokeWidth={2} />}
        <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, fontVariant: ['tabular-nums'] }}>
          {meta}
        </Text>
      </View>
    </Press>
  );
}

/** The one list thumbnail: the shared 16:9 96×54 frame, the still filling it. */
function ListThumb({ course }: { course: any }) {
  const { colors } = useTheme();
  const uris = React.useMemo(() => withBoardCover(course, courseVideoThumbs(course)), [course]);
  return (
    <View style={{ width: LIST_THUMB_W, height: LIST_THUMB_H, backgroundColor: colors.surface, overflow: 'hidden' }}>
      <BoardCover uris={uris} crop={boardCropFor(course)} style={{ width: LIST_THUMB_W, height: LIST_THUMB_H, aspectRatio: undefined }} />
    </View>
  );
}

export function CourseListRow({ course, title, lessons, done, isCreole, onPress }: {
  course: any; title?: string; lessons: number; done: number; isCreole: boolean; onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  const name = displayCourseName(course.name);
  const unit = isCreole ? 'leson' : (lessons > 1 ? 'leçons' : 'leçon');
  const meta = done > 0
    ? (isCreole ? `${done} leson sou ${lessons}` : `${done} ${done > 1 ? 'leçons' : 'leçon'} sur ${lessons}`)
    : `${lessons} ${unit}`;
  const pct = lessons > 0 ? Math.round((done / lessons) * 100) : 0;
  return (
    <Row
      onPress={onPress}
      accessibilityLabel={`${name}. ${meta}`}
      left={<ListThumb course={course} />}
      title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink }}>{title ?? name}</Text>}
      subtitle={(
        <View>
          {done > 0 ? <Bar pct={pct} style={{ marginTop: 8 }} /> : null}
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: done > 0 ? 6 : 2 }}>
            <BookOpen size={15} color={colors.muted} strokeWidth={2} />
            <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              {meta}
            </Text>
          </View>
        </View>
      )}
      right={<ChevronRight color={colors.faint} size={18} />}
      style={{ paddingVertical: 12 }}
    />
  );
}

export function CourseResultRow({ course, levelLabel, lessons, isCreole, onPress }: {
  course: any; levelLabel: string; lessons: number; isCreole: boolean; onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  const name = displayCourseName(course.name);
  const meta = `${levelLabel} · ${lessons} ${isCreole ? 'leson' : (lessons > 1 ? 'leçons' : 'leçon')}`;
  return (
    <Row
      onPress={onPress}
      accessibilityLabel={`${name}. ${meta}`}
      left={<ListThumb course={course} />}
      title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink }}>{name}</Text>}
      subtitle={meta}
      right={<ChevronRight color={colors.faint} size={18} />}
      style={{ paddingVertical: 12 }}
    />
  );
}
