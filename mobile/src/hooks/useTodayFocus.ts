/**
 * MB4 (2) "one today": the day's ONE focus (utils/todayFocus), from the set
 * actually built (else the plan's targets). Home's "Aujourd'hui" tag
 * (isTodayChapter), Mon Bac's today line and Home's hero meta use `label`.
 *
 *   const today = useToday(cal);
 *   const focus = useTodayFocus(today.today, cal.todayItem?.kind === 'practice' ? cal.todayItem.subject ?? null : null);
 *
 * Replaces useDailyMix(lead) on those screens (it calls it).
 */
import { useMemo } from 'react';
import useStore from '../contexts/store';
import { subjectDisplayName } from '../utils/examUtils';
import { isDiagnosticDay, useDiagnosticSummary } from '../utils/diagnosticSummary';
import { chapterInfo } from '../data/questionChapters';
import { resolveTodayFocus, type TodayFocus } from '../utils/todayFocus';
import type { Today } from '../utils/today';
import { useDailyMix } from './useDailyMix';

export type { TodayFocus } from '../utils/todayFocus';
export { isTodayChapter } from '../utils/todayFocus';

export function useTodayFocus(today: Today | null | undefined, lead: string | null | undefined): TodayFocus {
  const ht = useStore((s) => s.language) === 'ht';
  const mix = useDailyMix(lead);
  const { summary } = useDiagnosticSummary();
  return useMemo(() => {
    const t = (fr: string, h: string) => (ht ? h : fr);
    const titleOf = (id: string) => { const info = chapterInfo(id); return (ht && info?.titleHt) || info?.title || null; };
    const w = summary && isDiagnosticDay(summary) ? (summary.weakest?.[0] ?? summary.verify?.[0] ?? null) : null;
    const diagnosticTarget = w ? { chapterId: w.chapterId ?? null, subject: w.subject ?? null, title: (w.chapterId ? titleOf(w.chapterId) : null) || w.label || null } : null;
    return resolveTodayFocus({
      today,
      mix: { lead: lead ?? null, subjects: mix.subjects, chapterIds: mix.chapterIds, built: mix.built },
      diagnosticTarget, titleOf, t, nameOf: subjectDisplayName,
    });
  }, [today, lead, mix.subjects, mix.chapterIds, mix.built, summary, ht]);
}
