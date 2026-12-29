/**
 * The chapter a reminder names (R10): "Nombres complexes / 10 questions /
 * 15 min" beats "Mathématiques / …" when the skill model knows which chapter
 * of the day's subject is weakest. Only tagged chapters with a title count;
 * a subject-level skill (untagged questions) names nothing, so the reminder
 * keeps the subject. Pure.
 */
import { chapterInfo } from '../data/questionChapters';
import { weakestSkillsOf, isSubjectSkillId, type SkillMap } from './skills';

export function weakestChapterTitle(
  skills: SkillMap,
  subject: string,
  opts: {
    ht?: boolean; now?: number; titleOf?: (chapterId: string) => { title?: string; titleHt?: string } | undefined;
    /** MB4 (2): chapters to pass over when another weak chapter of the subject exists (today's focus, so "Demain" moves on). */
    avoid?: readonly string[];
  } = {},
): string | null {
  if (!subject) return null;
  const titleOf = opts.titleOf ?? chapterInfo;
  const weak = weakestSkillsOf(skills ?? {}, 20, { subjects: [subject], includeNew: true, now: opts.now });
  const avoid = new Set(opts.avoid ?? []);
  let fallback: string | null = null;
  for (const w of weak) {
    if (isSubjectSkillId(w.skillId) || !w.chapterId) continue;
    const info = titleOf(w.chapterId);
    const title = String((opts.ht && info?.titleHt) || info?.title || '').trim();
    if (!title) continue;
    if (!avoid.has(w.chapterId)) return title;
    fallback ??= title;
  }
  return fallback;
}
