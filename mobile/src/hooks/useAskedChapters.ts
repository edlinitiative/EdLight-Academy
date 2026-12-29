/**
 * MB2 (1) and (6): the student's exam scope on Home and Mon Bac.
 *
 *   useAskedChapters  the chapters most worth the student's time before the
 *                     exam (utils/monBac rankAskedChapters: coefficient × the
 *                     chapter's share of its subject's questions, official
 *                     papers over "modèle" × need; mastered drop), the ONE
 *                     list behind Home's final week and Mon Bac's "Chapitres
 *                     fréquents"
 *   useExamScope      a predicate: is this chapter / subject part of the
 *                     student's exam (filière subject, exam level)? Home's
 *                     À travailler keeps only those.
 *
 * Both read useMonBacCore (shared react-query caches: no extra download).
 */
import { useCallback, useMemo } from 'react';
import useStore from '../contexts/store';
import { useMonBacCore } from './useMonBac';
import { useCourses } from './useData';
import { chapterInfo } from '../data/questionChapters';
import { chapterIndexOf } from '../utils/skillProgress';
import { normalizeSubject } from '../utils/examUtils';
import { skillInExam } from '../utils/examReadiness';
import { skillState } from '../utils/skills';
import { chapterFrequency, rankAskedChapters, subjectQuestionTotals, subjectQuestionPapers, type ChapterNeed, type RankedChapter } from '../utils/monBac';
import { BAC_MIN } from '../components/courses/auBac';

export type AskedRow = RankedChapter;

export function useAskedChapters(opts: { max?: number; perSubject?: number; enabled?: boolean } = {}): { rows: AskedRow[]; loading: boolean } {
  const { max = 10, perSubject = 3, enabled = true } = opts;
  const isCreole = useStore((s) => s.language) === 'ht';
  const { exam, index, inScope, coefficients, hasCoef, paperCounts, skills, catalogQ } = useMonBacCore();
  const { data: courses } = useCourses();
  const chapterIdx = useMemo(() => chapterIndexOf(courses as any[]), [courses]);
  const rows = useMemo<AskedRow[]>(() => {
    if (!enabled || !index.length) return [];
    const subjects = hasCoef ? Object.keys(coefficients) : Object.keys(paperCounts);
    const bySubject = subjects.map((subject) => ({ subject, rows: chapterFrequency(index, inScope, subject) }));
    const now = Date.now();
    const stateOf = (id: string): ChapterNeed => {
      if (!exam.own) return 'new';
      const rec = (skills as any)?.[id];
      return rec ? skillState(rec, now, id) : 'new';
    };
    return rankAskedChapters({
      bySubject, coefficients, paperCounts, stateOf, subjectTotals: subjectQuestionTotals(index, inScope), subjectPapers: subjectQuestionPapers(index, inScope),
      titleOf: (id) => { const info = chapterInfo(id); return (isCreole && info?.titleHt) || info?.title || chapterIdx[id]?.title || null; },
      min: BAC_MIN, max, perSubject,
    });
  }, [enabled, index, inScope, coefficients, hasCoef, paperCounts, exam.own, skills, isCreole, chapterIdx, max, perSubject]);
  return { rows, loading: enabled && catalogQ.isLoading };
}

/**
 * Is an item (a chapter and / or a subject) part of the student's exam? The
 * subject must be one of the filière's (coefficient > 0) or, without a
 * filière table, one with papers in scope; a chapter must be of the exam's
 * level. Light mode (no own exam) and a catalogue still loading keep
 * everything (never an empty Home because of a slow download).
 */
export function useExamScope(): (item: { chapterId?: string | null; subject?: string | null }) => boolean {
  const { exam, coefficients, hasCoef, paperCounts, index } = useMonBacCore();
  const ready = exam.own && (hasCoef || index.length > 0);
  const levelOk = useMemo(() => skillInExam(exam.kind), [exam.kind]);
  const inScope = useCallback((item: { chapterId?: string | null; subject?: string | null }) => {
    if (!ready) return true;
    const subject = item.subject ? normalizeSubject(String(item.subject)) : '';
    if (subject) {
      const ok = hasCoef ? (coefficients[subject] ?? 0) > 0 : (paperCounts[subject] ?? 0) > 0;
      if (!ok) return false;
    }
    if (item.chapterId && !levelOk(item.chapterId, { chapterId: item.chapterId })) return false;
    return true;
  }, [ready, hasCoef, coefficients, paperCounts, levelOk]);
  return inScope;
}
