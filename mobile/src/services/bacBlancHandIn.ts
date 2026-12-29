/**
 * Bac blanc: hand in a paper whose time ran out while the student was away
 * (SPEC-BACBLANC §2 "Auto hand-in"). The next time the hub, Mon Bac, Home or
 * the paper opens, the saved draft is graded and submitted at once, with no
 * alert: the same pipeline as ExamTake's own hand-in (grade → result +
 * attempt in one batch through the outbox → AI grading of the written items
 * → skill model), then the marks are kept on the session.
 *
 * Only a draft saved before the deadline is used (answers saved after it are
 * ignored); no usable draft = an empty copy (every item unanswered).
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { fetchSingleExam } from '../utils/examCatalog';
import { flattenQuestions, normalizeLevel, normalizeSubject, normalizeExamTitle } from '../utils/examUtils';
import { gradeExamPendingEssays } from '../../../shared/essayRegrade';
import { examDraftKey, readLocalExamDraft, pickResumeDraft, matchesContentVersion, settleWithin, contentVersionStamp } from '../../../shared/examDraft';
import { examSubmitOpId } from '../../../shared/offlineExamSync';
import { loadExamAttemptDraft, commitExamSubmission } from './examAttempts';
import { outbox, queueExamSubmission } from './writeOutbox';
import { startEssayGrading } from './essayGrading';
import { recordExamOutcomes } from './examOutcomes';
import { recordReview } from './reviewService';
import { recordPlanEvent } from './planEvents';
import { cancelSittingAlerts } from './notificationService';
import { recordHandIn, readLocalSessions, readSession } from './bacBlancStore';
import { chaptersOfQuestion } from '../data/questionChapters';
import { draftBeforeDeadline, snapshotOf, expiredPapers, type BacBlancSession, type SessionPaper, type PaperSnapshot } from '../utils/bacBlanc';

/**
 * One hand-in per paper at a time, whoever starts it (the hub's auto hand-in
 * and ExamTake opening the same expired paper): the second caller backs off.
 */
const inFlight = new Set<string>();
export function claimHandIn(sessionId: string, subject: string): (() => void) | null {
  const key = `${sessionId}:${subject}`;
  if (inFlight.has(key)) return null;
  inFlight.add(key);
  return () => { inFlight.delete(key); };
}

export type HandInOutcome = { snapshot: PaperSnapshot; saved: boolean } | null;

/** The lean per-question results ExamTake stores ({ status, awarded, maxPoints }). */
export const leanResults = (graded: { results: any[] }) => graded.results.map((r: any) => ({
  status: r.status,
  awarded: r.result?.awarded ?? 0,
  maxPoints: r.result?.maxPoints ?? 0,
}));

/** The chapters of question i of a paper (for "À retravailler"). */
export const chaptersAt = (examId: string) => (q: any, i: number) => chaptersOfQuestion(q, { examId: String(q?._source?.exam_id ?? examId), index: q?._source?.exam_id ? undefined : i });

/**
 * Grade and submit `paper`'s saved draft now (its deadline passed). Signed-in
 * only. Null when the paper cannot be read (offline without a pack): try again
 * on the next open.
 */
