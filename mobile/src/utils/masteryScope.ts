/**
 * The mastery denominator (R12 decision 3): which chapters "Chapitres
 * maîtrisés N / M" counts, the same scope as the Examens readiness.
 *
 *   masteryScope(track, level, { index, chapterIndex, courseLevel })
 *     → chapter ids, sorted: the ASSESSABLE chapters (R14 decision 3) of the
 *       filière's papers of the student's exam level (catalog index entries
 *       of that level, Bac papers kept by paperInTrack): at least
 *       ASSESSABLE_MIN practisable questions (standalone, graded on the
 *       spot: data/questionChapters practice flags) over those papers, so
 *       every chapter counted can really be practised to Maîtrisé (8
 *       answers). With no paper to read yet (index not loaded, a level
 *       without papers) it is the course chapters of the class
 *       (`courseLevel`, e.g. "NSIV") with ASSESSABLE_MIN practisable
 *       questions anywhere in the tags.
 *
 *   masteredInScope(skills, scope) → { mastered, inProgress, total }:
 *       Maîtrisé chapter skills inside the scope, chapters worked but not
 *       yet Maîtrisé, over the scope's size. Chapters worked outside the
 *       filière do not inflate any number.
 *
 *   masteryLabel({ mastered, total, inProgress }) → "3 en cours" while
 *       nothing is mastered yet but work has started, else "N/M".
 *
 * Pure. Profil (W2) and Examens (W3) read it through hooks/useMasteryScope.
 */
import { paperInTrack } from './examTracks';
import { entryMatchesLevel } from './customExam';
import { isListedExam } from './examUtils';
import { practisableCountsOfExam, questionRefsOfChapter, isPractisableRef } from '../data/questionChapters';
import { skillState, isSubjectSkillId, type SkillMap } from './skills';
import type { ChapterIndex } from './skillProgress';

export type MasteryScopeData = {
  /** Catalog index entries (fetchCatalogIndex). */
  index: any[] | null | undefined;
  /** Course chapters (utils/skillProgress chapterIndexOf). */
  chapterIndex: ChapterIndex;
  /** The class's course level ("NSI".."NSIV"); course chapters are left out without it. */
  courseLevel?: string | null;
};

/** Practisable questions a chapter needs to count (as many as Maîtrisé asks: MASTERY_MIN_ANSWERS). */
export const ASSESSABLE_MIN = 8;

/** Practisable questions of a chapter anywhere in the tags (no paper filter). */
function practisableAnywhere(chapterId: string): number {
  let n = 0;
  for (const r of questionRefsOfChapter(chapterId)) n += r.indices.filter((i) => isPractisableRef(r.examId, i)).length;
  return n;
}

export function masteryScope(track: string | null | undefined, level: string, data: MasteryScopeData, min: number = ASSESSABLE_MIN): string[] {
  const papers = (data.index ?? []).filter((e: any) => e && isListedExam(e) && entryMatchesLevel(e, level)
    && (level !== 'terminale' || paperInTrack(e, track)));
  if (!papers.length) {
    return Object.values(data.chapterIndex ?? {})
      .filter((c) => !!data.courseLevel && c.level === data.courseLevel && practisableAnywhere(c.id) >= min)
      .map((c) => c.id).sort();
  }
  const counts: Record<string, number> = {};
  for (const e of papers) {
    for (const [ch, n] of Object.entries(practisableCountsOfExam(String(e?.exam_id ?? e?.id ?? '')))) counts[ch] = (counts[ch] ?? 0) + n;
  }
  return Object.keys(counts).filter((ch) => counts[ch] >= min).sort();
}

export function masteredInScope(skills: SkillMap, scope: readonly string[] | ReadonlySet<string>, now: number = Date.now()): { mastered: number; inProgress: number; total: number } {
  const set = scope instanceof Set ? scope : new Set(scope as readonly string[]);
  let mastered = 0;
  let inProgress = 0;
  const seen = new Set<string>();
  for (const [id, rec] of Object.entries(skills ?? {})) {
    if (!rec || !rec.n || isSubjectSkillId(id)) continue;
    const ch = rec.chapterId ?? id;
    if (!set.has(ch) || seen.has(ch)) continue;
    seen.add(ch);
    if (skillState(rec, now, id) === 'mastered') mastered += 1;
    else inProgress += 1;
  }
  return { mastered, inProgress, total: set.size };
}

/**
 * Profil's "Chapitres maîtrisés" value: "3 en cours" (Kreyòl "3 an kou")
 * while none is mastered but some are being worked, else "N/M" ("0/41"
 * before any work: honest, never a fake start).
 */
export function masteryLabel({ mastered, total, inProgress = 0 }: { mastered: number; total: number; inProgress?: number }, ht?: boolean): string {
  const m = Math.max(0, Math.round(mastered || 0));
  const p = Math.max(0, Math.round(inProgress || 0));
  if (m === 0 && p > 0) return ht ? `${p} an kou` : `${p} en cours`;
  return `${m}/${Math.max(0, Math.round(total || 0))}`;
}
