/**
 * Entraînement du jour (Ted, 2026-12-28: "it's hard for someone to sit for 3
 * hours… answer 10 questions per day… a practice plan that may not involve
 * full exams").
 *
 * Each day, 10 real questions chosen from the skill model (utils/skills) and
 * the review pile (utils/review), built around the plan's subject of the day.
 * Up to 2 check questions of the diagnostic's "à vérifier" chapters not
 * answered since (R14 decision 1: right clears the chapter, wrong makes it
 * "à travailler"; they take weak slots, then near-mastery ones), placed 2nd
 * and 4th (R16: CHECK_PLACES, after a warm-up question). Then:
 *
 *   3  due reviews        missed questions coming back (past-exam `ex:` and
 *                         quiz-bank Révision items, one merged pile)
 *   4  weakest            the day's subject: its weakest chapters (or the
 *                         subject itself while questions carry no chapter tag)
 *   2  near mastery       "En progrès" skills closest to Maîtrisé
 *   1  maintenance        a mastered skill, least recently practised
 *
 * Interleaved (no two questions of the same chapter/subject in a row when it
 * can be helped). A mastered chapter is never served except as the one
 * maintenance item. Any slot with nothing to fill goes to the day's subject,
 * then the next subjects of the plan. Only questions the app grades on the
 * spot (isAutoGradable): MCQ, true/false, a numeric or short exact answer.
 *
 * Fresh questions first (R16): questions served in the last SEEN_DAYS days
 * (the per-student seen log, dailySeenKey) go to the back of each pool, so
 * mastery is shown on new items when the pool has alternatives. They are
 * still used when nothing else is left (the set never shrinks).
 *
 * Deterministic per student per day: the seed is uid + local date, and the
 * built set is saved locally (registerLocalExam) so reopening shows the same
 * questions. The paper runs in ExamTake in "Résultat immédiat" mode with no
 * timer; its result carries a per-subject breakdown.
 */
import { isStandaloneQuestion, CUSTOM_EXAM_PREFIX } from './customExam';
import { hashSeed, mulberry32, seededShuffle } from './seededDraw';
import { subjectDisplayName } from './examUtils';
import { chaptersOfQuestion } from '../data/questionChapters';
import {
  weakestSkillsOf, nearMasterySkillsOf, maintenanceSkillsOf, skillState, isSubjectSkillId, quizBankChapterId,
  type SkillMap, type WeakSkill,
} from './skills';
import { toPracticeCard } from './practiceCards';
import { selectSimilar, questionKey, bakedChapters, type QuestionCandidate } from './similarQuestions';
import { withSectionContext } from './questionContext';
import { reviewStep, type ReviewEntry } from './review';
import { isAutoGradable } from './gradable';

/** Entry points: the Examens row, the results nudge and Mon plan's calendar.
 *  On since R2 (2026-12-28), with the calendar and its reminders. */
export const DAILY_PRACTICE_ENABLED = true;

export const DAILY_COUNT = 10;
export const DAILY_MINUTES = 15;

/** Local calendar date "2026-12-28". */
export function localDateKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}

/** The day's paper id: same for the same student on the same day. */
export function dailyExamId(uid: string | null | undefined, date: string): string {
  return `${CUSTOM_EXAM_PREFIX}daily-${date}-${hashSeed(uid || 'guest').toString(36)}`;
}
export const isDailyExamId = (id: unknown) => String(id ?? '').startsWith(`${CUSTOM_EXAM_PREFIX}daily-`);

/**
 * The rules the day's paper was built under. A paper saved on the phone under
 * older rules (an earlier selection, before the comeback set…) is rebuilt the
 * next time it opens, unless the student already started or finished it.
 * Bump on any change to the selection.
 */
export const DAILY_RULES_VERSION = 15; // 15: shared statements travel with sub-questions, lost ones are left out; 14: each question carries its section's consigne / reading text (utils/questionContext); 13: the last Bac blanc's 3 costliest chapters lead the weak slots for 14 days (Mon Bac phase 2); 12: one chapter ≤ half the set, checks fall back to a course question of the unit, spread fill (R26); 9: "à vérifier" checks (R14); 10: checks at places 2 and 4, fresh questions first (R16); 11: no unanswerable item, questions answered in any practice set in the last 2 days swapped out (R24)

/**
 * True when a saved daily paper must be rebuilt: built under older rules (or
 * before the stamp existed) and not yet touched today (`started` = a draft
 * with answers, or the day's done flag).
 */
export function dailyNeedsRebuild(paper: any, opts: { started?: boolean } = {}): boolean {
  if (!paper?.sections?.length) return true;
  if (opts.started) return false;
  return Number(paper?.rules_version ?? 0) < DAILY_RULES_VERSION;
}

/**
 * The day's set counts as done (plan day ticked, reminder silenced) only when
 * at least half its questions were really answered (checked, not skipped):
 * opening it and tapping "Passer" through is not a day of work.
 */
export function dailyCountsAsDone(answered: number, total: number): boolean {
  return total > 0 && answered * 2 >= total;
}

/**
 * The day's done record (R26): the score counts ANSWERED questions only, so
 * a "Passer" or an unreached question never reads as wrong ("7/8 justes", not
 * "7/10"). `size` keeps the paper's length.
 */
export function dailyDoneRecord({ examId, correct, answered, size, at = Date.now() }: {
  examId: string; correct: number; answered: number; size: number; at?: number;
}): { examId: string; correct: number; total: number; size: number; pct: number; at: number } {
  const total = Math.max(0, Math.round(answered));
  const ok = Math.max(0, Math.min(total, Math.round(correct)));
  return { examId, correct: ok, total, size: Math.max(total, Math.round(size)), pct: total ? Math.round((ok / total) * 100) : 0, at };
}

