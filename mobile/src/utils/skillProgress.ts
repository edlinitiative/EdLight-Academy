/**
 * What the skill model (utils/skills) shows the student, per CHAPTER.
 *
 * Pure: skill map + course catalogue in, display rows out. Used by the Cours
 * chapter headers, Ma préparation › subject (one row per chapter), Home's
 * "À travailler" and Profil's "Chapitres maîtrisés N / M".
 *
 * A chapter's id is the quiz-bank one, "<course code>:<unit no>" (utils/skills
 * quizBankChapterId), which the exam chapter tags reuse, so lesson exercises
 * and Bac questions land on the same chapter. Titles come from the tags'
 * taxonomy when it has the chapter, else from the course catalogue. Subject
 * skills ("subj:Physique", the fallback while exam questions are untagged)
 * are never counted as chapters.
 */
import {
  skillState, skillPct, isSubjectSkillId, quizBankChapterId, SUBJECT_SKILL_PREFIX,
  type SkillMap, type SkillState,
} from './skills';
import { chapterInfo } from '../data/questionChapters';
import { courseSubjectCode, SUBJECT_META } from './subjectMeta';
import { subjectLabel } from './subjectName';

export type ChapterRef = {
  id: string;
  title: string;
  titleHt?: string;
  subject?: string;
  courseId?: string;
  /** 0-based position of the chapter in its course (CourseDetail `chapterIndex`). */
  chapterIndex?: number;
  level?: string;
};
export type ChapterIndex = Record<string, ChapterRef>;

/** The unit number of a course module (its first lesson's, else its own). */
function unitNoOf(unit: any, i: number): number | string {
  return unit?.lessons?.[0]?.unit_no ?? unit?.unit_no ?? i + 1;
}

/** The quiz-bank chapter id of a course module ("PHYS-NSIV:3"), or ''. */
export function chapterIdOfUnit(course: any, unit: any, i: number): string {
  return quizBankChapterId(course?.code, unitNoOf(unit, i));
}

/** Every course chapter by id, with its title, subject and where it opens. */
export function chapterIndexOf(courses: any[] | null | undefined): ChapterIndex {
  const out: ChapterIndex = {};
  for (const c of courses ?? []) {
    if (!c || c.comingSoon || !Array.isArray(c.modules)) continue;
    const code = courseSubjectCode(c);
    const subject = code ? SUBJECT_META[code]?.name : undefined;
    c.modules.forEach((u: any, i: number) => {
      const id = chapterIdOfUnit(c, u, i);
      if (!id || out[id]) return;
      out[id] = { id, title: String(u?.title ?? '').trim(), subject, courseId: c.id, chapterIndex: i, level: c.level };
    });
  }
  return out;
}

/** Display title of a skill: tags taxonomy, then the course chapter, then the subject. */
export function skillTitle(
  skill: { skillId: string; chapterId?: string; subject?: string },
  index: ChapterIndex,
  isCreole?: boolean,
): string {
  const ch = skill.chapterId ?? (isSubjectSkillId(skill.skillId) ? undefined : skill.skillId);
  const info = ch ? chapterInfo(ch) : undefined;
  if (info?.title) return (isCreole && info.titleHt) || info.title;
  const ref = ch ? index[ch] : undefined;
  if (ref?.title) return ref.title;
  return subjectLabel(skill.subject ?? (isSubjectSkillId(skill.skillId) ? skill.skillId.slice(SUBJECT_SKILL_PREFIX.length) : ''));
}

export type ChapterRow = {
  skillId: string;
  chapterId: string;
  title: string;
  subject?: string;
  state: SkillState;
  /** 0–100, null while "À découvrir" (too few answers to say). */
  pct: number | null;
  n: number;
  ref?: ChapterRef;
};

/** Weakest first: À travailler, À rafraîchir, En progrès, Maîtrisé, then À découvrir. */
const ORDER: Record<SkillState, number> = { weak: 0, refresh: 1, learning: 2, mastered: 3, new: 4 };

/**
 * One row per chapter skill the student has answered, weakest first. `subject`
 * keeps one subject's chapters (the skill's own subject, else the
 * taxonomy's / catalogue's).
 */
export function chapterRows(
  map: SkillMap,
  index: ChapterIndex,
  opts: { subject?: string | null; isCreole?: boolean; now?: number } = {},
): ChapterRow[] {
  const now = opts.now ?? Date.now();
  const rows: ChapterRow[] = [];
  for (const [id, rec] of Object.entries(map ?? {})) {
    if (!rec || !rec.n || isSubjectSkillId(id)) continue;
    const chapterId = rec.chapterId ?? id;
    const ref = index[chapterId];
    const subject = rec.subject ?? chapterInfo(chapterId)?.subject ?? ref?.subject;
    if (opts.subject && subject !== opts.subject) continue;
    const state = skillState(rec, now);
    rows.push({
      skillId: id,
      chapterId,
      title: skillTitle({ skillId: id, chapterId, subject }, index, opts.isCreole) || chapterId,
      subject,
      state,
      pct: state === 'new' ? null : skillPct(rec),
      n: rec.n,
      ref,
    });
  }
  return rows.sort((a, b) => ORDER[a.state] - ORDER[b.state]
    || (a.pct ?? 101) - (b.pct ?? 101)
    || a.title.localeCompare(b.title, 'fr'));
}

/** The state of one chapter, or null when the student has no answer in it. */
export function chapterSkill(map: SkillMap, chapterId: string, now: number = Date.now()): { state: SkillState; pct: number | null; n: number } | null {
  const rec = chapterId ? map?.[chapterId] : undefined;
  if (!rec || !rec.n) return null;
  const state = skillState(rec, now);
  return { state, pct: state === 'new' ? null : skillPct(rec), n: rec.n };
}

/**
 * "Chapitres maîtrisés N / M": N = chapter skills now Maîtrisé, M = the
 * chapters of the student's level in the catalogue, plus any other chapter
 * they have worked in (never fewer than N). M is 0 with nothing to count.
 */
export function masteredChapters(map: SkillMap, index: ChapterIndex, level?: string | null, now: number = Date.now()): { mastered: number; total: number } {
  const pool = new Set<string>();
  if (level) for (const ref of Object.values(index)) if (ref.level === level) pool.add(ref.id);
  let mastered = 0;
  for (const [id, rec] of Object.entries(map ?? {})) {
    if (!rec || !rec.n || isSubjectSkillId(id)) continue;
    const ch = rec.chapterId ?? id;
    pool.add(ch);
    if (skillState(rec, now) === 'mastered') mastered += 1;
  }
  return { mastered, total: Math.max(pool.size, mastered) };
}
