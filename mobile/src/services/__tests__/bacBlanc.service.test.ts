/**
 * Bac blanc storage + the hand-in on open (services/bacBlancStore,
 * services/bacBlancHandIn). The account copy is out of reach here (no
 * signed-in Firebase user), so the phone copy is the truth, as offline.
 */
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));
jest.mock('../../contexts/store', () => {
  const state: any = { lastActivity: null, clearActivity: jest.fn(), language: 'fr' };
  const useStore: any = () => state;
  useStore.getState = () => state;
  return { __esModule: true, default: useStore };
});
jest.mock('../firebase', () => ({ db: {}, auth: { currentUser: null } }));
jest.mock('firebase/firestore', () => ({ doc: jest.fn(), getDoc: jest.fn(), runTransaction: jest.fn(), serverTimestamp: jest.fn() }));
jest.mock('../../utils/examCatalog', () => ({ fetchSingleExam: jest.fn() }));
jest.mock('../examAttempts', () => ({ loadExamAttemptDraft: jest.fn(async () => null), commitExamSubmission: jest.fn(async () => true) }));
jest.mock('../writeOutbox', () => ({ queueExamSubmission: jest.fn(async () => true), outbox: { remove: jest.fn(async () => undefined) } }));
jest.mock('../essayGrading', () => ({ startEssayGrading: jest.fn(async () => undefined) }));
jest.mock('../examOutcomes', () => ({ recordExamOutcomes: jest.fn(() => []) }));
jest.mock('../reviewService', () => ({ recordReview: jest.fn(async () => undefined) }));
jest.mock('../planEvents', () => ({ recordPlanEvent: jest.fn(async () => undefined) }));
jest.mock('../notificationService', () => ({ cancelSittingAlerts: jest.fn(async () => undefined) }));

import AsyncStorage from '@react-native-async-storage/async-storage';
import { fetchSingleExam } from '../../utils/examCatalog';
import { commitExamSubmission } from '../examAttempts';
import { recordExamOutcomes } from '../examOutcomes';
import { cancelSittingAlerts } from '../notificationService';
import {
  openSession, startSitting, recordHandIn, abandonSitting, readLocalSessions, refreshPendingGrades, closeIfEnded, bacBlancKey,
  mutateSessions, subscribeBacBlanc,
} from '../bacBlancStore';
import { handInExpiredPapers, claimHandIn } from '../bacBlancHandIn';
import { bacBlancFocusKey, parseBacBlancFocus } from '../../utils/dailyPractice';
import { examDraftKey } from '../../../../shared/examDraft';
import type { Composition } from '../../utils/bacBlanc';

const UID = 'u1';
const T0 = new Date(2027, 4, 1, 9).getTime();
const MIN = 60_000;
const COMP: Composition = {
  papers: [
    { subject: 'Mathématiques', examId: 'maths-2024', year: 2024, minutes: 180, points: 100, coef: 5 },
    { subject: 'Physique', examId: 'phys-2024', year: 2024, minutes: 120, points: 100, coef: 4 },
  ],
  missing: [{ subject: 'Français', coef: 2, reason: 'no_paper' }],
};
const EXAM = {
  exam_id: 'maths-2024', subject: 'Mathématiques', level: 'baccalaureat',
  sections: [{ questions: [
    { type: 'multiple_choice', question: 'Combien font 2 + 2 ?', options: { a: '4', b: '5' }, correct: 'a', points: 60, chapter: 'MATH:1' },
    { type: 'multiple_choice', question: 'Combien font 3 + 3 ?', options: { a: '6', b: '7' }, correct: 'a', points: 40, chapter: 'MATH:2' },
  ] }],
};

beforeEach(async () => {
  await AsyncStorage.clear();
  jest.clearAllMocks();
  (fetchSingleExam as jest.Mock).mockResolvedValue(EXAM);
});

