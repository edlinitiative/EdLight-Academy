/**
 * "Au Bac" on the course page: the real Bac questions tagged to a chapter
 * (data/questionChapters, chapter id "<course code>:<unit no>").
 *
 *   useBacCounts()            chapter id → how many Bac questions carry its tag
 *                             AND can be practised: standalone and graded on
 *                             the spot (utils/gradable), so the number shown is
 *                             the number a set can serve (Bac papers only: 9e
 *                             AF and university papers are tagged too but are
 *                             not "au Bac")
 *   prepareChapterBac(id, t)  a 5–10 question set of those questions, as a
 *                             local practice paper opened with immediate
 *                             feedback and no timer (like Home's À travailler)
 *
 * Counts need the catalogue index (cached, so usually instant) to tell Bac
 * papers apart; until it loads, no row shows.
 */
import { useEffect, useState } from 'react';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../../utils/examCatalog';
import { isListedExam, normalizeSubject } from '../../utils/examUtils';
import { hashSeed, mulberry32, seededShuffle } from '../../utils/seededDraw';
import { buildPracticePaper, candidatesOfPaper, questionKey, type QuestionCandidate } from '../../utils/similarQuestions';
import { questionRefsOfChapter, isPractisableRef } from '../../data/questionChapters';
import { gradableFirst } from '../../utils/gradable';

/** A set is offered only with at least this many tagged Bac questions. */
export const BAC_MIN = 5;
/** Questions in one set. */
export const BAC_SET = 10;

type BacPaper = { examId: string; subject: string };
let bacPapers: Promise<Map<string, BacPaper>> | null = null;

/** Listed Bac papers of the catalogue, by exam id (one load per session). */
function loadBacPapers(): Promise<Map<string, BacPaper>> {
  if (!bacPapers) {
    bacPapers = fetchCatalogIndex()
      .then((index) => {
        const out = new Map<string, BacPaper>();
        for (const e of index ?? []) {
          if (String(e?.level ?? '') !== 'baccalaureat' || !isListedExam(e)) continue;
          const examId = String(e.exam_id ?? e.id ?? '');
          if (examId) out.set(examId, { examId, subject: normalizeSubject(e.subject ?? '') });
        }
        // An empty index (offline, first launch) is retried next time.
        if (out.size === 0) bacPapers = null;
        return out;
      })
      .catch(() => { bacPapers = null; return new Map(); });
  }
  return bacPapers;
}

/** The chapter's tagged questions that sit in Bac papers. */
function bacRefs(chapterId: string, papers: Map<string, BacPaper>) {
  return questionRefsOfChapter(chapterId).filter((r) => papers.has(r.examId));
}

/** How many practisable Bac questions carry the chapter's tag. Pure, for tests. */
export function bacCountOf(chapterId: string, papers: Map<string, BacPaper>): number {
  return bacRefs(chapterId, papers).reduce((n, r) => n + r.indices.filter((i) => isPractisableRef(r.examId, i)).length, 0);
}

/** chapter id → Bac question count, for the given chapter ids; null while loading. */
export function useBacCounts(chapterIds: string[]): Record<string, number> | null {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const key = chapterIds.join('|');
  useEffect(() => {
    let live = true;
    loadBacPapers().then((papers) => {
      if (!live) return;
      const out: Record<string, number> = {};
      for (const id of chapterIds) if (id) out[id] = bacCountOf(id, papers);
      setCounts(out);
    });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return counts;
}

/**
 * Build the set: papers with the most practisable questions of the chapter first (a
 * seeded shuffle breaks ties, so two taps give two sets), until BAC_SET
 * standalone questions are in hand. Returns the paper id, or null.
 */
export async function prepareChapterBac(chapterId: string, title: string, max = BAC_SET): Promise<string | null> {
  const papers = await loadBacPapers();
  const seed = `bac:${chapterId}:${Date.now()}`;
  const rng = mulberry32(hashSeed(seed));
  const practisable = (r: { examId: string; indices: number[] }) => r.indices.filter((i) => isPractisableRef(r.examId, i)).length;
  const refs = seededShuffle(bacRefs(chapterId, papers), rng).sort((a, b) => practisable(b) - practisable(a));
  const picked: QuestionCandidate[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < refs.length && picked.length < max * 2 && i < 8; i += 1) {
    const ref = refs[i];
    const paper = await fetchSingleExam(ref.examId).catch(() => null);
    if (!paper) continue;
    const wanted = new Set(ref.indices);
    for (const c of candidatesOfPaper(paper, papers.get(ref.examId)?.subject ?? '', 'terminale')) {
      if (c.index == null || !wanted.has(c.index)) continue;
      const k = questionKey(c.q);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      picked.push(c);
    }
  }
  // Auto-gradable first, at most 2 written ones to top up a short set.
  const items = gradableFirst(seededShuffle(picked, rng), max, (c) => c.q);
  if (items.length === 0) return null;
  const paper = buildPracticePaper({ items, kind: 'similar', seed, level: 'terminale', title });
  await registerLocalExam(paper);
  return paper.exam_id;
}
