/**
 * "Travailler mes erreurs" for a whole Bac blanc: the missed questions of
 * every sat paper (+ siblings), as ONE practice set through the existing
 * prepareMistakes. Statuses come from the session's own per-paper snapshot
 * (a later retake overwrites examResults/{id}); the result doc is the
 * fallback. The flat questions of all papers are joined, and each keeps its
 * real paper id in `_source.exam_id`, so the set credits the right paper.
 */
import useStore from '../../contexts/store';
import { fetchSingleExam } from '../../utils/examCatalog';
import { flattenQuestions, normalizeSubject } from '../../utils/examUtils';
import { loadExamResult } from '../../services/examResults';
import { withContexts } from '../../utils/questionContext';
import { prepareMistakes } from '../../hooks/usePracticeSessions';

type Status = { status?: string } | null | undefined;

/** Per-question statuses the session snapshot holds for a paper, if any. */
export function snapshotStatuses(session: any, examId: string): Status[] | null {
  const papers: any[] = Array.isArray(session?.papers) ? session.papers : [];
  const p = papers.find((x) => String(x?.examId ?? '') === examId);
  const snap = p?.snapshot ?? p?.handIn ?? null;
  const items = snap?.items ?? snap?.questions ?? snap?.results ?? null;
  return Array.isArray(items) ? items.map((it: any) => (it && typeof it === 'object' ? { status: it.status } : null)) : null;
}

export async function prepareBacBlancMistakes(session: any, examIds: string[]): Promise<string | null> {
  const uid = (useStore.getState() as any).user?.uid ?? null;
  const questions: any[] = [];
  const results: Status[] = [];
  const subjects: string[] = [];
  let first: any = null;
  for (const examId of examIds) {
    const exam = await fetchSingleExam(examId).catch(() => null);
    if (!exam) continue;
    first = first ?? exam;
    let statuses = snapshotStatuses(session, examId);
    if (!statuses && uid) {
      const doc: any = await loadExamResult(uid, examId).catch(() => null);
      statuses = Array.isArray(doc?.results) ? doc.results : null;
    }
    if (!statuses) continue;
    const subject = normalizeSubject(String(exam.subject ?? ''));
    withContexts(flattenQuestions(exam) as any[], exam).forEach((q, i) => {
      questions.push({ ...q, _source: { ...(q?._source ?? {}), exam_id: q?._source?.exam_id ?? examId } });
      results.push(statuses![i] ?? null);
      subjects.push(subject);
    });
  }
  if (!first || questions.length === 0) return null;
  return prepareMistakes({
    exam: first, examId: String(first.exam_id ?? first.id ?? examIds[0]), questions, results,
    subjectAt: (i) => subjects[i] ?? '', level: 'terminale',
  });
}
