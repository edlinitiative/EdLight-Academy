/**
 * Chapter tags for past-exam questions (every question of the listed papers,
 * from the Dec 2026 tagging pass).
 *
 * The exam papers tag topics per PAPER, not per question, so on their own they
 * can only say "weak in Physique". This map adds the chapter of each question
 * so the skill model (utils/skills) and the similar-question selector
 * (utils/similarQuestions) can work per chapter. With an empty map every
 * caller falls back to the subject level (as an untagged question still does):
 * nothing breaks, it is just coarser.
 *
 * File format (questionChapters.json, written by scripts/build-question-chapters.js
 * from the tagging pass; rerun it when papers or courses change):
 *
 *   version 2 (compact, what the build writes, ~0.4 MB):
 *   {
 *     "version": 2,
 *     "ids":   ["PHYS-NSIV:14", "math.suites", ...],      chapter dictionary
 *     "exams": { "<examId>": [ref, ref, 0, ...] },        ref per flat index (1-based into ids, 0 = untagged)
 *     "skip":  { "<examId>": [flatIndex, ...] },          tagged questions a practice set can't serve
 *                                                         (scripts/build-practice-flags.ts)
 *     "stems": { "<questionIdFromStem>": ref },           stems that mean one chapter everywhere
 *     "taxonomy": { "<chapterId>": { "subject": "Physique", "title": "Courant alternatif", "level": "terminale" } }
 *   }
 *
 *   version 1 (hand-written / tests):
 *   { "chapters": { "<questionId>" | "<examId>#<flatIndex>": "<chapterId>" | ["<chapterId>", ...] }, "taxonomy": {...} }
 *
 *   flat index  position in flattenQuestions(paper) (sections in order, every
 *               question counted), the index ExamTake / candidatesOfPaper use.
 *   questionId  questionIdFromStem(<French stem>) — the same content hash
 *               answerEvents / questionStats use, so a question copied into a
 *               practice paper (daily set, siblings, custom paper) keeps its tag.
 *   chapterId   the course chapter "<quiz-bank subject_code>:<unit_no>", e.g.
 *               "PHYS-NSIV:3", when the chapter has an EdLight course unit, so
 *               an exam question and the chapter's exercises share a skill;
 *               else the taxonomy id ("math.suites").
 *
 * A question can also carry its tag inline (`q.chapter` or `q.chapters`) when
 * the tags are baked into the paper JSON; that wins over the map.
 *
 * The bundled file is parsed on first use, not at app start (it ships in the
 * JS bundle, so an OTA update refreshes it; no native change).
 */
import { questionIdFromStem } from '../services/adaptiveEngine';

export type ChapterInfo = { subject?: string; title?: string; titleHt?: string; level?: string };
export type QuestionChapterFile = {
  version?: number;
  /** v1: question id or "<examId>#<flatIndex>" → chapter id(s). */
  chapters?: Record<string, string | string[]>;
  /** v2: chapter dictionary; refs are 1-based. */
  ids?: string[];
  /** v2: examId → ref per flat index (0 = untagged). */
  exams?: Record<string, number[]>;
  /** v2: questionIdFromStem → ref. */
  stems?: Record<string, number>;
  /** Practice flags (scripts/build-practice-flags.ts): examId → tagged flat
   *  indices a practice set cannot serve (not standalone or not auto-gradable). */
  skip?: Record<string, number[]>;
  taxonomy?: Record<string, ChapterInfo>;
};

let chapters: Record<string, string[]> = {};
let ids: string[] = [];
let exams: Record<string, number[]> = {};
let stems: Record<string, number> = {};
let skip: Record<string, Set<number>> | null = null;
let taxonomy: Record<string, ChapterInfo> = {};
let loaded = false;
/** Lazily built index for questionRefsOfChapter (cleared when a file is installed). */
let refsByChapter: Record<string, Array<{ examId: string; indices: number[] }>> | null = null;

function normalize(file: QuestionChapterFile | null | undefined) {
  const out: Record<string, string[]> = {};
  for (const [qid, v] of Object.entries(file?.chapters ?? {})) {
    const list = (Array.isArray(v) ? v : [v]).map((x) => String(x ?? '').trim()).filter(Boolean);
    if (list.length) out[qid] = list;
  }
  return out;
}

/**
 * Install a tags file (a fresher copy fetched at runtime, or a test fixture).
 * Replaces what was loaded before, the bundled file included.
 */
export function loadQuestionChapters(file: QuestionChapterFile | null | undefined): void {
  chapters = normalize(file);
  ids = Array.isArray(file?.ids) ? file!.ids.map((x) => String(x ?? '')) : [];
  exams = file?.exams ?? {};
  stems = file?.stems ?? {};
  skip = file?.skip ? Object.fromEntries(Object.entries(file.skip).map(([k, v]) => [k, new Set(v)])) : null;
  taxonomy = { ...(file?.taxonomy ?? {}) };
  refsByChapter = null;
  loaded = true;
}

/** Go back to the bundled file (parsed again on next use). */
export function resetQuestionChapters(): void {
  loaded = false;
}

function ensureLoaded() {
  if (loaded) return;
  let file: QuestionChapterFile | null = null;
  try {
    file = require('./questionChapters.json') as QuestionChapterFile;
  } catch (e) {
    console.warn('[questionChapters] bundled tags unavailable:', e);
  }
  loadQuestionChapters(file);
}