// ── Comeback: "On reprend" ───────────────────────────────────────────────────

/** Questions in the comeback set, after COMEBACK_AFTER_MISSED missed plan days. */
export const COMEBACK_COUNT = 5;
export const COMEBACK_AFTER_MISSED = 2;

const shiftDay = (iso: string, n: number) => {
  const [y, m, d] = iso.split('-').map(Number);
  return localDateKey(new Date(y, m - 1, d + n));
};
const isSunday = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).getDay() === 0; };

/**
 * Plan days missed in a row just before `today`: walking back from yesterday,
 * Sundays (rest) are stepped over, a done day stops the count, and so does the
 * plan's first day (`start`): days before the plan existed were never missed.
 * Capped at 14 so a long absence doesn't walk back forever.
 */
export function missedPlanDays({ done, today, start }: { done: Record<string, unknown>; today: string; start?: string | null }): number {
  if (!start || start >= today) return 0;
  let missed = 0;
  for (let i = 1; i <= 14; i++) {
    const day = shiftDay(today, -i);
    if (day < start) break;
    if (isSunday(day)) continue;
    if (done?.[day]) break;
    missed += 1;
  }
  return missed;
}

/** Back after 2+ missed plan days: today's set is the short "On reprend". */
export const isComebackDay = (input: Parameters<typeof missedPlanDays>[0]) => missedPlanDays(input) >= COMEBACK_AFTER_MISSED;

// ── Reviews: the same question, or one like it ───────────────────────────────

/**
 * What the daily serves for a due past-exam mistake: the question itself
 * while the student is on the first rungs, and from the 3-day return on
 * (review step 2+) a question LIKE it (same chapter, else same subject) so the
 * ladder checks the skill, not the memory of one answer. The stand-in carries
 * `_reviewFor` so its outcome climbs the missed question's ladder. Falls back
 * to the original when the pool has nothing like it.
 */
export function reviewStandIn({ id, entry, original, pool, seed, exclude, force = false }: {
  id: string;
  /** Use a question like it whatever the review step (R24: the original was answered in the last 2 days). */
  force?: boolean;
  entry: ReviewEntry | undefined;
  original: DailyCandidate;
  pool: DailyCandidate[];
  seed: string;
  exclude?: Set<string>;
}): DailyCandidate {
  if (reviewStep(entry) < 2 && !force) return original;
  const asCand = (c: DailyCandidate): QuestionCandidate => ({ q: c.q, examId: c.examId, subject: c.subject });
  const usable = pool.filter((c) => isDailyQuestion(c.q));
  const [sib] = selectSimilar(asCand(original), usable.map(asCand), { n: 1, seed, exclude });
  if (!sib) return original;
  return { subject: sib.subject || original.subject, examId: sib.examId, q: { ...sib.q, _reviewFor: id } };
}

/** Local "done" flag for a day (works for guests and offline). */
export const dailyDoneKey = (uid: string | null | undefined, date: string) => `edlight:daily:${uid || 'guest'}:${date}`;

/** The day's mix for the default 10 questions. */
export const DAILY_MIX = { review: 3, weak: 4, near: 2, maintenance: 1 } as const;
export type DailyMix = { review: number; weak: number; near: number; maintenance: number };

/** Shortest and longest daily set. */
export const DAILY_COUNT_RANGE = { min: 5, max: 30 } as const;
/** About 1.5 min a question. */
export const MINUTES_PER_QUESTION = 1.5;

/**
 * Questions in the day's set for the student's "Temps par jour" (Profil):
 * 10 min ≈ 7, 15 ≈ 10, 20 ≈ 13, 30 ≈ 20, 45+ = 30 (cap). Unset: 10.
 */
export function dailyCountForMinutes(minutes: number | null | undefined): number {
  const m = Number(minutes);
  if (!Number.isFinite(m) || m <= 0) return DAILY_COUNT;
  return Math.max(DAILY_COUNT_RANGE.min, Math.min(DAILY_COUNT_RANGE.max, Math.round(m / MINUTES_PER_QUESTION)));
}

/** Minutes a set of `count` questions takes (the label beside it). */
export const dailyMinutesFor = (count: number) => (count === DAILY_COUNT ? DAILY_MINUTES : Math.round(count * MINUTES_PER_QUESTION));

/**
 * ONE source for the size of today's Entraînement du jour, wherever it is
 * shown (Home hero, Examens row, Mon plan, the bar): what useDailyPractice
 * says today's set holds (`todayCount` / `todayMinutes`: "Temps par jour",
 * the short "On reprend" set after missed days), else its usual size
 * (`count` / `minutes`), else the default 10 / 15. Pass `cal.daily`.
 */
export type DailySize = { count: number; minutes: number };
export function todayDailySize(daily?: { todayCount?: number; todayMinutes?: number; count?: number; minutes?: number } | null): DailySize {
  const pos = (x: unknown) => (typeof x === 'number' && Number.isFinite(x) && x > 0 ? Math.round(x) : 0);
  const count = pos(daily?.todayCount) || pos(daily?.count) || DAILY_COUNT;
  const minutes = (pos(daily?.todayCount) ? pos(daily?.todayMinutes) : pos(daily?.minutes)) || dailyMinutesFor(count);
  return { count, minutes };
}

/**
 * Where useDailyPractice keeps the usual size of the student's set
 * ({ count, minutes }), for the reminder scheduled without a plan.
 */
export const dailySizeKey = (uid: string | null | undefined) => `edlight:daily-size:${uid || 'guest'}`;

/** A stored size ({ count, minutes }), or the default 10 / 15 when missing or unreadable. */
export function parseDailySize(raw: string | null | undefined): DailySize {
  try {
    const v = raw ? JSON.parse(raw) : null;
    return todayDailySize(v && typeof v === 'object' ? { count: Number(v.count), minutes: Number(v.minutes) } : null);
  } catch {
    return todayDailySize(null);
  }
}

