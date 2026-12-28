/**
 * Skill records: persistence + sync (the model is utils/skills).
 *
 * Kept in their own small persisted store, not in contexts/store, so the
 * per-answer writes never re-render the whole app and the main store's
 * persisted shape stays untouched.
 *
 *   device   AsyncStorage `edlight-skills`, one map per owner (uid or 'guest')
 *   account  users/{uid}/mastery/skills  { skills: SkillMap, updatedAt }
 *            (the existing owner-only `mastery/{docId}` rule covers it; no
 *            rule change needed)
 *
 * Guest work is carried into the account at the first sign-in sync, like
 * mastery. Writes are debounced and joined with the server copy in a
 * transaction (the merge is idempotent: attempts are unioned by question and
 * time), so two phones never erase each other's answers. Every network
 * failure is swallowed: a student offline keeps learning.
 */
import { create } from 'zustand';
import { persist, createJSONStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import {
  recordSkillEvents, markGuessInMap, mergeSkills, sameSkills, toSkillsWire, weakestSkillsOf, nearMasterySkillsOf,
  maintenanceSkillsOf, subjectSummaries, quizBankChapterId, subjectOfCode, skillIdsFor,
  type SkillMap, type SkillEvent, type SkillContext, type WeakSkill, type SubjectSkillSummary,
} from '../utils/skills';

export const GUEST_OWNER = 'guest';

type SkillsState = {
  byOwner: Record<string, SkillMap>;
  record: (owner: string, events: SkillEvent[]) => void;
  /** "C'était au hasard" on a recorded right answer (utils/skills markGuess). */
  markGuess: (owner: string, skillIds: string[], qid: string) => void;
  /** Join an owner's map with one already joined against the server. */
  setOwnerMap: (owner: string, map: SkillMap) => void;
  /** Fold the guest map into `owner` and forget the guest copy. */
  adoptGuest: (owner: string) => void;
};

export const useSkillStore = create<SkillsState>()(
  persist(
    (set) => ({
      byOwner: {},
      record: (owner, events) => set((s) => {
        const cur = s.byOwner[owner] ?? {};
        const next = recordSkillEvents(cur, events);
        return next === cur ? s : { byOwner: { ...s.byOwner, [owner]: next } };
      }),
      markGuess: (owner, skillIds, qid) => set((s) => {
        const cur = s.byOwner[owner] ?? {};
        const next = markGuessInMap(cur, skillIds, qid);
        return next === cur ? s : { byOwner: { ...s.byOwner, [owner]: next } };
      }),
      setOwnerMap: (owner, map) => set((s) => ({ byOwner: { ...s.byOwner, [owner]: mergeSkills(s.byOwner[owner] ?? {}, map ?? {}) } })),
      adoptGuest: (owner) => set((s) => {
        const guest = s.byOwner[GUEST_OWNER];
        if (!guest || owner === GUEST_OWNER || !Object.keys(guest).length) return s;
        const { [GUEST_OWNER]: _g, ...rest } = s.byOwner;
        return { byOwner: { ...rest, [owner]: mergeSkills(s.byOwner[owner] ?? {}, guest) } };
      }),
    }),
    {
      name: 'edlight-skills',
      version: 1,
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (s) => ({ byOwner: s.byOwner }),
    },
  ),
);

/** The signed-in uid, else the guest owner. */
export function currentOwner(): string {
  const s = useStore.getState() as any;
  return s?.isAuthenticated && s?.user?.uid ? String(s.user.uid) : GUEST_OWNER;
}

const ownerOf = (uid?: string | null) => (uid ? String(uid) : GUEST_OWNER);

/** A student's skill map (empty when none). */
export function skillsOf(uid?: string | null): SkillMap {
  return useSkillStore.getState().byOwner[ownerOf(uid)] ?? {};
}

// ── Write API ────────────────────────────────────────────────────────────────

export type GradedAnswer = {
  /** Question id: quiz-bank id, or the stem hash for exam questions. */
  qid: string;
  correct: boolean;
  context: SkillContext;
  /** Chapter ids, when known. */
  chapters?: string[];
  /** Display subject ("Physique"), the fallback skill when there is no chapter. */
  subject?: string;
  at?: number;
  /** 0–1, default 1: a skip or a flashcard rating is a weaker signal (utils/skills). */
  weight?: number;
  /** "Passer": not an answer (utils/skills `skipped`). */
  skip?: boolean;
};

/** Record graded answers for the current student (guest or signed in). */
export function recordSkillAnswers(answers: GradedAnswer[]): void {
  const now = Date.now();
  const events: SkillEvent[] = [];
  answers.forEach((a, i) => {
    const skillIds = skillIdsFor({ chapters: a?.chapters, subject: a?.subject });
    if (!a?.qid || !skillIds.length) return;
    // Distinct times inside one batch, so two answers in one paper never
    // collapse into one by the (question, time) de-duplication.
    events.push({ skillIds, subject: a.subject, answer: { qid: a.qid, correct: !!a.correct, context: a.context, at: a.at ?? now + i, ...(a.weight != null ? { weight: a.weight } : {}), ...(a.skip ? { skip: true } : {}) } });
  });
  if (events.length) useSkillStore.getState().record(currentOwner(), events);
}

/**
 * "C'était au hasard": the student's latest right answer at `qid` was a
 * guess. Same skills as the answer (its chapters, else its subject).
 */
export function markSkillGuess(a: { qid: string; chapters?: string[]; subject?: string }): void {
  const skillIds = skillIdsFor({ chapters: a?.chapters, subject: a?.subject });
  if (!a?.qid || !skillIds.length) return;
  useSkillStore.getState().markGuess(currentOwner(), skillIds, a.qid);
}

/** One quiz-bank answer (lesson exercises, chapter test, Révision, Quiz). */
export function recordQuizBankAnswer(
  cardId: string,
  correct: boolean,
  where: { subjectCode?: string | null; unitNo?: number | string | null },
  context: SkillContext,
  weight?: number,
): void {
  const chapter = quizBankChapterId(where?.subjectCode, where?.unitNo);
  recordSkillAnswers([{
    qid: String(cardId ?? ''),
    correct,
    context,
    chapters: chapter ? [chapter] : [],
    subject: subjectOfCode(where?.subjectCode) || undefined,
    ...(weight != null ? { weight } : {}),
  }]);
}

// ── Read API (for the daily practice, the plan, Home) ────────────────────────

/** The `n` skills most worth practising now (see utils/skills weakestSkillsOf). */
export function weakestSkills(
  uid: string | null | undefined,
  n: number,
  opts?: { subjects?: string[]; includeNew?: boolean; now?: number },
): WeakSkill[] {
  return weakestSkillsOf(skillsOf(uid), n, opts);
}

/** "En progrès" skills closest to mastery (quick wins). */
export function nearMasterySkills(uid: string | null | undefined, n: number): WeakSkill[] {
  return nearMasterySkillsOf(skillsOf(uid), n);
}

/** Mastered skills least recently practised (maintenance checks). */
export function maintenanceSkills(uid: string | null | undefined, n: number): WeakSkill[] {
  return maintenanceSkillsOf(skillsOf(uid), n);
}

/** Per-subject summary (skills, mastered, weak, mean %). */
export function skillSummaries(uid: string | null | undefined): SubjectSkillSummary[] {
  return subjectSummaries(skillsOf(uid));
}

const EMPTY: SkillMap = {};
/** React: a student's skill map (re-renders on change). */
export function useSkills(uid?: string | null): SkillMap {
  const owner = ownerOf(uid);
  return useSkillStore((s) => s.byOwner[owner]) ?? EMPTY;
}

// ── Sync ─────────────────────────────────────────────────────────────────────

const PUSH_DEBOUNCE_MS = 5000;
// Firebase is loaded on first sync, not at import: recording an answer (the
// hot path, used by every quiz screen) never pulls the SDK in.
async function fb() {
  const [fs, { db }] = await Promise.all([import('firebase/firestore'), import('./firebase')]);
  return { ...fs, db, ref: (uid: string) => fs.doc(db, 'users', uid, 'mastery', 'skills') };
}

export async function fetchRemoteSkills(uid: string): Promise<SkillMap> {
  try {
    const { getDoc, ref } = await fb();
    const snap = await getDoc(ref(uid));
    const skills = snap.exists() ? snap.data()?.skills : null;
    return skills && typeof skills === 'object' ? (skills as SkillMap) : {};
  } catch (error) {
    console.warn('[Skills] fetch failed:', error);
    return {};
  }
}

/** Join `local` with the server copy in one transaction and write the join. */
async function pushJoined(uid: string, local: SkillMap): Promise<SkillMap> {
  const { runTransaction, serverTimestamp, db, ref: refOf } = await fb();
  const ref = refOf(uid);
  return runTransaction(db, async (tx) => {
    const snap = await tx.get(ref);
    const raw = snap.exists() ? snap.data()?.skills : null;
    const remote = (raw && typeof raw === 'object' ? raw : {}) as SkillMap;
    const merged = mergeSkills(local, remote);
    if (!sameSkills(remote, merged)) tx.set(ref, { skills: toSkillsWire(merged), updatedAt: serverTimestamp() }, { merge: true });
    return merged;
  });
}

let lastPushed: SkillMap | null = null;
let timer: ReturnType<typeof setTimeout> | null = null;
let unsub: (() => void) | null = null;

const signedInAs = (uid: string) => {
  const s = useStore.getState() as any;
  return !!uid && !!s?.isAuthenticated && s?.user?.uid === uid;
};

async function runPush(): Promise<void> {
  const uid = currentOwner();
  if (uid === GUEST_OWNER) return;
  const local = skillsOf(uid);
  lastPushed = local;
  try {
    const merged = await pushJoined(uid, local);
    if (!signedInAs(uid)) return;
    lastPushed = merged;
    if (!sameSkills(local, merged)) useSkillStore.getState().setOwnerMap(uid, merged);
  } catch (error) {
    console.warn('[Skills] push deferred:', error);
  }
}

/** Sign-in: carry guest work over, join with the server, write back if ahead. */
export async function syncSkillsOnLogin(uid: string): Promise<void> {
  if (!uid || !signedInAs(uid)) return;
  useSkillStore.getState().adoptGuest(uid);
  const remote = await fetchRemoteSkills(uid);
  if (!signedInAs(uid)) return;
  const local = skillsOf(uid);
  const merged = mergeSkills(local, remote);
  if (!sameSkills(local, merged)) useSkillStore.getState().setOwnerMap(uid, merged);
  lastPushed = merged;
  if (!sameSkills(remote, merged)) await runPush();
}

/** Watch the skill store and mirror the signed-in student's map (debounced). */
export function startSkillSync(): () => void {
  if (unsub) return unsub;
  unsub = useSkillStore.subscribe((state, prev) => {
    const uid = currentOwner();
    if (uid === GUEST_OWNER) return;
    const cur = state.byOwner[uid];
    if (!cur || cur === prev.byOwner[uid]) return;
    if (lastPushed && sameSkills(lastPushed, cur)) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => { timer = null; void runPush(); }, PUSH_DEBOUNCE_MS);
  });
  return unsub;
}

/** Sign-out: push what the debounce holds (bounded by the caller). */
export async function flushSkillSync(): Promise<void> {
  if (!timer) return;
  clearTimeout(timer); timer = null;
  await runPush();
}

/** Sign-out: drop the pending write; the subscription gates itself on auth. */
export function stopSkillSync(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  lastPushed = null;
}
