/**
 * "À revoir": the saved questions of the current student (guest or signed in).
 *
 *   const { count, items, toggle, isSaved, remove } = useSavedQuestions();
 *
 * `toggle` takes the question as the take screen holds it (see SaveInput);
 * `isSaved` / `remove` take the key (`savedKeyOf`). Persistence and the
 * Firestore mirror: services/savedQuestionStore. Documented for other screens
 * in pass/SAVED-api.md.
 *
 * `prepareSavedSet` turns saved questions into a practice paper ("Réviser"),
 * opened in ExamTake with immediate feedback like "Mes erreurs".
 */
import { useCallback, useMemo } from 'react';
import useStore from '../contexts/store';
import { useSavedStore, GUEST_OWNER, currentSavedOwner } from '../services/savedQuestionStore';
import {
  liveItems, newestFirst, savedKey, snippetOf, compactQuestion, isRealPaperId,
  type SavedMap, type SavedQuestion,
} from '../utils/savedQuestions';
import { buildPracticePaper, questionKey, type QuestionCandidate } from '../utils/similarQuestions';
import { fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { flattenQuestions } from '../utils/examUtils';
import { withContexts } from '../utils/questionContext';
import { gradableFirst } from '../utils/gradable';
import type { LevelId } from './usePracticeSessions';

export type { SavedQuestion } from '../utils/savedQuestions';

/** A question as a screen holds it. */
export type SaveInput = {
  q: any;
  /** The paper being taken (a practice set's own id is fine: `_source` wins). */
  examId: string;
  /** Flat index in that paper. */
  index?: number;
  /** Display subject ("Mathématiques"). */
  subject: string;
  chapter?: string | null;
};

/** The source paper of a question: its `_source` when it was copied into a set. */
function sourceOf(input: Pick<SaveInput, 'q' | 'examId' | 'index'>): { examId: string; index?: number } {
  const src = input.q?._source?.exam_id;
  if (src) return { examId: String(src) };
  return { examId: String(input.examId ?? ''), ...(input.index != null && isRealPaperId(input.examId) ? { index: input.index } : {}) };
}

/** The saved-question key of a question (same rule as the store). */
export function savedKeyOf(input: Pick<SaveInput, 'q' | 'examId'>): string {
  return savedKey(sourceOf({ q: input.q, examId: input.examId }).examId, questionKey(input.q));
}

/** The entry `toggle` stores for a question. */
export function savedEntryOf(input: SaveInput): Omit<SavedQuestion, 'at' | 'savedAt' | 'removed'> {
  const src = sourceOf(input);
  const qid = questionKey(input.q);
  return {
    key: savedKey(src.examId, qid),
    examId: src.examId,
    qid,
    ...(src.index != null ? { index: src.index } : {}),
    subject: String(input.subject ?? ''),
    ...(input.chapter ? { chapter: String(input.chapter) } : {}),
    snippet: snippetOf(input.q?.question ?? input.q?.q ?? ''),
    // No real paper behind it (a quiz-bank item in a daily): keep a copy.
    ...(isRealPaperId(src.examId) ? {} : { q: compactQuestion(input.q) }),
  };
}

const EMPTY: SavedMap = {};

export function useSavedQuestions() {
  const owner = useStore((s: any) => (s?.isAuthenticated && s?.user?.uid ? String(s.user.uid) : GUEST_OWNER));
  const map = useSavedStore((s) => s.byOwner[owner]) ?? EMPTY;
  const items = useMemo(() => newestFirst(liveItems(map)), [map]);
  const toggle = useCallback((input: SaveInput): boolean => {
    const entry = savedEntryOf(input);
    useSavedStore.getState().toggle(currentSavedOwner(), entry);
    const now = useSavedStore.getState().byOwner[currentSavedOwner()]?.[entry.key];
    return !!now && !now.removed;
  }, []);
  const isSaved = useCallback((key: string) => !!map[key] && !map[key].removed, [map]);
  const remove = useCallback((key: string) => useSavedStore.getState().remove(currentSavedOwner(), key), []);
  return { count: items.length, items, toggle, isSaved, remove };
}

/** Saved entries back as questions (papers fetched once each; offline packs work). */
export async function savedCandidates(items: SavedQuestion[], fetchPaper: (id: string) => Promise<any> = fetchSingleExam): Promise<QuestionCandidate[]> {
  const papers = new Map<string, any[] | null>();
  const out: QuestionCandidate[] = [];
  for (const e of items) {
    if (e.q) { out.push({ q: { ...e.q, ...(e.chapter && !e.q.chapter && !e.q.chapters ? { chapter: e.chapter } : {}) }, examId: e.examId, subject: e.subject }); continue; }
    if (!papers.has(e.examId)) {
      const paper = await fetchPaper(e.examId).catch(() => null);
      papers.set(e.examId, paper ? withContexts(flattenQuestions(paper) as any[], paper) : null);
    }
    const flat = papers.get(e.examId);
    if (!flat) continue;
    let i = flat.findIndex((q) => questionKey(q) === e.qid);
    if (i < 0 && e.index != null && flat[e.index] && questionKey(flat[e.index]) === e.qid) i = e.index;
    if (i < 0) continue;
    const q = flat[i];
    out.push({ q: e.chapter && !q?.chapter && !q?.chapters ? { ...q, chapter: e.chapter } : q, examId: e.examId, subject: e.subject, index: i });
  }
  return out;
}

/** At most this many questions in one "Réviser" set. */
export const SAVED_SET_MAX = 20;

/**
 * "Réviser": the saved questions (newest first, or `keys` only) as a practice
 * paper. Returns its id, or null when none could be loaded.
 */
export async function prepareSavedSet({ items, level, title, keys, max = SAVED_SET_MAX }: {
  items: SavedQuestion[];
  level: LevelId;
  title: string;
  keys?: string[];
  max?: number;
}): Promise<string | null> {
  const want = keys ? new Set(keys) : null;
  const picked = (want ? items.filter((e) => want.has(e.key)) : items).slice(0, max * 2);
  const cands = await savedCandidates(picked);
  // Same rule as every set: auto-gradable first, written ones only top up.
  const set = gradableFirst(cands, max, (c) => c.q);
  if (!set.length) return null;
  const seed = `saved:${set.map((c) => questionKey(c.q)).join(',')}:${Date.now()}`;
  const paper = buildPracticePaper({ items: set, kind: 'similar', seed, level, title });
  await registerLocalExam(paper);
  return paper.exam_id;
}