/** "10 questions / 15 min" (Kreyòl "10 kesyon / 15 min"): the daily's size as one meta line. */
export function dailySizeLabel(size: DailySize, ht?: boolean): string {
  return ht ? `${size.count} kesyon / ${size.minutes} min` : `${size.count} questions / ${size.minutes} min`;
}

/** The 3 / 4 / 2 / 1 mix scaled to `count` (10 → exactly DAILY_MIX). */
export function dailyMix(count: number = DAILY_COUNT): DailyMix {
  const n = Math.max(1, Math.round(count));
  if (n === DAILY_COUNT) return { ...DAILY_MIX };
  const review = Math.round(n * 0.3);
  const near = Math.round(n * 0.2);
  const maintenance = n >= 7 ? Math.max(1, Math.round(n * 0.1)) : 0;
  return { review, near, maintenance, weak: Math.max(1, n - review - near - maintenance) };
}

// ── Which questions the daily may hold ───────────────────────────────────────

// isAutoGradable lives in utils/gradable (one rule for every practice set).
export { isAutoGradable } from './gradable';

/** Usable in the daily: standalone (no figure, no passage) and auto-gradable. */
export const isDailyQuestion = (q: any, section?: any) => isStandaloneQuestion(q, section) && isAutoGradable(q);

/**
 * A quiz-bank Révision item as an exam question (multiple choice with letter
 * keys), credited back to its review entry (`_reviewFor`) and its chapter.
 * Without `reviewId` (R26: a check's course question) it keeps the row id as
 * its question id (`_qid`), so the answer reaches the chapter like a quiz.
 * Null when the row has no gradable key.
 */
export function quizRowAsExamQuestion(row: any, reviewId?: string): any | null {
  const card = toPracticeCard(row, 0);
  if (!card || card.gradable === false || card.correctIndex < 0) return null;
  const letters = 'abcdefgh';
  const options: Record<string, string> = {};
  card.options.slice(0, letters.length).forEach((o, i) => { options[letters[i]] = o; });
  const code = String(row?.subject_code ?? row?.course_code ?? '');
  const chapter = quizBankChapterId(code, row?.unit_no ?? row?.Chapter_Number);
  return {
    type: 'multiple_choice',
    question: card.question,
    options,
    correct: letters[card.correctIndex],
    points: 1,
    ...(card.explanation ? { explanation: card.explanation } : {}),
    ...(chapter ? { chapter } : {}),
    ...(reviewId ? { _reviewFor: reviewId } : row?.id ? { _qid: String(row.id) } : {}),
  };
}

// ── What to practise, from the skill model ───────────────────────────────────

export type DailyTarget = { subject: string; chapterId?: string };
/** Check questions at the start of a daily, at most (R14 decision 1). */
export const DAILY_CHECK_MAX = 2;
/** Where the checks go in the paper (0-based): 2nd and 4th (R16 decision 3). */
export const CHECK_PLACES: readonly number[] = [1, 3];
/** R26: one chapter holds at most this share of a daily (5 of 10). */
export const CHAPTER_SHARE_MAX = 0.5;

// ── Seen log: questions served in the last SEEN_DAYS days (R16) ──────────────
export const SEEN_DAYS = 14;
/** At most this many ids kept (the newest), whatever their age. */
export const SEEN_CAP = 600;
/** Per student ('guest' when signed out). JSON { [questionKey]: servedAtMs }. */
export const dailySeenKey = (uid: string | null | undefined) => `edlight:daily-seen:${uid || 'guest'}`;
export type SeenLog = Record<string, number>;

/** A stored seen log without entries older than SEEN_DAYS (empty when unreadable). */
export function parseSeenLog(raw: string | null | undefined, now: number = Date.now()): SeenLog {
  try {
    const v = raw ? JSON.parse(raw) : null;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return {};
    return pruneSeenLog(v as SeenLog, now);
  } catch {
    return {};
  }
}

function pruneSeenLog(log: SeenLog, now: number): SeenLog {
  const since = now - SEEN_DAYS * 86_400_000;
  const kept = Object.entries(log)
    .filter(([k, t]) => !!k && typeof t === 'number' && Number.isFinite(t) && t >= since)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, SEEN_CAP);
  return Object.fromEntries(kept);
}

/** `log` plus the question ids of `exam` served at `now`, pruned and capped. */
export function recordSeen(log: SeenLog, exam: any, now: number = Date.now()): SeenLog {
  const next: SeenLog = { ...log };
  for (const sec of exam?.sections ?? []) for (const q of sec?.questions ?? []) {
    const k = questionKey(q);
    if (k) next[k] = now;
  }
  return pruneSeenLog(next, now);
}

/**
 * The ids of a seen log, for buildDailyExam's `seen`: served in a daily, or
 * answered in any practice set (the `a|` entries, recordAnswered).
 */
export const seenSet = (log: SeenLog, now: number = Date.now()): Set<string> =>
  new Set(Object.keys(pruneSeenLog(log, now)).map((k) => (k.startsWith(ANSWERED) ? k.slice(ANSWERED.length) : k)));

// ── One answer log for every practice set (R24) ──────────────────────────────
// The same stored log also keeps, as `a|<questionKey>`, the moment a question
// was ANSWERED in any practice set: the daily, a weak or chapter set, Au Bac,
// "3 de plus", re-asks and re-tests. Serving it again minutes later is recall
// from working memory, not retrieval (R23 review B), so the daily swaps out a
// question answered in the last RECENT_ANSWER_DAYS days when it has another.
const ANSWERED = 'a|';
export const RECENT_ANSWER_DAYS = 2;

