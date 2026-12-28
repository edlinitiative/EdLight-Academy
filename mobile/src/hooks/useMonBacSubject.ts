/**
 * The subject page of Mon Bac (SPEC §5, screens/SubjectReadinessScreen), for
 * every subject in scope, measured or not:
 *
 *   coef         the filière's coefficient (Bac with a filière), else null
 *   papers       this subject's listed papers in scope, newest first
 *   chapterFreq  "Au Bac" / "Au 9e AF" / "Au concours": chapters by how many
 *                practisable questions the scope's papers ask, titled only,
 *                ≥ BAC_MIN questions, top 6 (no invented frequency %); MB4:
 *                weak / to-refresh chapters first (all of them), each with
 *                its one number ("0/3 justes") and "21 questions au Bac"
 *   weakChapters chapters À travailler / À rafraîchir (skill model), max 5
 *   attempts     the scored papers behind the subject, newest first
 *   note20       ≈ n/20 in estimate mode with ≥ 20 questions, else null (MB2)
 *   mark         MB2: what the page leads with ("≈ 12 /20", "≈ 62 %", null), utils/monBac subjectMark
 *   pct          the readiness %, null when unmeasured
 *   series/trend the subject's readiness history and its 30-day change
 */
import { useMemo } from 'react';
import useStore from '../contexts/store';
import { normalizeSubject } from '../utils/examUtils';
import { subjectAttempts, skillInExam, type SubjectAttempt } from '../utils/examReadiness';
import { buildReadinessHistory, trendOver, type HistoryPoint } from '../utils/examReadinessHistory';
import {
  chapterFrequency, entryYear, subjectNote20, subjectMark, paperKindOf, paperSessionOf, chapterTitleClean,
  chapterRight, chapterRightLabel, askedLabel, type MyExam, type StandingMode, type SubjectMark,
} from '../utils/monBac';
import { skillState, type SkillState } from '../utils/skills';
import { chapterInfo } from '../data/questionChapters';
import { chapterIndexOf, chapterRows, type ChapterRow } from '../utils/skillProgress';
import { BAC_MIN } from '../components/courses/auBac';
import { useCourses } from './useData';
import { useMonBacCore } from './useMonBac';

/** Chapters shown under "Au Bac". */
export const CHAPTER_FREQ_MAX = 6;
/** Rows under "À travailler". */
export const WEAK_CHAPTERS_MAX = 5;

export type MonBacSubjectPaper = {
  examId: string; title: string; year: number | null; minutes: number | null; points: number | null;
  /** MB2 (8): "Officiel" vs "Modèle", and the paper's own name ("Turing") so two 2025 rows never look alike. */
  kind: 'officiel' | 'modele'; name: string | null;
  /** MB4 (6): the session month ("Juillet", "Décembre") from the title / `session`, null when unknown. */
  session: string | null;
};
export type MonBacChapterFreq = {
  chapterId: string; title: string; questions: number; papers: number; lastYear: number | null;
  /** MB2 (8): the student's state on the chapter (skill model); null never practised. */
  state: SkillState | null;
  /** MB4 (5): the chapter's ONE number, the student's own answers ("0/3 justes"); null never answered. */
  right: { correct: number; total: number } | null;
  rightLabel: string | null;
  /** MB4 (5): the frequency as meta, "21 questions au Bac". */
  askedLabel: string;
};
export type MonBacAttempt = SubjectAttempt & { note20: number | null };

export type MonBacSubject = {
  exam: MyExam;
  mode: StandingMode;
  loading: boolean;
  coef: number | null;
  papers: MonBacSubjectPaper[];
  chapterFreq: MonBacChapterFreq[];
  weakChapters: ChapterRow[];
  attempts: MonBacAttempt[];
  pct: number | null;
  questions: number;
  note20: number | null;
  /** MB2 (8): the subject's mark for the header (always "≈"), null without enough answers. */
  mark: SubjectMark | null;
  series: HistoryPoint[];
  /** Change over 30 days (points of %), null without two ends. */
  trend: number | null;
};