const fromRef = (ref: number | undefined): string[] | undefined => {
  const id = ref ? ids[ref - 1] : undefined;
  return id ? [id] : undefined;
};

/** Chapter ids under a map key: a question id (stem hash) or "<examId>#<flatIndex>". */
function lookup(key: string): string[] | undefined {
  if (chapters[key]) return chapters[key];
  const hash = key.lastIndexOf('#');
  if (hash > 0) {
    const i = Number(key.slice(hash + 1));
    return Number.isInteger(i) && i >= 0 ? fromRef(exams[key.slice(0, hash)]?.[i]) : undefined;
  }
  return fromRef(stems[key]);
}

const tagCount = () => {
  let n = Object.keys(chapters).length + Object.keys(stems).length;
  for (const arr of Object.values(exams)) for (const r of arr) if (r) n += 1;
  return n;
};

/** The installed map (read-only view), mainly for tests and diagnostics. */
export const QUESTION_CHAPTERS = {
  get size() { ensureLoaded(); return tagCount(); },
  get(qid: string): string[] | undefined { ensureLoaded(); return lookup(qid); },
};

/** True once any tag is installed. */
export function hasChapterTags(): boolean {
  ensureLoaded();
  return Object.keys(chapters).length > 0 || Object.keys(stems).length > 0 || Object.keys(exams).length > 0;
}

/** Chapter metadata (subject, title) for a chapter id, if the taxonomy has it. */
export function chapterInfo(chapterId: string | null | undefined): ChapterInfo | undefined {
  if (!chapterId) return undefined;
  ensureLoaded();
  return taxonomy[chapterId];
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
  ensureLoaded();
  const stem = String(q?.question ?? q?.q ?? '');
  const qid = q?._qid || questionIdFromStem(stem);
  const byStem = qid ? lookup(qid) : undefined;
  if (byStem) return byStem;
  if (ctx?.examId && ctx.index != null) {
    const byPos = lookup(`${ctx.examId}#${ctx.index}`);
    if (byPos) return byPos;
  }
  return [];
}

/** Where a chapter's tagged questions sit: exam id → flat indices. */
export type ChapterQuestionRefs = Array<{ examId: string; indices: number[] }>;

/**
 * Every tagged question of a chapter, by paper ("<examId>" + flat indices),
 * from the per-position tags (v2 `exams`). Built once per installed file.
 * Used by the course page's "Au Bac" row (components/courses/auBac).
 */
export function questionRefsOfChapter(chapterId: string | null | undefined): ChapterQuestionRefs {
  if (!chapterId) return [];
  ensureLoaded();
  if (!refsByChapter) {
    const out: Record<string, ChapterQuestionRefs> = {};
    for (const [examId, refs] of Object.entries(exams)) {
      const here: Record<string, number[]> = {};
      refs.forEach((r, i) => {
        const id = r ? ids[r - 1] : undefined;
        if (id) (here[id] ??= []).push(i);
      });
      for (const [id, indices] of Object.entries(here)) (out[id] ??= []).push({ examId, indices });
    }
    refsByChapter = out;
  }
  return refsByChapter[chapterId] ?? [];
}

/**
 * True when a practice set can serve the tagged question at "<examId>#index"
 * (standalone and auto-gradable, per the file's practice flags). Without
 * flags (an older file) every tagged question counts.
 */
export function isPractisableRef(examId: string, index: number): boolean {
  ensureLoaded();
  return !skip?.[examId]?.has(index);
}

/**
 * The flat indices of one paper that a practice set can serve: tagged (every
 * question of a listed paper is, since the Dec 2026 pass) and not flagged in
 * `skip`. Used by the Cours tab's subject-level "Au Bac" sets
 * (components/courses/auBacSubjects) where no chapter course exists.
 */
export function practisableIndicesOfExam(examId: string): number[] {
  ensureLoaded();
  const refs = exams[examId];
  if (!refs) return [];
  const out: number[] = [];
  refs.forEach((r, i) => { if (r && !skip?.[examId]?.has(i)) out.push(i); });
  return out;
}

/**
 * Every chapter tagged on one paper (v2 per-position tags), in first-seen
 * order. Used for the mastery denominator (utils/masteryScope): the chapters
 * the filière's Bac papers actually ask.
 */
export function chaptersOfExam(examId: string): string[] {
  ensureLoaded();
  const out: string[] = [];
  for (const r of exams[examId] ?? []) {
    const id = r ? ids[r - 1] : undefined;
    if (id && !out.includes(id)) out.push(id);
  }
  return out;
}

/**
 * Practisable questions per chapter on one paper (tagged, not flagged in
 * `skip`): chapter id → count. Used by the mastery denominator
 * (utils/masteryScope) to keep only chapters a practice set can assess.
 */
export function practisableCountsOfExam(examId: string): Record<string, number> {
  ensureLoaded();
  const out: Record<string, number> = {};
  (exams[examId] ?? []).forEach((r, i) => {
    const id = r ? ids[r - 1] : undefined;
    if (id && !skip?.[examId]?.has(i)) out[id] = (out[id] ?? 0) + 1;
  });
  return out;
}