export async function handInSavedPaper({ uid, session, paper, track, now = Date.now() }: {
  uid: string;
  session: BacBlancSession;
  paper: SessionPaper;
  track?: string | null;
  now?: number;
}): Promise<HandInOutcome> {
  const examId = paper.examId;
  const exam = await fetchSingleExam(examId).catch(() => null);
  if (!exam) return null;
  const questions = flattenQuestions(exam) as any[];
  const localKey = examDraftKey(examId);

  let remote: any = null;
  try { remote = await loadExamAttemptDraft(uid, examId); } catch { /* offline */ }
  let local: any = null;
  try { local = readLocalExamDraft(await AsyncStorage.getItem(localKey), uid); } catch { /* storage */ }
  const ok = (d: any) => (draftBeforeDeadline(d, paper.deadlineMs) && matchesContentVersion(d, exam) ? d : null);
  const draft = pickResumeDraft(ok(remote), ok(local));
  const answers = (draft?.answers && typeof draft.answers === 'object' ? draft.answers : {}) as Record<number, any>;

  const subject = normalizeSubject(exam?.subject ?? '');
  const level = normalizeLevel(String(exam?.level ?? ''));
  const graded = gradeExamPendingEssays(questions, answers, { subject, track: track ?? session.track ?? undefined }, {});
  const results = leanResults(graded);
  recordExamOutcomes({ exam, examId, questions, results, subjectAt: () => (subject && subject !== 'Autre' ? subject : '') });

  const submittedAtMs = now;
  const opId = examSubmitOpId(examId, submittedAtMs);
  const resultDoc = {
    exam_id: examId,
    level: 'terminale',
    title: normalizeExamTitle(exam),
    subject,
    track: track ?? session.track ?? undefined,
    summary: graded.summary,
    results,
    answers,
    submitted_at_ms: submittedAtMs,
    submission_op_id: opId,
    bac_blanc: { session_id: session.id, auto: true },
    ...contentVersionStamp(exam),
  };
  const queued = await queueExamSubmission(uid, opId, {
    examId,
    submittedAtMs,
    result: JSON.parse(JSON.stringify(resultDoc)),
    attempt: { answers },
    pendingEssays: graded.pending.length,
    subject: subject || undefined,
    level: level || undefined,
    source: 'network',
  }).catch(() => false);
  const outcome = await settleWithin(commitExamSubmission(uid, examId, resultDoc, { answers }), 12000);
  const saved = outcome.status === 'confirmed' && !!outcome.value;
  if (saved) await outbox.remove(uid, opId).catch(() => undefined);
  if (saved || (queued && outcome.status !== 'failed')) {
    AsyncStorage.removeItem(localKey).catch(() => {});
    const s = useStore.getState() as any;
    if (s?.lastActivity?.path === examId) s.clearActivity?.();
    if (subject && (graded.summary?.totalPoints ?? 0) > 0) {
      recordReview(uid, subject, { subject, percentage: graded.summary?.percentage ?? 0 }).catch(() => {});
    }
    void recordPlanEvent(uid, { kind: 'exam', examId }, graded.summary?.percentage ?? 0);
    if (saved && graded.pending.length > 0) startEssayGrading(uid, examId, questions, { subject, level }).catch(() => {});
  } else if (queued) {
    await outbox.remove(uid, opId).catch(() => undefined);
  }

  // The session keeps its own copy of the marks either way: the hand-in is a
  // fact (the time is over), the account copy follows through the outbox.
  const snapshot = snapshotOf({ questions, results, submittedAtMs, chaptersOf: chaptersAt(examId) });
  await recordHandIn(uid, { sessionId: session.id, subject: paper.subject, snapshot, auto: true, now });
  await cancelSittingAlerts();
  return { snapshot, saved };
}

/**
 * Hand in every paper of the phone's sessions whose deadline passed and that
 * is still running (read fresh, claimed one at a time). Returns how many were
 * handed in. Signed-in only.
 */
export async function handInExpiredPapers(uid: string | null | undefined, opts: { track?: string | null; now?: number; only?: { sessionId: string; subject: string } } = {}): Promise<number> {
  if (!uid) return 0;
  const now = opts.now ?? Date.now();
  let n = 0;
  for (const session of await readLocalSessions(uid)) {
    if (opts.only && session.id !== opts.only.sessionId) continue;
    for (const paper of expiredPapers(session, now)) {
      if (opts.only && paper.subject !== opts.only.subject) continue;
      const release = claimHandIn(session.id, paper.subject);
      if (!release) continue;
      try {
        // Re-read: another device or ExamTake may have handed it in meanwhile.
        const fresh = (await readSession(uid, session.id))?.papers.find((p) => p.subject === paper.subject);
        if (!fresh || fresh.handedInAtMs != null || fresh.abandonedAtMs != null) continue;
        const out = await handInSavedPaper({ uid, session, paper: fresh, track: opts.track, now });
        if (out) n += 1;
      } catch {
        // try again on the next open
      } finally {
        release();
      }
    }
  }
  return n;
}
