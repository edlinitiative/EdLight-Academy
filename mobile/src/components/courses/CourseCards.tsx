/**
 * The Cours tab's pieces (Boards, web /courses):
 *
 *  - CourseTile       a course in the two-up grid: its hand-picked board in
 *                     the one LessonStill frame, the name in bold and a real
 *                     lesson count ("12/33 leçons" once started, no bar).
 *  - CourseListRow    a course as a full-width row (a class with ≤ 2
 *                     courses): 96×54 board, name, count, chevron.
 *  - CourseResultRow  a search result: small board, name, level and
 *                     count, chevron; no rules.
 *
 * No cards, no shadows, no pills: the boards carry the page.
 */
import React from 'react';
import { View, Text, type DimensionValue } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Row, Press, metaLine } from '../bd';
import { useTheme } from '../../theme/theme';
import { displayCourseName } from '../../utils/courseName';
import { useSubjectLikeAccent } from '../ui/SubjectIcon';
import { courseStills } from './coursData';
import { Bar, boardCropFor } from './BoardCover';
import LessonStill, { LESSON_STILL_SIZES } from '../ui/LessonStill';
import Icon from '../ui/Icon';

export function CourseTile({ course, levelLabel, showLevel, lessons, done, isCreole, mine, onPress, width, title, status }: {
  course: any;
  /** A StatusTag (or any node) shown instead of the plain meta line. */
  status?: React.ReactNode;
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
  const uris = React.useMemo(() => courseStills(course), [course]);
  const unit = isCreole ? 'leson' : (lessons > 1 ? 'leçons' : 'leçon');
  const meta = done > 0
    ? (isCreole ? `${done} leson sou ${lessons}` : `${done} ${done > 1 ? 'leçons' : 'leçon'} sur ${lessons}`)
    : mine ? (isCreole ? 'Klas mwen' : 'Ma classe') : `${lessons} ${unit}`;
  return (
    <Press
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${name}. ${showLevel ? `${levelLabel}, ` : ''}${meta}`}
      style={({ pressed }) => ({ width, opacity: pressed ? 0.85 : 1 })}
    >
      {/* R3: the one LessonStill frame (2-up card size when no width is
          given). No progress underline: "12/33 leçons" in the meta says it,
          and every card's title sits on the same baseline. */}
      <LessonStill uris={uris} width={typeof width === 'number' ? width : LESSON_STILL_SIZES.card.width} subject={course}
        crop={boardCropFor(course)} />
      {showLevel ? (
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: colors.muted, marginTop: 8 }}>{levelLabel}</Text>
      ) : null}
      <Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink, marginTop: showLevel ? 0 : 10 }}>
        {title ?? name}
      </Text>
      {status ? <View style={{ marginTop: 2 }}>{status}</View> : <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2, fontVariant: ['tabular-nums'] }}>
        {done > 0 ? (
          <>
            <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{`${done}/${lessons}`}</Text>
            {` ${unit}`}
          </>
        ) : meta}
      </Text>}
    </Press>
  );
}

/** The one list thumbnail: the shared LessonStill row frame (96 × 54). */
function ListThumb({ course }: { course: any }) {
  const uris = React.useMemo(() => courseStills(course), [course]);
  return <LessonStill size="row" uris={uris} subject={course} crop={boardCropFor(course)} />;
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
  const accent = useSubjectLikeAccent(course);
  return (
    <Row
      onPress={onPress}
      accessibilityLabel={`${name}. ${meta}`}
      left={<ListThumb course={course} />}
      title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 17, lineHeight: 21, color: colors.ink }}>{title ?? name}</Text>}
      subtitle={(
        <View>
          {done > 0 ? <Bar pct={pct} color={accent} style={{ marginTop: 8 }} /> : null}
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 19, color: colors.muted, marginTop: done > 0 ? 6 : 2, fontVariant: ['tabular-nums'] }}>
            {meta}
          </Text>
        </View>
      )}
      right={<Icon as={ChevronRight} color={colors.faint} size="md" />}
      style={{ paddingVertical: 12 }}
    />
  );
}

export function CourseResultRow({ course, levelLabel, lessons, isCreole, onPress }: {
  course: any; levelLabel: string; lessons: number; isCreole: boolean; onPress: () => void;
}) {
  const { colors, fonts } = useTheme();
  const name = displayCourseName(course.name);
  const meta = metaLine(levelLabel, `${lessons} ${isCreole ? 'leson' : (lessons > 1 ? 'leçons' : 'leçon')}`);
  return (
    <Row
      onPress={onPress}
      accessibilityLabel={`${name}. ${meta}`}
      left={<ListThumb course={course} />}
      title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink }}>{name}</Text>}
      subtitle={meta}
      right={<Icon as={ChevronRight} color={colors.faint} size="md" />}
      // R6: search results sit on the Cours root: no per-row rule.
      style={{ paddingVertical: 12, borderBottomWidth: 0 }}
    />
  );
}