/** `log` plus `keys` answered at `now` (pruned and capped like the served ids). */
export function recordAnswered(log: SeenLog, keys: Iterable<string>, now: number = Date.now()): SeenLog {
  const next: SeenLog = { ...log };
  for (const k of keys) if (k) next[`${ANSWERED}${k}`] = now;
  return pruneSeenLog(next, now);
}

/** When `key` was last answered in a practice set (ms), else null. */
export function answeredAt(log: SeenLog, key: string): number | null {
  const t = log?.[`${ANSWERED}${key}`];
  return typeof t === 'number' && Number.isFinite(t) ? t : null;
}

/** Ids answered in a practice set in the last RECENT_ANSWER_DAYS days (after `since` when given). */
export function recentlyAnswered(log: SeenLog, now: number = Date.now(), since = 0): Set<string> {
  const from = Math.max(since, now - RECENT_ANSWER_DAYS * 86_400_000);
  const out = new Set<string>();
  for (const [k, t] of Object.entries(log ?? {})) {
    if (k.startsWith(ANSWERED) && typeof t === 'number' && t >= from) out.add(k.slice(ANSWERED.length));
  }
  return out;
}

/**
 * Flat indices of a built daily to swap: answered elsewhere in the last 2 days
 * after the paper was built (`builtAt`), and not answered in the paper itself
 * (`answeredHere`, the draft's answer indices).
 */
export function staleDailyIndices(paper: any, log: SeenLog, { now = Date.now(), builtAt = 0, answeredHere }: { now?: number; builtAt?: number; answeredHere?: ReadonlySet<number> } = {}): number[] {
  const recent = recentlyAnswered(log, now, builtAt);
  if (!recent.size) return [];
  const out: number[] = [];
  let i = 0;
  for (const sec of paper?.sections ?? []) for (const q of sec?.questions ?? []) {
    if (!answeredHere?.has(i) && recent.has(questionKey(q))) out.push(i);
    i++;
  }
  return out;
}

/**
 * `paper` with the questions at flat `indices` replaced, in place, by
 * questions of `fresh` (a daily built just now) that the paper does not hold
 * and that were not answered recently: same CHAPTER first, then the same
 * subject (section), then any (R26). Positions do not move, so a draft's
 * answers keep their indices, and the length never changes: a question with
 * no replacement stays.
 */
export function swapDailyQuestions(
  paper: any, indices: number[], fresh: any, recent: ReadonlySet<string> = new Set(),
  chaptersOf: (q: any) => string[] = (q) => chaptersOfQuestion(q, { examId: q?._source?.exam_id }),
): { paper: any; swapped: number } {
  if (!indices.length || !paper?.sections?.length) return { paper, swapped: 0 };
  const held = new Set<string>();
  for (const sec of paper.sections) for (const q of sec?.questions ?? []) held.add(questionKey(q));
  const spare: { title: string; q: any }[] = [];
  for (const sec of fresh?.sections ?? []) for (const q of sec?.questions ?? []) {
    const k = questionKey(q);
    if (!held.has(k) && !recent.has(k)) spare.push({ title: String(sec?.section_title ?? ''), q });
  }
  const todo = new Set(indices);
  let swapped = 0;
  let i = 0;
  const sections = paper.sections.map((sec: any) => ({
    ...sec,
    questions: (sec?.questions ?? []).map((q: any) => {
      const at = i++;
      if (!todo.has(at) || !spare.length) return q;
      const chapters = chaptersOf(q);
      const sameChapter = chapters.length ? spare.findIndex((x) => chaptersOf(x.q).some((ch) => chapters.includes(ch))) : -1;
      const sameSubject = spare.findIndex((x) => x.title === String(sec?.section_title ?? ''));
      const j = sameChapter >= 0 ? sameChapter : sameSubject;
      const [pick] = spare.splice(j >= 0 ? j : 0, 1);
      swapped++;
      return { ...pick.q, number: q.number, points: Number(pick.q.points) > 0 ? Number(pick.q.points) : 1, ...(q._slot ? { _slot: q._slot } : {}) };
    }),
  }));
  return swapped ? { paper: { ...paper, sections }, swapped } : { paper, swapped: 0 };
}
export type DailySkillPlan = {
  /** "À vérifier" chapters to check first, one question each (at most DAILY_CHECK_MAX). */
  check: DailyTarget[];
  weak: DailyTarget[];
  near: DailyTarget[];
  maintenance: DailyTarget[];
  /** Mastered chapters, and subjects mastered as a whole (subject-level skill). */
  mastered: { chapters: Set<string>; subjects: Set<string> };
};

const targetOf = (w: WeakSkill, normalize: (s: string) => string): DailyTarget | null => {
  const subject = w.subject ? normalize(w.subject) : '';
  if (!subject) return null;
  return w.chapterId ? { subject, chapterId: w.chapterId } : { subject };
};

/**
 * The day's targets from the skill map. `lead` is the plan's subject of the
 * day: the weak slots are its weakest chapters (any "À travailler", then "À
 * rafraîchir", "En progrès", and chapters with a miss); near-mastery prefers
 * it too. Only subjects that have questions (`available`).
 */
