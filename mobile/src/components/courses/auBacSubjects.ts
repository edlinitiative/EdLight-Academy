/**
 * "Au Bac par matière" on the Cours tab (NS IV): the student's filière
 * subjects, heaviest Bac coefficient first, each with the number of its Bac
 * questions a practice set can actually serve (R12: filière-true, same
 * `paperInTrack` source as Examens' SMP selector, one complete list so
 * Maths is never "missing").
 *
 *   bacSubjectCounts(papers)        subject → practisable Bac questions (pure)
 *   trackBacSubjects(counts, co)    the subjects to list, coefficient then name (pure)
 *   useBacSubjects(track)           those rows for the filière; null while loading
 *   prepareSubjectBac(subject, t)   a 10-question set spread across the
 *                                   subject's tagged chapters (round-robin,
 *                                   R14 decision 9), as a local practice
 *                                   paper (the set when the student has no
 *                                   readiness in the subject)
 *   spreadAcrossChapters(...)       that round-robin (pure)
 *
 * Same rules as the chapter rows (components/courses/auBac): Bac papers only,
 * standalone and graded on the spot (data/questionChapters `skip` flags), at
 * least BAC_MIN questions to be offered.
 */
import { useEffect, useState } from 'react';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../../utils/examCatalog';
import { isListedExam, normalizeSubject, subjectDisplayName } from '../../utils/examUtils';
import { hashSeed, mulberry32, seededShuffle } from '../../utils/seededDraw';
import { buildPracticePaper, candidatesOfPaper, questionKey, type QuestionCandidate } from '../../utils/similarQuestions';
import { practisableIndicesOfExam, chaptersOfQuestion } from '../../data/questionChapters';
import { gradableFirst } from '../../utils/gradable';
import { paperInTrack } from '../../utils/examTracks';
import { compareSubjects, trackCoefficients } from './subjectOrder';
import { BAC_MIN, BAC_SET } from './auBac';

/** `tracks`: the catalogue entry's séries (["SMP","SVT"], ["ALL"]…), for paperInTrack. */
export type BacSubjectPaper = { examId: string; subject: string; tracks?: unknown };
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

/**
 * Every subject with at least BAC_MIN questions, in the one subject order
 * (R18, subjectOrder): heaviest coefficient first, then by name. Pure.
 */
export function trackBacSubjects(counts: Record<string, number>, coefficients: Record<string, number> = {}): BacSubject[] {
  return Object.entries(counts)
    .filter(([, count]) => count >= BAC_MIN)
    .map(([subject, count]) => ({ subject, count }))
    .sort((a, b) => compareSubjects(a.subject, b.subject, coefficients, subjectDisplayName));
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
          if (examId) out.push({ examId, subject: normalizeSubject(e.subject ?? ''), tracks: e.tracks });
        }
        if (out.length === 0) bacPapers = null; // offline first launch: retry next time
        return out;
      })
      .catch(() => { bacPapers = null; return []; });
  }
  return bacPapers;
}

/**
 * The filière's Bac subjects (papers of the série plus the common ones),
 * heaviest coefficient first; every série when `track` is empty. Null while
 * the catalogue loads.
 */
export function useBacSubjects(track: string | null | undefined, enabled = true): BacSubject[] | null {
  const [rows, setRows] = useState<BacSubject[] | null>(null);
  useEffect(() => {
    if (!enabled) { setRows(null); return; }
    let live = true;
    loadBacPapers().then((papers) => {
      if (!live) return;
      const mine = papers.filter((p) => paperInTrack({ tracks: p.tracks }, track));
      const co = trackCoefficients(track);
      setRows(trackBacSubjects(bacSubjectCounts(mine), co));
    });
    return () => { live = false; };
  }, [track, enabled]);
  return rows;
}

/**
 * subject → practisable Bac questions for the filière (papers of the série
 * plus the common ones), the counts behind useBacSubjects; null while the
 * catalogue loads or when disabled. Feeds utils/studentSubjects.
 */
export function useBacSubjectCounts(track: string | null | undefined, enabled = true): Record<string, number> | null {
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    if (!enabled) { setCounts(null); return; }
    let live = true;
    loadBacPapers().then((papers) => {
      if (!live) return;
      setCounts(bacSubjectCounts(papers.filter((p) => paperInTrack({ tracks: p.tracks }, track))));
    });
    return () => { live = false; };
  }, [track, enabled]);
  return counts;
}

/**
 * The first `n` of `items` (already in a seeded order) spread across their
 * chapters: one auto-graded question of each chapter in turn (chapters in
 * the order they first appear; untagged questions form one group of their
 * own), round after round, until `n`. Short of auto-graded questions, at
 * most WRITTEN_TOP_UP written ones top it up (gradableFirst's rule). Pure.
 */
export function spreadAcrossChapters<T>(items: T[], n: number, chapterOf: (x: T) => string | null | undefined, questionOf: (x: T) => any): T[] {
  const max = Math.max(0, n | 0);
  const auto = gradableFirst(items, items.length, questionOf, 0);
  const groups = new Map<string, T[]>();
  for (const x of auto) {
    const k = chapterOf(x) || '';
    const g = groups.get(k);
    if (g) g.push(x); else groups.set(k, [x]);
  }
  const lists = Array.from(groups.values());
  const out: T[] = [];
  for (let round = 0; out.length < max; round += 1) {
    let any = false;
    for (const g of lists) {
      if (out.length >= max) break;
      if (round < g.length) { out.push(g[round]); any = true; }
    }
    if (!any) break;
  }
  if (out.length >= max) return out;
  const taken = new Set(out);
  return [...out, ...gradableFirst(items.filter((x) => !taken.has(x)), max - out.length, questionOf).filter((x) => !auto.includes(x))];
}

/**
 * A BAC_SET-question set of the subject's practisable Bac questions, spread
 * across its chapters (spreadAcrossChapters): a seeded shuffle of its papers
 * (two taps, two sets), up to 8 papers read, auto-graded questions first.
 * Returns the local paper id, or null.
 */
export async function prepareSubjectBac(subject: string, title: string, max = BAC_SET, track?: string | null): Promise<string | null> {
  const papers = (await loadBacPapers()).filter((p) => p.subject === subject && paperInTrack({ tracks: p.tracks }, track));
  const seed = `bac-subject:${subject}:${Date.now()}`;
  const rng = mulberry32(hashSeed(seed));
  const order = seededShuffle(papers, rng).map((p) => ({ ...p, indices: practisableIndicesOfExam(p.examId) })).filter((p) => p.indices.length);
  const picked: QuestionCandidate[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < order.length && i < 8 && picked.length < max * 4; i += 1) {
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
  const chapterOf = (c: QuestionCandidate) => chaptersOfQuestion(c.q, { examId: c.examId, index: c.index ?? undefined })[0] ?? null;
  const items = spreadAcrossChapters(seededShuffle(picked, rng), max, chapterOf, (c) => c.q);
  if (items.length === 0) return null;
  const built = buildPracticePaper({ items, kind: 'similar', seed, level: 'terminale', title });
  await registerLocalExam(built);
  return built.exam_id;
}
