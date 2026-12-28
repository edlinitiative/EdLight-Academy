/**
 * "Au Bac par matière" on the Cours tab (NS IV): the Bac subjects that have
 * no EdLight course at that level (Philosophie, Kreyòl, …), each with the
 * number of its Bac questions a practice set can actually serve, and a
 * 10-question set drawn from those same questions.
 *
 *   bacSubjectCounts(papers)        subject → practisable Bac questions (pure)
 *   useBacSubjects(courseSubjects)  the uncovered subjects, most questions
 *                                   first; null while the catalogue loads
 *   prepareSubjectBac(subject, t)   the set, as a local practice paper
 *                                   (immediate feedback, no timer)
 *
 * Same rules as the chapter rows (components/courses/auBac): Bac papers only,
 * standalone and graded on the spot (data/questionChapters `skip` flags), at
 * least BAC_MIN questions to be offered.
 */
import { useEffect, useState } from 'react';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../../utils/examCatalog';
import { isListedExam, normalizeSubject } from '../../utils/examUtils';
import { hashSeed, mulberry32, seededShuffle } from '../../utils/seededDraw';
import { buildPracticePaper, candidatesOfPaper, questionKey, type QuestionCandidate } from '../../utils/similarQuestions';
import { practisableIndicesOfExam } from '../../data/questionChapters';
import { gradableFirst } from '../../utils/gradable';
import { BAC_MIN, BAC_SET } from './auBac';

export type BacSubjectPaper = { examId: string; subject: string };
export type BacSubject = { subject: string; count: number };

/** Lowercase, no accents, letters only: "Histoire-Géo" → "histoiregeo". */
const fold = (s: string) => String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '');

/** A course subject covers an exam subject when one name starts the other ("Histoire" ⊂ "Histoire-Géo"). */
export function subjectCovered(examSubject: string, courseSubjects: string[]): boolean {
  const e = fold(examSubject);
  if (!e) return true;
  return courseSubjects.some((c) => { const f = fold(c); return !!f && (e.startsWith(f) || f.startsWith(e)); });
}

/** subject → practisable Bac questions over the given papers. Pure, for tests. */
export function bacSubjectCounts(papers: BacSubjectPaper[], indicesOf: (examId: string) => number[] = practisableIndicesOfExam): Record<string, number> {
  const out: Record<string, number> = {};
  for (const p of papers) {
    if (!p.subject) continue;
    const n = indicesOf(p.examId).length;
    if (n) out[p.subject] = (out[p.subject] ?? 0) + n;
  }
  return out;
}

/** The subjects to list: uncovered, at least BAC_MIN questions, most first. Pure. */
export function uncoveredBacSubjects(counts: Record<string, number>, courseSubjects: string[]): BacSubject[] {
  return Object.entries(counts)
    .filter(([subject, count]) => count >= BAC_MIN && !subjectCovered(subject, courseSubjects))
    .map(([subject, count]) => ({ subject, count }))
    .sort((a, b) => b.count - a.count || a.subject.localeCompare(b.subject));
}

let bacPapers: Promise<BacSubjectPaper[]> | null = null;
function loadBacPapers(): Promise<BacSubjectPaper[]> {
  if (!bacPapers) {
    bacPapers = fetchCatalogIndex()
      .then((index) => {
        const out: BacSubjectPaper[] = [];
        for (const e of index ?? []) {
          if (String(e?.level ?? '') !== 'baccalaureat' || !isListedExam(e)) continue;
          const examId = String(e.exam_id ?? e.id ?? '');
          if (examId) out.push({ examId, subject: normalizeSubject(e.subject ?? '') });
        }
        if (out.length === 0) bacPapers = null; // offline first launch: retry next time
        return out;
      })
      .catch(() => { bacPapers = null; return []; });
  }
  return bacPapers;
}

/** The uncovered Bac subjects for a class whose courses cover `courseSubjects`; null while loading. */
export function useBacSubjects(courseSubjects: string[], enabled = true): BacSubject[] | null {
  const [rows, setRows] = useState<BacSubject[] | null>(null);
  const key = courseSubjects.join('|');
  useEffect(() => {
    if (!enabled) { setRows(null); return; }
    let live = true;
    loadBacPapers().then((papers) => {
      if (live) setRows(uncoveredBacSubjects(bacSubjectCounts(papers), courseSubjects));
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled]);
  return rows;
}

/**
 * A BAC_SET-question set of the subject's practisable Bac questions: a seeded
 * shuffle of its papers (two taps, two sets), up to 8 papers read, auto-graded
 * questions first. Returns the local paper id, or null.
 */
export async function prepareSubjectBac(subject: string, title: string, max = BAC_SET): Promise<string | null> {
  const papers = (await loadBacPapers()).filter((p) => p.subject === subject);
  const seed = `bac-subject:${subject}:${Date.now()}`;
  const rng = mulberry32(hashSeed(seed));
  const order = seededShuffle(papers, rng).map((p) => ({ ...p, indices: practisableIndicesOfExam(p.examId) })).filter((p) => p.indices.length);
  const picked: QuestionCandidate[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < order.length && i < 8 && picked.length < max * 2; i += 1) {
    const ref = order[i];
    const paper = await fetchSingleExam(ref.examId).catch(() => null);
    if (!paper) continue;
    const wanted = new Set(ref.indices);
    for (const c of candidatesOfPaper(paper, subject, 'terminale')) {
      if (c.index == null || !wanted.has(c.index)) continue;
      const k = questionKey(c.q);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      picked.push(c);
    }
  }
  const items = gradableFirst(seededShuffle(picked, rng), max, (c) => c.q);
  if (items.length === 0) return null;
  const built = buildPracticePaper({ items, kind: 'similar', seed, level: 'terminale', title });
  await registerLocalExam(built);
  return built.exam_id;
}
