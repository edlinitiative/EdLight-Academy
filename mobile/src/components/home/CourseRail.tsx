import React from 'react';
import { View, Text } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { Row } from '../bd';
import { useTheme } from '../../theme/theme';
import { courseVideoThumbs } from '../../utils/videoThumb';
import { displayCourseName } from '../../utils/courseName';
import { evidenceLine } from '../journey/home/homeJourney';
import BoardCover, { Bar, boardCropFor, withBoardCover, LIST_THUMB_W, LIST_THUMB_H } from '../courses/BoardCover';
import { railMeta, courseTitleWithoutLevel, type RailCourse } from './homeLayout';
import { CORNER } from '../../theme/theme';
import Icon from '../ui/Icon';

/** The one list thumbnail frame (BoardCover's shared 16:9, 96×54). */
export const THUMB_W = LIST_THUMB_W;
export const THUMB_H = LIST_THUMB_H;

/**
 * "Mes cours" (Boards, web dashboard): one sheet of rows, each the course's
 * hand-picked real board at small size, its name, a thin progress bar and a
 * real lesson count ("12 leçons sur 19"). The bar shows only once work exists:
 * an empty grey bar reads as a failed render.
 */
export default function CourseRail({
  rows, isCreole, onOpenCourse,
}: {
  rows: RailCourse[];
  isCreole: boolean;
  onOpenCourse: (course: any) => void;
}) {
  const { colors, fonts } = useTheme();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  return (
    // A (Ted, 2026-12-28): no separator lines — 16pt between rows, rounded stills.
    <View style={{ gap: 16 }}>
      {rows.map(({ course, summary }) => {
        const name = courseTitleWithoutLevel(displayCourseName(course.name));
        const started = summary.completed > 0;
        const pct = summary.total > 0 ? Math.round((summary.completed / summary.total) * 100) : 0;
        const meta = started
          ? t(`${summary.completed} leçon${summary.completed > 1 ? 's' : ''} sur ${summary.total}`, `${summary.completed} leson sou ${summary.total}`)
          : railMeta(summary, t);
        return (
          <Row
            key={course.id}
            onPress={() => onOpenCourse(course)}
            accessibilityLabel={started ? `${name}. ${evidenceLine(summary, isCreole)}` : `${name}${meta ? `. ${meta}` : ''}`}
            left={(
              // A fixed 16:9 96×54 frame on the surface tone; the still aspect-fills
              // it (centred), so every row's thumbnail has the same shape.
              <View style={{ width: THUMB_W, height: THUMB_H, borderRadius: CORNER, backgroundColor: colors.surface, overflow: 'hidden' }}>
                <BoardCover uris={withBoardCover(course, courseVideoThumbs(course))} crop={boardCropFor(course)} style={{ width: THUMB_W, height: THUMB_H, aspectRatio: undefined }} />
              </View>
            )}
            title={<Text numberOfLines={2} style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.ink }}>{name}</Text>}
            subtitle={(
              <View>
                {started ? <Bar pct={pct} style={{ marginTop: 8 }} /> : null}
                {meta ? (
                  <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: started ? 6 : 2, fontVariant: ['tabular-nums'] }} numberOfLines={1}>
                    {meta}
                  </Text>
                ) : null}
              </View>
            )}
            right={<Icon as={ChevronRight} color={colors.faint} size="md" />}
            style={{ paddingVertical: 0, borderBottomWidth: 0 }}
          />
        );
      })}
    </View>
  );
}

/** Loading twin: three placeholder rows at the same rhythm. */
export function CourseRailSkeleton() {
  const { colors } = useTheme();
  return (
    <View style={{ gap: 16 }}>
      {[0, 1, 2].map((i) => (
        <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: THUMB_W, height: THUMB_H, borderRadius: CORNER, backgroundColor: colors.surface }} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ height: 14, width: '60%', backgroundColor: colors.surface }} />
            <View style={{ height: 10, width: '35%', backgroundColor: colors.surface }} />
          </View>
        </View>
      ))}
    </View>
  );
}