describe('bacBlancStore', () => {
  it('opens one session at a time and fixes the deadline before the first question', async () => {
    const s = await openSession(UID, { track: 'SMP', composition: COMP, now: T0 });
    expect(s?.windowEndsMs).toBe(T0 + 7 * 86_400_000);
    const again = await openSession(UID, { track: 'SMP', composition: COMP, now: T0 + 1 });
    expect(again?.id).toBe(s?.id);
    const after = await startSitting(UID, s!.id, 'Physique', T0 + 10 * MIN);
    const p = after!.papers.find((x) => x.subject === 'Physique')!;
    expect(p).toMatchObject({ startedAtMs: T0 + 10 * MIN, deadlineMs: T0 + 130 * MIN });
    // Kept on the phone (the key the hub and ExamTake read).
    const raw = JSON.parse((await AsyncStorage.getItem(bacBlancKey(UID)))!);
    expect(raw.sessions[0].papers[1].deadlineMs).toBe(T0 + 130 * MIN);
    // A second start keeps the first deadline.
    const twice = await startSitting(UID, s!.id, 'Physique', T0 + 50 * MIN);
    expect(twice!.papers[1].deadlineMs).toBe(T0 + 130 * MIN);
  });

  it('hand-in keeps the snapshot once; abandon after hand-in changes nothing; listeners hear changes', async () => {
    const heard: number[] = [];
    const off = subscribeBacBlanc((_uid, list) => heard.push(list.length));
    const s = await openSession(UID, { track: 'SMP', composition: COMP, now: T0 });
    const snap = { submittedAtMs: T0 + MIN, items: [{ status: 'correct', awarded: 10, maxPoints: 10 }] };
    await recordHandIn(UID, { sessionId: s!.id, subject: 'Mathématiques', snapshot: snap, now: T0 + MIN });
    await recordHandIn(UID, { sessionId: s!.id, subject: 'Mathématiques', snapshot: { ...snap, submittedAtMs: 9 }, now: T0 + 2 * MIN });
    await abandonSitting(UID, s!.id, 'Mathématiques', T0 + 3 * MIN);
    const [got] = await readLocalSessions(UID);
    const m = got.papers.find((x) => x.subject === 'Mathématiques')!;
    expect(m.snapshot?.submittedAtMs).toBe(T0 + MIN);
    expect(m.abandonedAtMs).toBeUndefined();
    expect(heard.length).toBeGreaterThan(0);
    off();
  });

  it('regrade refresh copies AI grades only for the same attempt', async () => {
    const s = await openSession(UID, { track: 'SMP', composition: COMP, now: T0 });
    const snap = { submittedAtMs: T0 + MIN, items: [{ status: 'ungraded', awarded: 0, maxPoints: 20, ai: true as const }] };
    await recordHandIn(UID, { sessionId: s!.id, subject: 'Mathématiques', snapshot: snap, now: T0 + MIN });
    expect(await refreshPendingGrades(UID, s!.id, async () => ({ submitted_at_ms: T0 + 5, results: [{ status: 'correct', awarded: 20, maxPoints: 20 }] }))).toBe(false);
    expect(await refreshPendingGrades(UID, s!.id, async () => ({ submitted_at_ms: T0 + MIN, results: [{ status: 'partial', awarded: 12, maxPoints: 20 }] }))).toBe(true);
    const [got] = await readLocalSessions(UID);
    expect(got.papers[0].snapshot?.items[0]).toEqual({ status: 'partial', awarded: 12, maxPoints: 20, ai: true });
  });

  it('an ended session is closed once and its costliest chapters feed the daily for 14 days', async () => {
    const s = await openSession(UID, { track: 'SMP', composition: COMP, now: T0 });
    const items = [
      { status: 'incorrect', awarded: 0, maxPoints: 12, chapters: ['MATH:1'] },
      { status: 'incorrect', awarded: 0, maxPoints: 2, chapters: ['MATH:9'] },
    ];
    await recordHandIn(UID, { sessionId: s!.id, subject: 'Mathématiques', snapshot: { submittedAtMs: T0, items }, now: T0 });
    await abandonSitting(UID, s!.id, 'Physique', T0 + 1);
    const titleOf = (id: string) => (id === 'MATH:1' ? 'Suites' : null);
    expect(await closeIfEnded(UID, s!.id, { now: T0 + 2, titleOf })).toBe(true);
    expect(await closeIfEnded(UID, s!.id, { now: T0 + 3, titleOf })).toBe(false);
    const [got] = await readLocalSessions(UID);
    expect(got.closedAtMs).toBe(T0 + 2);
    expect(got.focusWritten).toBe(true);
    const focus = parseBacBlancFocus(await AsyncStorage.getItem(bacBlancFocusKey(UID)), T0 + 3);
    expect(focus).toEqual([{ subject: 'Mathématiques', chapterId: 'MATH:1' }]);
  });
});

