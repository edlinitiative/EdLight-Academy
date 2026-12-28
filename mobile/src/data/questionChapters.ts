/**
 * Chapter tags for past-exam questions (optional; empty until the tagging job
 * lands).
 *
 * The exam papers tag topics per PAPER, not per question, so on their own they
 * can only say "weak in Physique". This map adds the chapter of each question
 * so the skill model (utils/skills) and the similar-question selector
 * (utils/similarQuestions) can work per chapter. With an empty map every
 * caller falls back to the subject level: nothing breaks, it is just coarser.
 *
 * File format (questionChapters.json, written by the tagging job):
 *
 *   {
 *     "version": 1,
 *     "chapters": { "<questionId>": "<chapterId>" | ["<chapterId>", ...] },
 *     "taxonomy": { "<chapterId>": { "subject": "Physique", "title": "Électricité",
 *                                    "titleHt": "Elektrisite", "level": "terminale" } }
 *   }
 *
 *   questionId  questionIdFromStem(<French stem>) — the same content hash
 *               answerEvents / questionStats use, so a question reprinted in two
 *               sessions (or copied into a custom paper) has one id. The loader
 *               also accepts "<examId>#<flatIndex>" keys.
 *   chapterId   "<quiz-bank subject_code>:<unit_no>", e.g. "PHYS-NSIV:3", so an
 *               exam question and the course chapter's exercises share a skill.
 *
 * A question can also carry its tag inline (`q.chapter` or `q.chapters`) when
 * the tags are baked into the paper JSON; that wins over the map.
 */
import { questionIdFromStem } from '../services/adaptiveEngine';
import bundled from './questionChapters.json';

export type ChapterInfo = { subject?: string; title?: string; titleHt?: string; level?: string };
export type QuestionChapterFile = {
  version?: number;
  chapters?: Record<string, string | string[]>;
  taxonomy?: Record<string, ChapterInfo>;
};

let chapters: Record<string, string[]> = {};
let taxonomy: Record<string, ChapterInfo> = {};

function normalize(file: QuestionChapterFile | null | undefined) {
  const out: Record<string, string[]> = {};
  for (const [qid, v] of Object.entries(file?.chapters ?? {})) {
    const list = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? '').trim()).filter(Boolean);
    if (list.length) out[qid] = list;
  }
  return out;
}

/**
 * Install a tags file (the bundled one at start-up; a fresher copy fetched at
 * runtime can be passed later). Replaces what was loaded before.
 */
export function loadQuestionChapters(file: QuestionChapterFile | null | undefined): void {
  chapters = normalize(file);
  taxonomy = { ...(file?.taxonomy ?? {}) };
}

loadQuestionChapters(bundled as QuestionChapterFile);

/** The installed map (read-only view), mainly for tests and diagnostics. */
export const QUESTION_CHAPTERS = {
  get size() { return Object.keys(chapters).length; },
  get(qid: string): string[] | undefined { return chapters[qid]; },
};

/** True once any tag is installed. */
export function hasChapterTags(): boolean {
  return Object.keys(chapters).length > 0;
}

/** Chapter metadata (subject, title) for a chapter id, if the taxonomy has it. */
export function chapterInfo(chapterId: string | null | undefined): ChapterInfo | undefined {
  return chapterId ? taxonomy[chapterId] : undefined;
}

/**
 * The chapter ids of an exam question, or [] when untagged. Looks at the
 * question's own tag, then the map by stem hash, then by "<examId>#<index>".
 */
export function chaptersOfQuestion(q: any, ctx?: { examId?: string; index?: number }): string[] {
  const inline = q?.chapters ?? q?.chapter;
  if (inline) {
    const list = (Array.isArray(inline) ? inline : [inline]).map((x: any) => String(x ?? '').trim()).filter(Boolean);
    if (list.length) return list;
  }
  const stem = String(q?.question ?? q?.q ?? '');
  const qid = q?._qid || questionIdFromStem(stem);
  if (qid && chapters[qid]) return chapters[qid];
  if (ctx?.examId && ctx.index != null) {
    const byPos = chapters[`${ctx.examId}#${ctx.index}`];
    if (byPos) return byPos;
  }
  return [];
}