export function useMonBacSubject(subject: string): MonBacSubject {
  const isCreole = useStore((s) => s.language) === 'ht';
  const { exam, inScope, coefficients, hasCoef, index, catalogQ, resultsQ, uid, skills, prepInputs, prep, standing } = useMonBacCore();
  const { data: courses } = useCourses();
  const chapterIndex = useMemo(() => chapterIndexOf(courses as any[]), [courses]);

  const papers = useMemo<MonBacSubjectPaper[]>(() => index
    .filter((e) => inScope(e) && normalizeSubject(String(e?.subject ?? '')) === subject)
    .sort((a, b) => entryYear(b) - entryYear(a) || String(a?.exam_title ?? '').localeCompare(String(b?.exam_title ?? ''), 'fr'))
    .map((e) => {
      const minutes = Number(e?.duration_minutes);
      const points = Number(e?.total_points);
      return {
        examId: String(e?.exam_id ?? e?.id ?? ''),
        title: String(e?.exam_title ?? ''),
        year: entryYear(e) || null,
        minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
        points: exam.kind === 'bac' && points === 100 ? 100 : null,
        kind: paperKindOf(e),
        name: String(e?.nickname ?? '').trim() || null,
        session: paperSessionOf(e, (fr, ht) => (isCreole ? ht : fr)),
      };
    }), [index, inScope, subject, exam.kind, isCreole]);

  const chapterFreq = useMemo<MonBacChapterFreq[]>(() => {
    const out: MonBacChapterFreq[] = [];
    for (const c of chapterFrequency(index, inScope, subject)) {
      if (c.questions < BAC_MIN) continue;
      const info = chapterInfo(c.chapterId);
      const title = (isCreole && info?.titleHt) || info?.title || chapterIndex[c.chapterId]?.title || '';
      if (!title) continue; // untitled taxonomy ids stay out until the taxonomy is bundled
      const rec = exam.own ? (skills as any)?.[c.chapterId] : null;
      const tr = (fr: string, ht: string) => (isCreole ? ht : fr);
      out.push({
        ...c, title: chapterTitleClean(title), state: rec ? skillState(rec, Date.now(), c.chapterId) : null,
        right: chapterRight(rec), rightLabel: chapterRightLabel(rec, tr), askedLabel: askedLabel(c.questions, exam.kind, tr),
      });
    }
    // MB4 (5): no separate "À travailler" section: the chapters to work lead
    // the list (weak, then to refresh; every one of them, even past the top
    // 6), then the most asked others up to CHAPTER_FREQ_MAX rows.
    const rank = (st: SkillState | null) => (st === 'weak' ? 0 : st === 'refresh' ? 1 : 2);
    const sorted = out.map((c, i) => ({ c, i })).sort((a, b) => rank(a.c.state) - rank(b.c.state) || a.i - b.i).map((x) => x.c);
    const toWork = sorted.filter((c) => rank(c.state) < 2).length;
    return sorted.slice(0, Math.max(CHAPTER_FREQ_MAX, toWork));
  }, [index, inScope, subject, isCreole, chapterIndex, exam.own, exam.kind, skills]);

  const weakChapters = useMemo(() => (exam.own
    ? chapterRows(skills, chapterIndex, { subject, isCreole })
      // Only chapters of this exam's level (a Bac chapter is not a 9e weakness).
      .filter((r) => (r.state === 'weak' || r.state === 'refresh') && skillInExam(exam.kind)(r.skillId, { chapterId: r.chapterId }))
      .slice(0, WEAK_CHAPTERS_MAX)
    : []), [exam.own, exam.kind, skills, chapterIndex, subject, isCreole]);

  const attempts = useMemo<MonBacAttempt[]>(() => (prepInputs
    ? subjectAttempts({ ...prepInputs, subject }).map((a) => ({ ...a, note20: standing.mode === 'estimate' ? Math.round(a.pct / 5) : null }))
    : []), [prepInputs, subject, standing.mode]);

  const series = useMemo<HistoryPoint[]>(
    () => (prepInputs ? buildReadinessHistory(prepInputs).bySubject[subject] ?? [] : []),
    [prepInputs, subject],
  );

  const row = prep.rows.find((r) => r.subject === subject);
  const pct = row?.pct ?? null;
  const questions = row?.questions ?? 0;

  return {
    exam,
    mode: standing.mode,
    loading: catalogQ.isLoading || (exam.own && !!uid && resultsQ.isLoading),
    coef: hasCoef ? coefficients[subject] ?? null : null,
    papers,
    chapterFreq,
    weakChapters,
    attempts,
    pct,
    questions,
    note20: standing.mode === 'estimate' ? subjectNote20(pct, questions) : null,
    mark: exam.own ? subjectMark({ pct, questions }, standing.mode, (fr, ht) => (isCreole ? ht : fr)) : null,
    series,
    trend: trendOver(series, 30),
  };
}
