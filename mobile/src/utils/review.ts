/**
 * Review model — the questions a student got wrong, kept until they get them
 * right.
 *
 * Mastery (utils/mastery) records how far a lesson has come; this records the
 * one thing mastery deliberately forgets: WHICH questions were missed. Without
 * it, a student who forgot one concept has to replay a whole lesson to find it.
 * With it, "Revizyon" can hand them exactly their own mistakes.
 *
 * An entry lives under the question's quiz-bank id and carries two timestamps:
 *
 *   missedAt   the last time the question was answered wrong
 *   correctAt  the last time it was answered right
 *
 * plus `step`, how many spaced recalls the student has strung together since
 * the last miss.
 *
 * Spacing (2026-12): one right answer used to clear a question, so a student
 * who missed it, saw the correction and answered right a minute later had
 * "learned" it. Now a missed question comes back at growing gaps before it
 * leaves the pile:
 *
 *   missed                      due now                 step 0
 *   right                       back in 1 day           step 1
 *   right again, once due       back in 3 days          step 2
 *   right again, once due       back in 7 days          step 3
 *   right again, once due       learned, leaves         step 4
 *
 * A wrong answer at any point starts over. A right answer before the question
 * is due again earns nothing (no cramming). Answering in any context counts
 * (a lesson's exercises, a chapter test, a review session).
 *
 * An entry answered right before `step` existed has no `step`; it was resolved
 * under the old rule and stays resolved. An older client that drops `step`
 * when it syncs degrades to that same old rule, never to a lost mistake.
 *
 * Timestamps only ever move forward, so merging two devices is the same
 * lattice join as mastery: take the latest of each, and nobody's work is lost.
 *
 * Everything here is pure; persistence lives in the store, sync in
 * services/masterySync.
 */

export type ReviewEntry = {
  /** Epoch ms of the last wrong answer. */
  missedAt?: number;
  /** Epoch ms of the last correct answer. */
  correctAt?: number;
  /** Spaced recalls since the last miss (see the ladder above). */
  step?: number;
  /** Where the question lives in the quiz bank, so a session can rebuild it. */
  subjectCode?: string;
  unitNo?: number;
  /** The lesson it counts toward, for "revise [lesson]" copy. */
  lessonId?: string;
  /**
   * Exam questions (id `ex:<stem hash>`, 2026-12): the paper the question
   * comes from (rebuilt by stem hash from that paper), its subject and,
   * once tagged, its chapter.
   */
  examId?: string;
  subject?: string;
  chapterId?: string;
};

export type ReviewMap = Record<string, ReviewEntry | undefined>;

/** Resolved entries older than this are dropped — they've served their purpose. */
export const RESOLVED_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const DAY_MS = 24 * 60 * 60 * 1000;
/** Gap before the question comes back after recall 1, 2 and 3. */
export const REVIEW_INTERVALS_MS = [1 * DAY_MS, 3 * DAY_MS, 7 * DAY_MS] as const;
/** The recall that clears a question for good. */
export const LEARNED_STEP = REVIEW_INTERVALS_MS.length + 1;

/** Missed more recently than answered right: owed right now. */
function isMissed(e?: ReviewEntry | null): boolean {
  if (!e?.missedAt) return false;
  return !e.correctAt || e.missedAt > e.correctAt;
}

/** Where the entry is on the ladder: 0 = missed, LEARNED_STEP = done. */
export function reviewStep(e?: ReviewEntry | null): number {
  if (!e?.missedAt) return LEARNED_STEP;
  if (isMissed(e)) return 0;
  if (typeof e.step !== 'number') return LEARNED_STEP; // resolved under the one-answer rule
  return Math.min(LEARNED_STEP, Math.max(1, Math.floor(e.step)));
}

/** When the question is owed again (epoch ms), or null once it is learned. */
export function nextReviewAt(e?: ReviewEntry | null): number | null {
  const step = reviewStep(e);
  if (step >= LEARNED_STEP) return null;
  if (step === 0) return e!.missedAt!;
  return (e!.correctAt ?? 0) + REVIEW_INTERVALS_MS[step - 1];
}

/** Still in the pile: missed, or on the way back. */
export function isPending(e?: ReviewEntry | null): boolean {
  return reviewStep(e) < LEARNED_STEP;
}

/** Owed now: missed, or its spaced return has come round. */
export function isDue(e?: ReviewEntry | null, now: number = Date.now()): boolean {
  const at = nextReviewAt(e);
  return at != null && now >= at;
}

/** Prefix of past-exam questions in the review map (`ex:` + stem hash). */
export const EXAM_REVIEW_PREFIX = 'ex:';
export const isExamReviewId = (id: unknown) => String(id ?? '').startsWith(EXAM_REVIEW_PREFIX);
/** Review id of a past-exam question, from its stem hash (questionIdFromStem). */
export const examReviewId = (stemHash: string) => (stemHash ? `${EXAM_REVIEW_PREFIX}${stemHash}` : '');