export function dailySkillPlan({ skills, lead, available, normalize = (s) => s, now = Date.now(), count = DAILY_COUNT, exclude, checks = [], promoted = [], focus = [] }: {
  skills: SkillMap;
  /**
   * The last Bac blanc's costliest chapters (parseBacBlancFocus, 14 days):
   * right after the promoted checks in the weak slots, whatever the day's
   * subject. buildDailyExam still keeps one chapter to half the set (R26).
   */
  focus?: DailyTarget[];
  /**
   * Chapters the weak / near / maintenance slots must not target: the
   * diagnostic's "à vérifier" chapters before their check
   * (utils/diagnosticSummary pendingVerifyChapters).
   */
  exclude?: ReadonlySet<string>;
  /**
   * The pending "à vérifier" chapters (pendingVerifyTargets), weakest first:
   * the first DAILY_CHECK_MAX of an available subject open the day.
   */
  checks?: DailyTarget[];
  /**
   * "À vérifier" chapters whose check was missed (promotedVerifyTargets):
   * "à travailler", first in the weak slots whatever the day's subject.
   */
  promoted?: DailyTarget[];
  lead: string;
  available: string[];
  normalize?: (s: string) => string;
  now?: number;
  /** Length of the day's set (dailyCountForMinutes). */
  count?: number;
}): DailySkillPlan {
  const mix = dailyMix(count);
  const avail = new Set(available);
  const ok = (t: DailyTarget | null): t is DailyTarget => !!t && avail.has(t.subject) && !(t.chapterId && exclude?.has(t.chapterId));
  const same = (a: DailyTarget, b: DailyTarget) => a.subject === b.subject && a.chapterId === b.chapterId;
  const check = checks.filter((t) => !!t?.chapterId && avail.has(t.subject))
    .filter((t, i, a) => a.findIndex((x) => same(x, t)) === i).slice(0, DAILY_CHECK_MAX);
  const lifted = promoted.filter((t) => !!t?.chapterId && ok(t));
  // Bac blanc focus (any subject, after the missed checks): skipped once mastered.
  const focused = focus.filter((t) => !!t?.chapterId && ok(t) && !isMasteredChapter(skills, t.chapterId as string, now));
  const weak = [...lifted, ...focused, ...weakestSkillsOf(skills, 50, { includeNew: true, now })
    .map((w) => targetOf(w, normalize)).filter(ok).filter((t) => t.subject === lead)]
    .filter((t, i, a) => a.findIndex((x) => same(x, t)) === i)
    .slice(0, mix.weak);
  const nearAll = nearMasterySkillsOf(skills, 50, now).map((w) => targetOf(w, normalize)).filter(ok);
  const near = [...nearAll.filter((t) => t.subject === lead), ...nearAll.filter((t) => t.subject !== lead)]
    .filter((t) => !weak.some((x) => x.subject === t.subject && x.chapterId === t.chapterId))
    .slice(0, mix.near);
  const maintenance = maintenanceSkillsOf(skills, 50, now).map((w) => targetOf(w, normalize)).filter(ok).slice(0, mix.maintenance);
  const mastered = { chapters: new Set<string>(), subjects: new Set<string>() };
  for (const [id, rec] of Object.entries(skills ?? {})) {
    if (!rec || skillState(rec, now, id) !== 'mastered') continue;
    if (isSubjectSkillId(id)) mastered.subjects.add(normalize(id.slice(5)));
    else mastered.chapters.add(rec.chapterId ?? id);
  }
  return { check, weak, near, maintenance, mastered };
}

function isMasteredChapter(skills: SkillMap, chapterId: string, now: number): boolean {
  for (const [id, rec] of Object.entries(skills ?? {})) {
    if (!rec || isSubjectSkillId(id) || (rec.chapterId ?? id) !== chapterId) continue;
    if (skillState(rec, now, id) === 'mastered') return true;
  }
  return false;
}

// ── Bac blanc focus (Mon Bac phase 2) ────────────────────────────────────────

/** How long a Bac blanc's "À retravailler" chapters lead the daily. */
export const BACBLANC_FOCUS_DAYS = 14;
export const bacBlancFocusKey = (uid: string | null | undefined) => `edlight:bacblanc-focus:${uid || 'guest'}`;
export type BacBlancFocusRecord = { savedAtMs: number; chapters: Array<{ subject: string; chapterId: string }> };

/** The stored record → the daily's focus targets; [] when absent, unreadable or older than 14 days. */
export function parseBacBlancFocus(raw: string | null | undefined, now: number = Date.now(), normalize: (s: string) => string = (s) => s): DailyTarget[] {
  if (!raw) return [];
  let rec: BacBlancFocusRecord | null = null;
  try { rec = JSON.parse(raw); } catch { return []; }
  const at = Number(rec?.savedAtMs);
  if (!Number.isFinite(at) || now - at > BACBLANC_FOCUS_DAYS * 86_400_000 || now < at - 86_400_000) return [];
  return (Array.isArray(rec?.chapters) ? rec!.chapters : [])
    .filter((c) => c && typeof c.chapterId === 'string' && c.chapterId && typeof c.subject === 'string' && c.subject)
    .slice(0, 3)
    .map((c) => ({ subject: normalize(c.subject), chapterId: c.chapterId }));
}

/** `index`: the question's flat index in its paper, when known (position-tagged chapters need it). */
/**
 * The diagnostic result day's set (R26): the day's plan with the weakest
 * chapter (`target`) first in the weak slots, unless it is itself a pending
 * check. buildDailyExam then keeps it to half the set, runs the checks and
 * spreads the rest over other chapters, like any daily.
 */
export function weakSetPlan(base: DailySkillPlan, target: DailyTarget): DailySkillPlan {
  if (!target.chapterId || base.check.some((t) => t.chapterId === target.chapterId)) return base;
  return { ...base, weak: [target, ...base.weak.filter((w) => w.chapterId !== target.chapterId)] };
}

export type DailyCandidate = { subject: string; q: any; examId: string; index?: number };
type Slot = 'check' | 'review' | 'weak' | 'near' | 'maintenance' | 'fill';

const keyOf = (c: DailyCandidate) => String(c.q?.question ?? '').trim().slice(0, 160);

/** Slot order for interleaving: reviews, weak work and quick wins alternate. */
const PATTERN: Slot[] = ['weak', 'review', 'near', 'weak', 'review', 'weak', 'maintenance', 'near', 'review', 'weak'];

