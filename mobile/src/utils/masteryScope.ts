/**
 * The mastery denominator (R12 decision 3): which chapters "Chapitres
 * maîtrisés N / M" counts, the same scope as the Examens readiness.
 *
 *   masteryScope(track, level, { index, chapterIndex, courseLevel })
 *     → chapter ids, sorted: the chapters tagged on the filière's papers of
 *       the student's exam level (catalog index entries of that level, Bac
 *       papers kept by paperInTrack, chapters from data/questionChapters
 *       chaptersOfExam), ∪ the course chapters of the student's class
 *       (`courseLevel`, e.g. "NSIV") in the subjects those papers cover.
 *       With no paper to read yet (index not loaded, a level without
 *       papers) it is the course chapters of the class, as before R12.
 *
 *   masteredInScope(skills, scope) → { mastered, total }: Maîtrisé chapter
 *       skills inside the scope over the scope's size. Chapters worked
 *       outside the filière do not inflate either number.
 *
 * Pure. Profil (W2) and Examens (W3) read it through hooks/useMasteryScope.
 */
import { paperInTrack } from './examTracks';
import { entryMatchesLevel } from './customExam';
import { isListedExam, normalizeSubject } from './examUtils';
import { chaptersOfExam, chapterInfo } from '../data/questionChapters';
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

const subjectKey = (s: string | null | undefined) => (s ? normalizeSubject(s) : '');

export function masteryScope(track: string | null | undefined, level: string, data: MasteryScopeData): string[] {
  const papers = (data.index ?? []).filter((e: any) => e && isListedExam(e) && entryMatchesLevel(e, level)
    && (level !== 'terminale' || paperInTrack(e, track)));
  const ofClass = Object.values(data.chapterIndex ?? {}).filter((c) => !!data.courseLevel && c.level === data.courseLevel);
  if (!papers.length) return ofClass.map((c) => c.id).sort();

  const out = new Set<string>();
  const subjects = new Set<string>();
  for (const e of papers) {
    const s = subjectKey(e?.subject);
    if (s) subjects.add(s);
    for (const ch of chaptersOfExam(String(e?.exam_id ?? e?.id ?? ''))) out.add(ch);
  }
  for (const c of ofClass) {
    const s = subjectKey(c.subject ?? chapterInfo(c.id)?.subject);
    if (s && subjects.has(s)) out.add(c.id);
  }
  return Array.from(out).sort();
}

export function masteredInScope(skills: SkillMap, scope: readonly string[] | ReadonlySet<string>, now: number = Date.now()): { mastered: number; total: number } {
  const set = scope instanceof Set ? scope : new Set(scope as readonly string[]);
  let mastered = 0;
  for (const [id, rec] of Object.entries(skills ?? {})) {
    if (!rec || !rec.n || isSubjectSkillId(id)) continue;
    if (!set.has(rec.chapterId ?? id)) continue;
    if (skillState(rec, now, id) === 'mastered') mastered += 1;
  }
  return { mastered, total: set.size };
}
