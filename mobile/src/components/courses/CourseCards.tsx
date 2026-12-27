/**
 * The Cours tab's pieces (Boards, web /courses):
 *
 *  - CourseTile       a course in the two-up grid: its hand-picked board
 *                     (sharp, the level tab when asked), the name in bold
 *                     and a real lesson count; a thin bar once started.
 *  - CourseResultRow  a search result: one row of the sheet, small board,
 *                     name, level and count, chevron.
 *
 * No cards, no shadows, no pills: the boards carry the page.
 */
import React from 'react';
import { View, Text, Pressable, type DimensionValue } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Row } from '../bd';
import { useTheme } from '../../theme/theme';
import { courseVideoThumbs } from '../../utils/videoThumb';
import { displayCourseName } from '../../utils/courseName';
import BoardCover, { Bar, boardCropFor, withBoardCover } from './BoardCover';

export function CourseTile({ course, levelLabel, showLevel, lessons, done, isCreole, mine, onPress, width }: {
  course: any;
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
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${showLevel ? `${levelLabel}, ` : ''}${meta}`}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.85 : 1 })}
    >
      <BoardCover uris={uris} level={showLevel ? levelLabel : null} crop={boardCropFor(course)} />
      {done > 0 ? <Bar pct={pct} style={{ marginTop: 8 }} /> : null}
      <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink, marginTop: done > 0 ? 8 : 10 }}>
        {name}
      </Text>
      <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }}>
        {meta}
      </Text>
    </Pressable>
  );
}

export function CourseResultRow({ course, levelLabel, lessons, isCreole, onPress }: {
  course: any; levelLabel: string; lessons: number; isCreole: boolean; onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  const name = displayCourseName(course.name);
  const uris = React.useMemo(() => withBoardCover(course, courseVideoThumbs(course)), [course]);
  const meta = `${levelLabel}, ${lessons} ${isCreole ? 'leson' : 'leçons'}`;
  return (
    <Row
      onPress={onPress}
      accessibilityLabel={`${name}. ${meta}`}
      left={<View style={{ width: 96 }}><BoardCover uris={uris} crop={boardCropFor(course)} /></View>}
      title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink }}>{name}</Text>}
      subtitle={meta}
      right={<ChevronRight color={colors.faint} size={18} />}
      style={{ paddingVertical: 12 }}
    />
  );
}