/**
 * Reorder so no two neighbours share a chapter (or subject, when untagged)
 * when another order exists: at each place, the first remaining item whose
 * key differs from the previous one. Deterministic; keeps the order otherwise.
 */
export function interleave<T>(items: T[], keyOfItem: (x: T) => string): T[] {
  const rest = [...items];
  const out: T[] = [];
  while (rest.length) {
    const prev = out.length ? keyOfItem(out[out.length - 1]) : null;
    // Prefer an item whose key is the most frequent among the rest, so a
    // dominant key gets spread instead of piling up at the end.
    const counts = new Map<string, number>();
    for (const x of rest) counts.set(keyOfItem(x), (counts.get(keyOfItem(x)) ?? 0) + 1);
    let pick = -1;
    let best = -1;
    rest.forEach((x, i) => {
      const k = keyOfItem(x);
      if (k === prev) return;
      const c = counts.get(k) ?? 0;
      if (c > best) { best = c; pick = i; }
    });
    if (pick < 0) pick = 0;
    out.push(rest.splice(pick, 1)[0]);
  }
  return out;
}

/**
 * Assemble the day's paper. Pure and seeded.
 *
 *   pools     standalone candidates per subject (filtered here: isDailyQuestion)
 *   reviews   rebuilt due review items, most urgent first (at most 3 used)
 *   plan      dailySkillPlan for the day (its `check` chapters open the
 *             paper, one question each, when the pools hold one)
 *   lead      the plan's subject of the day; `fallback` the next ones
 *   chaptersOf  a candidate's chapter ids (default: data/questionChapters)
 *   seen      question ids (questionKey) served in the last SEEN_DAYS days:
 *             tried last within each pool, never dropped
 *   recent    ids answered in any practice set in the last 2 days: after
 *             the seen ones (R24)
 */