describe('hand-in on open (deadline passed while away)', () => {
  async function runningPaper(startAt: number) {
    const s = await openSession(UID, { track: 'SMP', composition: COMP, now: startAt });
    await startSitting(UID, s!.id, 'Mathématiques', startAt);
    return s!;
  }
  const localDraft = (answers: Record<number, string>, at: number) => JSON.stringify({
    uid: UID, answers, currentIdx: 0, status: 'in_progress', updated_at_ms: at,
  });

  it('nothing before the deadline', async () => {
    await runningPaper(T0);
    expect(await handInExpiredPapers(UID, { now: T0 + 179 * MIN })).toBe(0);
    expect(commitExamSubmission).not.toHaveBeenCalled();
  });

  it('after the deadline: the saved draft is graded, submitted and kept on the session', async () => {
    const s = await runningPaper(T0);
    await AsyncStorage.setItem(examDraftKey('maths-2024'), localDraft({ 0: 'a', 1: 'b' }, T0 + 100 * MIN));
    expect(await handInExpiredPapers(UID, { now: T0 + 200 * MIN })).toBe(1);
    expect(commitExamSubmission).toHaveBeenCalledTimes(1);
    const [, , doc] = (commitExamSubmission as jest.Mock).mock.calls[0];
    expect(doc.submitted_at_ms).toBe(T0 + 200 * MIN);
    expect(recordExamOutcomes).toHaveBeenCalledTimes(1);
    expect(cancelSittingAlerts).toHaveBeenCalled();
    const [got] = await readLocalSessions(UID);
    const p = got.papers.find((x) => x.subject === 'Mathématiques')!;
    expect(p).toMatchObject({ handedInAtMs: T0 + 200 * MIN, autoHandIn: true });
    expect(p.snapshot?.submittedAtMs).toBe(T0 + 200 * MIN);
    expect(p.snapshot?.items.map((x) => [x.status, x.awarded, x.maxPoints, x.chapters])).toEqual([
      ['correct', 60, 60, ['MATH:1']], ['incorrect', 0, 40, ['MATH:2']],
    ]);
    // The mirror went with the submission.
    expect(await AsyncStorage.getItem(examDraftKey('maths-2024'))).toBeNull();
    // Handed in once: a second open does nothing.
    expect(await handInExpiredPapers(UID, { now: T0 + 201 * MIN })).toBe(0);
    expect(s.id).toBe(got.id);
  });

  it('answers saved after the deadline are ignored', async () => {
    await runningPaper(T0);
    await AsyncStorage.setItem(examDraftKey('maths-2024'), localDraft({ 0: 'a', 1: 'a' }, T0 + 185 * MIN));
    await handInExpiredPapers(UID, { now: T0 + 200 * MIN });
    const [, , doc] = (commitExamSubmission as jest.Mock).mock.calls[0];
    expect(doc.answers).toEqual({});
    const [got] = await readLocalSessions(UID);
    expect(got.papers[0].snapshot?.items.every((x) => x.status === 'unanswered')).toBe(true);
  });

  it('a paper ExamTake is sitting (claimed) is not handed in underneath', async () => {
    const s = await runningPaper(T0);
    const release = claimHandIn(s.id, 'Mathématiques');
    expect(await handInExpiredPapers(UID, { now: T0 + 200 * MIN })).toBe(0);
    release?.();
    expect(await handInExpiredPapers(UID, { now: T0 + 200 * MIN })).toBe(1);
  });

  it('unreadable paper (offline): nothing recorded, tried again next time', async () => {
    await runningPaper(T0);
    (fetchSingleExam as jest.Mock).mockRejectedValueOnce(new Error('offline'));
    expect(await handInExpiredPapers(UID, { now: T0 + 200 * MIN })).toBe(0);
    const [got] = await readLocalSessions(UID);
    expect(got.papers[0].handedInAtMs).toBeUndefined();
  });

  it('guests: never (signed-in only)', async () => {
    await mutateSessions(null, (l) => l);
    expect(await handInExpiredPapers(null, { now: T0 })).toBe(0);
  });
});
