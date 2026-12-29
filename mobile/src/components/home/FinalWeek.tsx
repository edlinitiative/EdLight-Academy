/**
 * Home's final-week block (homeMoment 'final-week', Ted 2026-12-29): the
 * countdown + the chapters most worth the student's time, from Mon Bac's own
 * data (hooks/useAskedChapters, the ranking Mon Bac's sheet uses too). Mounted only in
 * the final week, so the rest of the year pays nothing for it.
 */
import React from 'react';
import { useMonBacCore } from '../../hooks/useMonBac';
import { useAskedChapters } from '../../hooks/useAskedChapters';
import { subjectDisplayName } from '../../utils/examUtils';
import { FinalWeekBlock } from './HomeSections';

type T = (fr: string, ht: string) => string;

export default function FinalWeek({ daysLeft, busyKey, onOpen, t }: {
  daysLeft: number;
  busyKey?: string | null;
  /** Opens 5 questions on the chapter (DashboardScreen's openWeak). */
  onOpen: (row: { chapterId: string; subject: string; title: string }) => void;
  t: T;
}) {
  // MB2 (1): the same ranking as Mon Bac's "Chapitres fréquents" (coefficient
  // × share × the student's need, mastered dropped), top 3.
  const { exam } = useMonBacCore();
  const { rows: asked } = useAskedChapters({ max: 3 });
  const rows = React.useMemo(() => (exam.own ? asked : [])
    .map((c) => ({ ...c, subject: subjectDisplayName(c.displaySubject), rawSubject: c.subject })), [exam.own, asked]);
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