export function buildDailyExam({
  pools, reviews = [], plan, lead, fallback = [], seed, examId, count = DAILY_COUNT, title = 'Entraînement du jour', level,
  chaptersOf = (c: DailyCandidate) => chaptersOfQuestion(c.q, { examId: c.examId, index: c.q?._source?.exam_id ? undefined : c.index }), comeback = false, seen: seenIn, recent, checkPools,
}: {
  pools: Record<string, DailyCandidate[]>;
  reviews?: DailyCandidate[];
  plan: DailySkillPlan;
  lead: string;
  fallback?: string[];
  seed: string;
  examId: string;
  count?: number;
  title?: string;
  level: string;
  chaptersOf?: (c: DailyCandidate) => string[];
  /** Back after missed days: the short "On reprend" set (COMEBACK_COUNT, at most `count`). */
  comeback?: boolean;
  /** Recently served question ids (seenSet): fresh questions are preferred. */
  seen?: ReadonlySet<string>;
  /** Answered in a practice set in the last 2 days (recentlyAnswered): tried after every other question. */
  recent?: ReadonlySet<string>;
  /** Course (quiz-bank) questions per "à vérifier" chapter id: the check's fallback when no paper question fits (R26). */
  checkPools?: Record<string, DailyCandidate[]>;
}): any {
  if (comeback) count = Math.min(count, COMEBACK_COUNT);
  // A question answered in the last 2 days counts as seen too, and goes after
  // the ones only seen (R24): it is used only when nothing else fits.
  const seen: ReadonlySet<string> | undefined = recent?.size ? new Set([...(seenIn ?? []), ...recent]) : seenIn;
  const rng = mulberry32(hashSeed(`daily:${seed}`));
  const mix = { ...dailyMix(count) };
  const used = new Set<string>();
  const queues: Record<string, DailyCandidate[]> = {};
  for (const s of Object.keys(pools).sort()) {
    const shuffled = seededShuffle(pools[s].filter((c) => isDailyQuestion(c.q)), rng);
    // Fresh first, recently seen after (stable): every pick below takes the
    // first match, so a seen question is used only when no fresh one fits.
    queues[s] = seen?.size
      ? [
        ...shuffled.filter((c) => !seen.has(questionKey(c.q))),
        ...shuffled.filter((c) => seen.has(questionKey(c.q)) && !recent?.has(questionKey(c.q))),
        ...shuffled.filter((c) => !!recent?.has(questionKey(c.q))),
      ]
      : shuffled;
  }
  const isMastered = (c: DailyCandidate) => {
    const ch = chaptersOf(c);
    return ch.length ? ch.some((x) => plan.mastered.chapters.has(x)) : plan.mastered.subjects.has(c.subject);
  };
  // R26: one chapter holds at most half the set (CHAPTER_SHARE_MAX). Lifted
  // only at the very end, when nothing else can bring the set to its length.
  const cap = Math.max(1, Math.floor(count * CHAPTER_SHARE_MAX));
  const perChapter = new Map<string, number>();
  let relaxed = false;
  const capOk = (c: DailyCandidate) => relaxed || chaptersOf(c).every((ch) => (perChapter.get(ch) ?? 0) < cap);
  const topicOf = (c: DailyCandidate) => chaptersOf(c)[0] ?? `subj:${c.subject}`;
  const perTopic = new Map<string, number>();
  const picked: { c: DailyCandidate; slot: Slot }[] = [];
  const push = (c: DailyCandidate, slot: Slot) => {
    used.add(keyOf(c));
    for (const ch of chaptersOf(c)) perChapter.set(ch, (perChapter.get(ch) ?? 0) + 1);
    perTopic.set(topicOf(c), (perTopic.get(topicOf(c)) ?? 0) + 1);
    picked.push({ c, slot });
  };
  const isFresh = (c: DailyCandidate) => !seen?.has(questionKey(c.q));
  /** First unused candidate of `t`: its chapter when it has one, else any non-mastered question of its subject. */
  const take = (t: DailyTarget, allowMastered = false): DailyCandidate | null => {
    const list = queues[t.subject] ?? [];
    const pickAt = (i: number) => list.splice(i, 1)[0];
    if (t.chapterId) {
      const i = list.findIndex((c) => !used.has(keyOf(c)) && capOk(c) && chaptersOf(c).includes(t.chapterId!));
      if (i >= 0) return pickAt(i);
      if (allowMastered) return null; // a maintenance check must be the mastered chapter itself
    }
    const i = list.findIndex((c) => !used.has(keyOf(c)) && capOk(c) && (allowMastered || !isMastered(c)));
    return i >= 0 ? pickAt(i) : null;
  };
  /**
   * R26, spaced and interleaved: an unused question of `subject` from the
   * chapter the set holds least of (a chapter not in it yet first), so the
   * fill spreads over other chapters before repeating one. Queue order
   * (fresh first) breaks ties.
   */
  const takeSpread = (subject: string, { freshOnly = false, allowMastered = false } = {}): DailyCandidate | null => {
    const list = queues[subject] ?? [];
    let best = -1;
    let bestN = Infinity;
    list.forEach((c, i) => {
      if (used.has(keyOf(c)) || !capOk(c) || (!allowMastered && isMastered(c)) || (freshOnly && !isFresh(c))) return;
      const n = perTopic.get(topicOf(c)) ?? 0;
      if (n < bestN) { bestN = n; best = i; }
    });
    return best >= 0 ? list.splice(best, 1)[0] : null;
  };

  // 0. The diagnostic's "à vérifier" checks always run (R26): a question of
  // that very chapter from the papers, else a course question of that unit
  // (`checkPools`: the quiz bank), never a stand-in from another chapter.
  // A chapter with neither is reported (`checks_missing`) so the app can drop
  // it from the plan instead of leaving it "à vérifier" forever.
  const missing: string[] = [];
  for (const t of (plan.check ?? []).slice(0, DAILY_CHECK_MAX)) {
    if (picked.length >= count || !t.chapterId) continue;
    const ofChapter = (c: DailyCandidate) => !used.has(keyOf(c)) && chaptersOf(c).includes(t.chapterId!);
    const list = queues[t.subject] ?? [];
    const i = list.findIndex(ofChapter);
    let c: DailyCandidate | null = i >= 0 ? list.splice(i, 1)[0] : null;
    if (!c) {
      const course = (checkPools?.[t.chapterId] ?? []).filter((x) => isDailyQuestion(x.q));
      c = course.find((x) => ofChapter(x) && isFresh(x)) ?? course.find(ofChapter) ?? null;
    }
    if (!c) { missing.push(t.chapterId); continue; }
    push(c, 'check');
    if (mix.weak > 1) mix.weak -= 1;
    else if (mix.near > 0) mix.near -= 1;
    else if (mix.review > 0) mix.review -= 1;
    else if (mix.maintenance > 0) mix.maintenance -= 1;
  }
  const checks = picked.length;
  // 1. Reviews: the due pile, most urgent first (within the chapter cap).
  for (const c of reviews) {
    if (picked.filter((p) => p.slot === 'review').length >= mix.review) break;
    if (!isAutoGradable(c.q) || used.has(keyOf(c)) || !capOk(c)) continue;
    push({ ...c, q: { ...c.q, _retry: true } }, 'review');
  }
  const fillTargets = (targets: DailyTarget[], n: number, slot: Slot, allowMastered = false) => {
    let got = 0;
    for (const t of targets) {
      if (got >= n) break;
      const c = take(t, allowMastered);
      if (c) { push(c, slot); got++; }
    }
    return got;
  };
  // 2. The day's subject: its weakest chapters take the weak slots (one each,
  // then round robin, within the chapter cap); slots they cannot fill go to
  // other chapters of the subject, spread (R26).
  const weakTargets = plan.weak.length ? plan.weak : [{ subject: lead }];
  let weakGot = fillTargets(weakTargets, mix.weak, 'weak');
  let progressed = true;
  while (weakGot < mix.weak && progressed) {
    progressed = false;
    for (const t of weakTargets) {
      if (weakGot >= mix.weak) break;
      const c = take(t);
      if (c) { push(c, 'weak'); weakGot++; progressed = true; }
    }
  }
  for (const freshOnly of seen?.size ? [true, false] : [false]) {
    while (weakGot < mix.weak) {
      const c = takeSpread(lead, { freshOnly });
      if (!c) break;
      push(c, 'weak'); weakGot++;
    }
  }
  // 3. Quick wins and 4. one maintenance check.
  fillTargets(plan.near, mix.near, 'near');
  fillTargets(plan.maintenance, mix.maintenance, 'maintenance', true);
  // Anything short (R26: from other chapters before a weak one repeats): the
  // day's subject spread over its chapters (the least-held first), then the
  // plan's next subjects (never mastered); fresh questions before a recently
  // seen one. Last resorts, in order, so the set always has its length: the
  // chapter cap is lifted, then a mastered chapter may be used.
  const order = [lead, ...fallback, ...Object.keys(queues)].filter((s, i, a) => s && a.indexOf(s) === i);
  const fill = (opts: { freshOnly?: boolean; allowMastered?: boolean }) => {
    let more = true;
    while (picked.length < count && more) {
      more = false;
      for (const s of order) {
        if (picked.length >= count) break;
        const c = takeSpread(s, opts);
        if (c) { push(c, 'fill'); more = true; if (s === lead) break; }
      }
    }
  };
  if (seen?.size) fill({ freshOnly: true });
  fill({});
  if (picked.length < count) { relaxed = true; fill({}); }
  if (picked.length < count) fill({ allowMastered: true });

  // Interleave: the slot pattern first, then no two neighbours on one chapter.
  const bySlot = (slot: Slot) => picked.filter((p) => p.slot === slot);
  const buckets: Record<Slot, { c: DailyCandidate; slot: Slot }[]> = {
    check: [], review: bySlot('review'), weak: bySlot('weak'), near: bySlot('near'), maintenance: bySlot('maintenance'), fill: bySlot('fill'),
  };
  const ordered: { c: DailyCandidate; slot: Slot }[] = [];
  for (let i = 0; i < Math.max(count, PATTERN.length); i++) { const x = buckets[PATTERN[i % PATTERN.length]].shift(); if (x) ordered.push(x); }
  for (const slot of ['weak', 'fill', 'near', 'review', 'maintenance'] as Slot[]) ordered.push(...buckets[slot]);
  const topic = (p: { c: DailyCandidate }) => topicOf(p.c);
  // The rest interleaves; the checks go 2nd and 4th (CHECK_PLACES), in the
  // order they were picked (earlier when the paper is shorter).
  const final = interleave(ordered.slice(0, Math.max(0, count - checks)), topic);
  bySlot('check').forEach((x, i) => final.splice(Math.min(CHECK_PLACES[i] ?? final.length, final.length), 0, x));

  // Consecutive questions of one subject share a section (the section names
  // the subject, which the result's per-subject breakdown reads).
  const sections: any[] = [];
  final.forEach(({ c, slot }, i) => {
    const title = subjectDisplayName(c.subject);
    let sec = sections[sections.length - 1];
    if (!sec || sec.section_title !== title) { sec = { section_title: title, instructions: '', questions: [] }; sections.push(sec); }
    sec.questions.push({
      ...c.q,
      number: i + 1,
      points: Number(c.q.points) > 0 ? Number(c.q.points) : 1,
      _source: { exam_id: c.q?._source?.exam_id ?? c.examId },
      _slot: slot,
      ...bakedChapters(c),
    });
  });
  const subjects = Array.from(new Set(final.map((p) => p.c.subject)));
  return {
    exam_id: examId,
    exam_title: title,
    subject: subjects.join(', '),
    level: level === 'terminale' ? 'baccalaureat' : level === 'university' ? 'universite' : level === '9e' ? '9eme_af' : level,
    duration_minutes: null, // no clock: about 15 min at the student's pace
    total_points: sections.reduce((n, s) => n + s.questions.reduce((m: number, q: any) => m + q.points, 0), 0),
    tracks: ['ALL'],
    custom: true,
    daily: true,
    rules_version: DAILY_RULES_VERSION,
    ...(comeback ? { comeback: true } : {}),
    ...(missing.length ? { checks_missing: missing } : {}),
    lead,
    sections,
  };
}

