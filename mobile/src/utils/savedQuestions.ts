/**
 * "À revoir": questions a student saved to revise later. Pure model; the
 * persisted store and the Firestore mirror live in services/savedQuestionStore.
 *
 * One entry per question, keyed `<source paper>:<stem hash>` so the same
 * question saved from a past paper, a daily or the diagnostic is one entry.
 * A removal is kept as a tombstone (`removed`, `at` = when) so it reaches the
 * other phone instead of the server copy bringing the question back; the
 * merge keeps, per key, the entry changed last.
 *
 * A question from a real paper is stored as a reference (paper id + stem hash,
 * flat index as a hint). One with no real paper behind it (a quiz-bank item in
 * a daily) carries a compact copy (`q`), since the daily it came from is a
 * local, short-lived document.
 */
import { CUSTOM_EXAM_PREFIX } from './customExam';

/** At most this many saved (live) questions per student. */
export const SAVED_CAP = 500;
/** Removed entries kept for sync at most this long, and at most this many. */
export const TOMBSTONE_DAYS = 60;
export const TOMBSTONE_CAP = 300;
const DAY = 86_400_000;

export type SavedQuestion = {
  key: string;
  /** Source paper id (a real paper), or the practice paper's id when there is none. */
  examId: string;
  /** Stem hash (utils/similarQuestions questionKey). */
  qid: string;
  /** Flat index in the source paper, when known (a hint; the stem hash decides). */
  index?: number;
  /** Display subject ("Mathématiques"). */
  subject: string;
  /** Chapter id (data/questionChapters), when tagged. */
  chapter?: string;
  savedAt: number;
  /** Short start of the stem (math kept whole), shown in the list. */
  snippet: string;
  /** Compact copy, only when no real paper holds the question. */
  q?: Record<string, unknown>;
  /** Last change (save or removal): the merge keeps the latest per key. */
  at: number;
  removed?: boolean;
};

export type SavedMap = Record<string, SavedQuestion>;

export const isRealPaperId = (examId: unknown): boolean => {
  const id = String(examId ?? '').trim();
  return !!id && !id.startsWith(CUSTOM_EXAM_PREFIX);
};

export const savedKey = (examId: string, qid: string): string => `${examId}:${qid}`;

/**
 * The start of a stem, at most `max` characters, cut at a word and never
 * inside a `$…$` / `\(…\)` formula (an unbalanced cut would show raw LaTeX).
 */
export function snippetOf(text: unknown, max = 140): string {
  const s = String(text ?? '').replace(/\s+/g, ' ').trim();
  if (s.length <= max) return s;
  let cut = s.slice(0, max);
  const sp = cut.lastIndexOf(' ');
  if (sp > max * 0.6) cut = cut.slice(0, sp);
  // Unbalanced inline math: back up to before the opening delimiter.
  const dollars = (cut.replace(/\\\$/g, '').match(/\$/g) || []).length;
  if (dollars % 2 === 1) cut = cut.slice(0, cut.lastIndexOf('$'));
  const open = cut.lastIndexOf('\\(');
  if (open >= 0 && cut.indexOf('\\)', open) < 0) cut = cut.slice(0, open);
  return `${cut.replace(/[\s,;:.]+$/, '')}…`;
}

/** The fields of a question worth keeping when no paper holds it. */
export function compactQuestion(q: any): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of ['type', 'question', 'options', 'correct', 'answer', 'explanation', 'chapter', 'chapters', 'points', '_qid', 'context']) {
    if (q?.[k] != null) out[k] = q[k];
  }
  return out;
}

/** Entries saved now (not removed). */
export function liveItems(map: SavedMap): SavedQuestion[] {
  return Object.values(map ?? {}).filter((e) => e && !e.removed);
}

/** Newest first. */
export function newestFirst(list: SavedQuestion[]): SavedQuestion[] {
  return [...list].sort((a, b) => b.savedAt - a.savedAt || (a.key < b.key ? -1 : 1));
}

/**
 * Keep the cap: at most SAVED_CAP live entries (the oldest saves are dropped
 * as tombstones, so the drop syncs too), tombstones pruned by age and count.
 */
export function capSaved(map: SavedMap, now = Date.now()): SavedMap {
  const live = newestFirst(liveItems(map));
  const out: SavedMap = { ...map };
  let changed = false;
  for (const e of live.slice(SAVED_CAP)) { out[e.key] = { ...e, removed: true, at: Math.max(now, e.at) }; changed = true; }
  const dead = Object.values(out).filter((e) => e.removed).sort((a, b) => b.at - a.at);
  dead.forEach((e, i) => {
    if (i >= TOMBSTONE_CAP || now - e.at > TOMBSTONE_DAYS * DAY) { delete out[e.key]; changed = true; }
  });
  return changed ? out : map;
}

/** Save or un-save one question (by its key). */
export function toggleIn(map: SavedMap, item: Omit<SavedQuestion, 'at' | 'savedAt' | 'removed'>, now = Date.now()): SavedMap {
  const cur = map?.[item.key];
  if (cur && !cur.removed) return capSaved({ ...map, [item.key]: { ...cur, removed: true, at: now } }, now);
  return capSaved({ ...map, [item.key]: { ...item, savedAt: now, at: now } }, now);
}

/** Remove one (no-op when it isn't saved). */
export function removeIn(map: SavedMap, key: string, now = Date.now()): SavedMap {
  const cur = map?.[key];
  if (!cur || cur.removed) return map;
  return { ...map, [key]: { ...cur, removed: true, at: now } };
}

/** Join two copies: per key, the entry changed last (a removal at the same time wins). */
export function mergeSaved(a: SavedMap, b: SavedMap, now = Date.now()): SavedMap {
  const out: SavedMap = { ...(a ?? {}) };
  for (const [k, e] of Object.entries(b ?? {})) {
    if (!e || typeof e !== 'object' || !e.key) continue;
    const cur = out[k];
    if (!cur || e.at > cur.at || (e.at === cur.at && e.removed && !cur.removed)) out[k] = e;
  }
  return capSaved(out, now);
}

export function sameSaved(a: SavedMap, b: SavedMap): boolean {
  const ka = Object.keys(a ?? {});
  if (ka.length !== Object.keys(b ?? {}).length) return false;
  return ka.every((k) => b[k] && b[k].at === a[k].at && !!b[k].removed === !!a[k].removed);
}

/** Firestore-safe copy (no undefined fields). */
export function toSavedWire(map: SavedMap): SavedMap {
  return JSON.parse(JSON.stringify(map ?? {}));
}

/** Live entries grouped by subject: groups by their newest save, items newest first. */
export function groupBySubject(map: SavedMap): Array<{ subject: string; items: SavedQuestion[] }> {
  const groups = new Map<string, SavedQuestion[]>();
  for (const e of newestFirst(liveItems(map))) {
    const s = e.subject || '';
    if (!groups.has(s)) groups.set(s, []);
    groups.get(s)!.push(e);
  }
  return Array.from(groups, ([subject, items]) => ({ subject, items }));
}
