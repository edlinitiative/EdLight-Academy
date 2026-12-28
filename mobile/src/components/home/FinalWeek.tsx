/**
 * Home's final-week block (homeMoment 'final-week', Ted 2026-12-29): the
 * countdown + the chapters the student's exam asks most, from Mon Bac's own
 * data (useMonBacCore's scope + monBac.chapterFrequency). Mounted only in
 * the final week, so the rest of the year pays nothing for it.
 */
import React from 'react';
import { useMonBacCore } from '../../hooks/useMonBac';
import { useCourses } from '../../hooks/useData';
import useStore from '../../contexts/store';
import { chapterFrequency } from '../../utils/monBac';
import { chapterInfo } from '../../data/questionChapters';
import { chapterIndexOf } from '../../utils/skillProgress';
import { subjectDisplayName } from '../../utils/examUtils';
import { BAC_MIN } from '../courses/auBac';
import { mostAskedChapters } from '../../utils/homeDay';
import { FinalWeekBlock } from './HomeSections';

type T = (fr: string, ht: string) => string;

export default function FinalWeek({ daysLeft, busyKey, onOpen, t }: {
  daysLeft: number;
  busyKey?: string | null;
  /** Opens 5 questions on the chapter (DashboardScreen's openWeak). */
  onOpen: (row: { chapterId: string; subject: string; title: string }) => void;
  t: T;
}) {
  const isCreole = useStore((s) => s.language) === 'ht';
  const { exam, index, inScope, coefficients, hasCoef, paperCounts } = useMonBacCore();
  const { data: courses } = useCourses();
  const chapterIdx = React.useMemo(() => chapterIndexOf(courses as any[]), [courses]);
  const rows = React.useMemo(() => {
    if (!exam.own || !index.length) return [];
    const subjects = hasCoef ? Object.keys(coefficients) : Object.keys(paperCounts);
    const bySubject = subjects.map((subject) => ({ subject, rows: chapterFrequency(index, inScope, subject) }));
    return mostAskedChapters(
      bySubject,
      (id) => { const info = chapterInfo(id); return (isCreole && info?.titleHt) || info?.title || chapterIdx[id]?.title || null; },
      { min: BAC_MIN, max: 3 },
    ).map((c) => ({ ...c, subject: subjectDisplayName(c.subject), rawSubject: c.subject }));
  }, [exam.own, index, inScope, coefficients, hasCoef, paperCounts, isCreole, chapterIdx]);
  const examName = exam.kind === 'bac' ? 'Bac' : exam.kind === '9e' ? t('9e AF', '9yèm AF') : t('concours', 'konkou');
  return (
    <FinalWeekBlock
      examName={examName}
      daysLeft={daysLeft}
      rows={rows}
      busyKey={busyKey}
      onOpen={(r) => {
        const row = rows.find((x) => x.chapterId === r.chapterId);
        onOpen({ chapterId: r.chapterId, subject: row?.rawSubject ?? r.subject, title: r.title });
      }}
      t={t}
    />
  );
}