/**
 * Ids of due QUIZ-BANK questions, most recently missed first. Exam questions
 * (`ex:`) are left out: they are practised in the exam take flow (see
 * dueExamQuestionIds), and the quiz-bank Révision sheet can't rebuild them.
 */
export function dueQuestionIds(map: ReviewMap, now: number = Date.now()): string[] {
  return Object.entries(map ?? {})
    .filter(([id, e]) => !isExamReviewId(id) && isDue(e, now))
    .sort((a, b) => (b[1]?.missedAt ?? 0) - (a[1]?.missedAt ?? 0))
    .map(([id]) => id);
}

/** Ids of due past-exam questions (`ex:`), most recently missed first. */
export function dueExamQuestionIds(map: ReviewMap, now: number = Date.now()): string[] {
  return Object.entries(map ?? {})
    .filter(([id, e]) => isExamReviewId(id) && isDue(e, now))
    .sort((a, b) => (b[1]?.missedAt ?? 0) - (a[1]?.missedAt ?? 0))
    .map(([id]) => id);
}

/** Every due mistake, quiz bank and exams together ("Erreurs à revoir · N"). */
export function dueReviewCount(map: ReviewMap, now: number = Date.now()): number {
  return Object.values(map ?? {}).filter((e) => isDue(e, now)).length;
}

/** Ids waiting for their spaced return (pending but not due yet). */
export function upcomingQuestionIds(map: ReviewMap, now: number = Date.now()): string[] {
  return Object.entries(map ?? {})
    .filter(([, e]) => isPending(e) && !isDue(e, now))
    .sort((a, b) => (nextReviewAt(a[1]) ?? 0) - (nextReviewAt(b[1]) ?? 0))
    .map(([id]) => id);
}

/** The soonest spaced return among waiting questions, or null when none waits. */
export function soonestReviewAt(map: ReviewMap, now: number = Date.now()): number | null {
  const ids = upcomingQuestionIds(map, now);
  return ids.length ? nextReviewAt(map[ids[0]]) : null;
}

export type ReviewMeta = Pick<ReviewEntry, 'subjectCode' | 'unitNo' | 'lessonId' | 'examId' | 'subject' | 'chapterId'>;

/**
 * Record one answered question. A wrong answer stamps `missedAt` and starts
 * the ladder over; a right answer stamps `correctAt` and climbs one rung, but
 * only when the question was ever missed (fresh questions answered right never
 * grow this map) and only when it is owed (a right answer while it waits for
 * its return earns nothing). Returns `null` when nothing changed, so callers
 * can skip a write.
 */
export function applyReviewOutcome(
  prev: ReviewEntry | undefined,
  correct: boolean,
  now: number,
  meta?: ReviewMeta,
): ReviewEntry | null {
  if (correct && !prev?.missedAt) return null;
  const next: ReviewEntry = { ...prev };
  if (correct) {
    const step = reviewStep(prev);
    if (step >= LEARNED_STEP) {
      // Already learned (or resolved under the old rule): just note the answer.
      next.correctAt = Math.max(prev?.correctAt ?? 0, now);
    } else if (step === 0) {
      next.correctAt = Math.max(prev?.correctAt ?? 0, now);
      next.step = 1;
    } else if (isDue(prev, now)) {
      next.correctAt = Math.max(prev?.correctAt ?? 0, now);
      next.step = step + 1;
    } else {
      return null;
    }
  } else {
    next.missedAt = Math.max(prev?.missedAt ?? 0, now);
    delete next.step; // a miss is step 0 by itself
  }
  if (meta?.subjectCode && !next.subjectCode) next.subjectCode = meta.subjectCode;
  if (meta?.unitNo != null && next.unitNo == null) next.unitNo = meta.unitNo;
  if (meta?.lessonId && !next.lessonId) next.lessonId = meta.lessonId;
  if (meta?.examId && !next.examId) next.examId = meta.examId;
  if (meta?.subject && !next.subject) next.subject = meta.subject;
  if (meta?.chapterId && !next.chapterId) next.chapterId = meta.chapterId;
  return next;
}

/**
 * "C'était au hasard": a right answer the student calls a guess comes back
 * the next day, whatever it was before (never seen, on the ladder, learned):
 * the entry restarts at step 1 with `correctAt = now`, so nextReviewAt is
 * now + 1 day. `missedAt` is set just before `now` (a guess is not knowing,
 * and mergeReviewEntry keeps the step only for a right answer after the
 * latest miss). Pure.
 */
export function applyGuessReview(prev: ReviewEntry | undefined, now: number, meta?: ReviewMeta): ReviewEntry {
  const next: ReviewEntry = { ...prev };
  next.missedAt = Math.max(prev?.missedAt ?? 0, now - 1);
  next.correctAt = Math.max(prev?.correctAt ?? 0, now, next.missedAt + 1);
  next.step = 1;
  if (meta?.subjectCode && !next.subjectCode) next.subjectCode = meta.subjectCode;
  if (meta?.unitNo != null && next.unitNo == null) next.unitNo = meta.unitNo;
  if (meta?.lessonId && !next.lessonId) next.lessonId = meta.lessonId;
  if (meta?.examId && !next.examId) next.examId = meta.examId;
  if (meta?.subject && !next.subject) next.subject = meta.subject;
  if (meta?.chapterId && !next.chapterId) next.chapterId = meta.chapterId;
  return next;
}