/** Standalone questions of a fetched paper, as candidates. */
export function candidatesFromPaper(paper: any, subject: string): DailyCandidate[] {
  const examId = String(paper?.exam_id ?? paper?.id ?? '');
  const out: DailyCandidate[] = [];
  let index = 0;
  for (const sec of paper?.sections || []) {
    for (const q of sec?.questions || []) {
      // The section's consigne / reading text travel with the copy (utils/questionContext).
      if (isStandaloneQuestion(q, sec)) out.push({ subject, q: withSectionContext(q, sec), examId, index });
      index += 1;
    }
  }
  return out;
}

// ── Progression nudge: "Prêt pour un examen blanc de Mathématiques" ──────────
/** One place for the thresholds (Ted: practise enough before a real exam). */
export const MOCK_READY = { minQuestions: 30, minCorrect: 0.6, windowDays: 14 } as const;

export type MockReadiness = { questions: number; correct: number; rate: number; ready: boolean };

/**
 * Practice questions answered per subject over the last `windowDays`, from
 * the per-subject breakdowns saved with daily / mixed results and from
 * single-subject custom papers. Ready when ≥ 30 questions at ≥ 60 % correct.
 */
export function mockReadinessBySubject(results: any[], normalize: (raw: string) => string, now = Date.now()): Record<string, MockReadiness> {
  const since = now - MOCK_READY.windowDays * 86_400_000;
  const acc: Record<string, { q: number; c: number }> = {};
  for (const r of results || []) {
    const t = Number(r?.submitted_at_ms ?? 0);
    if (!t || t < since) continue;
    const id = String(r?.exam_id ?? r?.id ?? '');
    if (!id.startsWith(CUSTOM_EXAM_PREFIX)) continue; // practice papers only
    if (r.subjectBreakdown && typeof r.subjectBreakdown === 'object') {
      for (const [raw, b] of Object.entries<any>(r.subjectBreakdown)) {
        const s = normalize(raw); if (!s) continue;
        const a = (acc[s] ??= { q: 0, c: 0 });
        a.q += (Number(b?.correct) || 0) + (Number(b?.incorrect) || 0);
        a.c += Number(b?.correct) || 0;
      }
    } else {
      const s = normalize(String(r?.subject ?? '')); if (!s || s.includes(',')) continue;
      const a = (acc[s] ??= { q: 0, c: 0 });
      a.q += (Number(r?.summary?.correctCount) || 0) + (Number(r?.summary?.incorrectCount) || 0) + (Number(r?.summary?.unanswered) || 0);
      a.c += Number(r?.summary?.correctCount) || 0;
    }
  }
  const out: Record<string, MockReadiness> = {};
  for (const [s, a] of Object.entries(acc)) {
    const rate = a.q > 0 ? a.c / a.q : 0;
    out[s] = { questions: a.q, correct: a.c, rate, ready: a.q >= MOCK_READY.minQuestions && rate >= MOCK_READY.minCorrect };
  }
  return out;
}
