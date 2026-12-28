import React from 'react';
import { View } from 'react-native';
import BoardHero from './BoardHero';
import { courseVideoThumbs } from '../../utils/videoThumb';
import { courseCoverFor } from '../../utils/courseCovers';
import { displayCourseName } from '../../utils/courseName';
import { boardCropFor, withBoardCover } from '../courses/BoardCover';
import type { RailCourse } from './homeLayout';

/**
 * Home's continue hero when the next step has no lesson board of its own (an
 * exam in progress, a review, a guest): the course the student is in — its
 * real chalkboard still edge to edge, the name, "8/18 leçons" and the ring.
 * Direction A (Ted, 2026-12-28: Home must read rich at first glance).
 */
export default function CourseHero({ row, isCreole, onOpen }: { row: RailCourse; isCreole: boolean; onOpen: () => void }) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { course, summary } = row;
  const name = displayCourseName(course.name);
  const started = summary.completed > 0;
  const pct = summary.total > 0 ? Math.round((summary.completed / summary.total) * 100) : 0;
  const unit = summary.total > 1 ? t('leçons', 'leson') : t('leçon', 'leson');
  const sub = summary.total > 0 ? (started ? `${summary.completed}/${summary.total} ${unit}` : `${summary.total} ${unit}`) : '';
  const cover = courseCoverFor(course);
  const uris = withBoardCover(course, [...(cover ? [cover] : []), ...courseVideoThumbs(course).filter((u) => u !== cover)]);
  return (
    <View style={{ marginHorizontal: 20 }}>
      <BoardHero
        uris={uris}
        crop={boardCropFor(course)}
        title={name}
        meta={sub || null}
        pct={started ? pct : null}
        onPress={onOpen}
        accessibilityLabel={`${started ? t('Continuer', 'Kontinye') : t('Commencer', 'Kòmanse')}. ${name}. ${sub}`}
      />
    </View>
  );
}