/**
 * Drop resolved entries once they're old news. Deterministic in (map, now), so
 * two devices pruning independently converge instead of ping-ponging entries
 * through the sync. Pending entries (missed, or waiting for a spaced return)
 * are never dropped — a mistake from months ago that was never fixed is still
 * a mistake.
 */
export function pruneReview(map: ReviewMap, now: number): ReviewMap {
  const out: ReviewMap = {};
  for (const [id, e] of Object.entries(map ?? {})) {
    if (!e) continue;
    if (!isPending(e) && (e.correctAt ?? 0) < now - RESOLVED_TTL_MS) continue;
    out[id] = e;
  }
  return out;
}

/**
 * Join two entries for the same question. Timestamps only move forward; the
 * step travels with the latest right answer (it describes the streak that
 * answer ended), and is dropped when a later miss overtakes it.
 */
export function mergeReviewEntry(a?: ReviewEntry, b?: ReviewEntry): ReviewEntry {
  const merged: ReviewEntry = {};
  const missedAt = Math.max(a?.missedAt ?? 0, b?.missedAt ?? 0);
  if (missedAt > 0) merged.missedAt = missedAt;
  const correctAt = Math.max(a?.correctAt ?? 0, b?.correctAt ?? 0);
  if (correctAt > 0) merged.correctAt = correctAt;
  if (correctAt > 0 && correctAt > missedAt) {
    const ca = a?.correctAt ?? 0;
    const cb = b?.correctAt ?? 0;
    const lead = ca === cb ? [a?.step, b?.step] : ca > cb ? [a?.step] : [b?.step];
    const steps = lead.filter((x): x is number => typeof x === 'number');
    // The other side's step only if it belongs to the same streak (its right
    // answer came after the latest miss).
    const fallback = [a, b]
      .filter((e) => (e?.correctAt ?? 0) > missedAt)
      .map((e) => e?.step)
      .filter((x): x is number => typeof x === 'number');
    const pick = steps.length ? Math.max(...steps) : fallback.length ? Math.max(...fallback) : undefined;
    if (pick !== undefined) merged.step = pick;
  }
  const subjectCode = a?.subjectCode ?? b?.subjectCode;
  if (subjectCode) merged.subjectCode = subjectCode;
  const unitNo = a?.unitNo ?? b?.unitNo;
  if (unitNo != null) merged.unitNo = unitNo;
  const lessonId = a?.lessonId ?? b?.lessonId;
  if (lessonId) merged.lessonId = lessonId;
  const examId = a?.examId ?? b?.examId;
  if (examId) merged.examId = examId;
  const subject = a?.subject ?? b?.subject;
  if (subject) merged.subject = subject;
  const chapterId = a?.chapterId ?? b?.chapterId;
  if (chapterId) merged.chapterId = chapterId;
  return merged;
}

/** Join two maps. Questions present on only one side are carried through. */
export function mergeReview(local: ReviewMap, remote: ReviewMap): ReviewMap {
  const out: ReviewMap = {};
  for (const id of new Set([...Object.keys(local ?? {}), ...Object.keys(remote ?? {})])) {
    out[id] = mergeReviewEntry(local?.[id], remote?.[id]);
  }
  return out;
}

/** True when both maps say the same thing — used to skip pointless writes. */
export function sameReview(a: ReviewMap, b: ReviewMap): boolean {
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const id of keys) {
    const x = a?.[id];
    const y = b?.[id];
    if ((x?.missedAt ?? 0) !== (y?.missedAt ?? 0)) return false;
    if ((x?.correctAt ?? 0) !== (y?.correctAt ?? 0)) return false;
    if (x?.step !== y?.step) return false;
  }
  return true;
}

/** Strip `undefined` fields (Firestore rejects them) and empty entries. */
export function toReviewWire(map: ReviewMap): Record<string, ReviewEntry> {
  const out: Record<string, ReviewEntry> = {};
  for (const [id, e] of Object.entries(map ?? {})) {
    if (!e) continue;
    const clean: ReviewEntry = {};
    if (typeof e.missedAt === 'number') clean.missedAt = e.missedAt;
    if (typeof e.correctAt === 'number') clean.correctAt = e.correctAt;
    if (typeof e.step === 'number') clean.step = e.step;
    if (e.subjectCode) clean.subjectCode = e.subjectCode;
    if (typeof e.unitNo === 'number') clean.unitNo = e.unitNo;
    if (e.lessonId) clean.lessonId = e.lessonId;
    if (e.examId) clean.examId = e.examId;
    if (e.subject) clean.subject = e.subject;
    if (e.chapterId) clean.chapterId = e.chapterId;
    if (Object.keys(clean).length > 0) out[id] = clean;
  }
  return out;
}
