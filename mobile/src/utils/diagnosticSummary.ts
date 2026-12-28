/**
 * The diagnostic's payoff (R10): a small summary written on this phone when
 * "Mesurer mon niveau" is submitted, read by Home and Profil (W2) for the
 * "≈ 11/20 / 3 chapitres à travailler" moment and guest "Mes progrès".
 *
 *   estimate20  on 20 (null under sessionSummary's minimum): weighted by the
 *               filière's Bac coefficients (TRACK_COEFFICIENTS) when the
 *               answers span 2+ subjects that carry one (`weighted` true,
 *               shown "≈ 11/20"), else right answers over all questions
 *               (shown "11/20 justes"); estimateLabel says which
 *   correct / total
 *   weakest     up to 3 skills "à travailler", weakest first (rate of
 *               right answers, then the most asked): chapters first, then a
 *               subject for untagged questions (`kind` says which, so copy
 *               never calls a subject a chapter)
 *   verify      up to 3 skills "à vérifier": one miss is not a weakness
 *               (R12 decision 2). Each daily opens with up to 2 check
 *               questions of these chapters (R14 decision 1,
 *               pendingVerifyTargets → dailySkillPlan `checks`); the first
 *               answer after the diagnostic settles it (verifyStatusOf):
 *               right = cleared, wrong = promoted to "à travailler"
 *               (promotedVerifyTargets → the daily's weak slots;
 *               diagnosticWeakNow for Home / Profil lists)
 *   at          when it was taken (epoch ms)
 *
 * Stored in AsyncStorage per student (`uid`, else 'guest');
 * useDiagnosticSummary (also exported from hooks/useDiagnosticSummary) reads
 * it. Pure apart from the storage helpers and the hook at the end.
 */
import React, { useCallback, useEffect, useState } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../contexts/store';
import { estimateOn20, primarySkillId, ESTIMATE_MIN_QUESTIONS, type SessionRow } from './sessionSummary';
import { answeredOf, isSubjectSkillId, skillState, weakestSkillsOf, SUBJECT_SKILL_PREFIX, type SkillMap, type SkillRecord, type SkillState } from './skills';

/**
 * R12 decision (2), honest weakness from a 20-question diagnostic:
 *   'travailler'  ≥ 2 misses, or no right answer when it was asked ≥ 2 times
 *   'verifier'    a single miss (could be a slip): check before planning on it
 * null when the skill had no miss.
 */
export type WeakLevel = 'travailler' | 'verifier';
export function weakLevelOf(correct: number, total: number): WeakLevel | null {
  const n = Math.max(0, Math.round(Number(total) || 0));
  const ok = Math.max(0, Math.min(n, Math.round(Number(correct) || 0)));
  const misses = n - ok;
  if (misses <= 0) return null;
  if (misses >= 2 || (ok === 0 && n >= 2)) return 'travailler';
  return 'verifier';
}

export type DiagnosticWeak = {
  skillId: string;
  level: WeakLevel;
  kind: 'chapter' | 'subject';
  chapterId?: string;
  subject?: string;
  /** Display title when it was taken (readers may relabel from chapterId). */
  label: string;
  correct: number;
  total: number;
};

export type DiagnosticSummary = {
  v: 1;
  estimate20: number | null;
  /** estimate20 is coefficient-weighted (true) or raw right answers (absent / false). */
  weighted?: boolean;
  correct: number;
  total: number;
  /** "À travailler" only (weakLevelOf), weakest first. */
  weakest: DiagnosticWeak[];
  /** "À vérifier": a single miss, weakest first. */
  verify: DiagnosticWeak[];
  at: number;
  /** R26: "à vérifier" chapter ids the daily found no gradable check for (withUncheckable): out of the plan. */
  unchecked?: string[];
};

export const DIAGNOSTIC_WEAKEST = 3;

export const diagnosticSummaryKey = (uid: string | null | undefined) => `edlight:diagnostic-summary:${uid || 'guest'}`;

/** Build the summary from the graded rows of the diagnostic. */
export function buildDiagnosticSummary({ rows, correct, total, labelOf, at = Date.now(), max = DIAGNOSTIC_WEAKEST, coefficients }: {
  rows: SessionRow[];
  /** Right answers over the whole set (unanswered count as not right). */
  correct: number;
  total: number;
  labelOf: (skillId: string, row: SessionRow) => string;
  at?: number;
  max?: number;
  /** The filière's Bac coefficients by subject (TRACK_COEFFICIENTS[track]); raw estimate without. */
  coefficients?: Record<string, number> | null;
}): DiagnosticSummary {
  const groups = new Map<string, { row: SessionRow; n: number; ok: number; first: number }>();
  rows.forEach((r, i) => {
    const id = primarySkillId(r);
    if (!id) return;
    const g = groups.get(id) ?? { row: r, n: 0, ok: 0, first: i };
    g.n += 1;
    if (r.correct) g.ok += 1;
    groups.set(id, g);
  });
  const missed = Array.from(groups.entries())
    .filter(([, g]) => g.ok < g.n)
    .sort(([a, x], [b, y]) => Number(isSubjectSkillId(a)) - Number(isSubjectSkillId(b))
      || x.ok / x.n - y.ok / y.n
      || y.n - x.n
      || x.first - y.first)
    .map(([id, g]): DiagnosticWeak => {
      const subjectLevel = isSubjectSkillId(id);
      return {
        skillId: id,
        level: weakLevelOf(g.ok, g.n) as WeakLevel,
        kind: subjectLevel ? 'subject' : 'chapter',
        ...(subjectLevel ? {} : { chapterId: id }),
        ...(g.row.subject || subjectLevel ? { subject: g.row.subject || id.slice(SUBJECT_SKILL_PREFIX.length) } : {}),
        label: labelOf(id, g.row),
        correct: g.ok,
        total: g.n,
      };
    });
  const cap = Math.max(0, max);
  const weakest = missed.filter((w) => w.level === 'travailler').slice(0, cap);
  const verify = missed.filter((w) => w.level === 'verifier').slice(0, cap);
  const c = Math.max(0, Math.round(correct));
  const w = weightedEstimate20(rows, total, coefficients);
  return { v: 1, estimate20: w ?? estimateOn20(c, total), ...(w != null ? { weighted: true } : {}), correct: c, total, weakest, verify, at };
}

/**
 * R14 decision 4: the diagnostic's /20 weighted like the Bac. Each subject's
 * rate of right answers counts by its coefficient: Σ coef × rate / Σ coef × 20,
 * over the subjects asked that carry a coefficient. Null (use the raw count)
 * when fewer than 2 such subjects were asked, under the estimate's minimum
 * of questions, or without coefficients. Rows with no subject or a subject
 * without coefficient are left out of the weighting.
 */
export function weightedEstimate20(
  rows: Pick<SessionRow, 'subject' | 'correct'>[],
  total: number,
  coefficients: Record<string, number> | null | undefined,
): number | null {
  if (!coefficients || !(total >= ESTIMATE_MIN_QUESTIONS)) return null;
  const by = new Map<string, { n: number; ok: number }>();
  for (const r of rows ?? []) {
    const co = Number(coefficients[r.subject]) || 0;
    if (!r.subject || co <= 0) continue;
    const g = by.get(r.subject) ?? { n: 0, ok: 0 };
    g.n += 1;
    if (r.correct) g.ok += 1;
    by.set(r.subject, g);
  }
  if (by.size < 2) return null;
  let num = 0;
  let den = 0;
  for (const [subject, g] of by) {
    const co = Number(coefficients[subject]);
    num += co * (g.ok / g.n);
    den += co;
  }
  return den > 0 ? Math.round((num / den) * 20) : null;
}

/**
 * The diagnostic's score as shown: "≈ 11/20" when weighted by coefficients,
 * "11/20 justes" (Kreyòl "11/20 bon") for the raw count. Null without an
 * estimate.
 */
export function estimateLabel(summary: Pick<DiagnosticSummary, 'estimate20' | 'weighted'> | null | undefined, ht?: boolean): string | null {
  const e = summary?.estimate20;
  if (typeof e !== 'number' || !Number.isFinite(e)) return null;
  return summary?.weighted ? `≈ ${e}/20` : ht ? `${e}/20 bon` : `${e}/20 justes`;
}

/** A stored summary, or null when it is missing or unreadable. */
export function parseDiagnosticSummary(raw: string | null | undefined): DiagnosticSummary | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object' || typeof s.at !== 'number' || typeof s.total !== 'number') return null;
    // Summaries written before R12 listed every skill with a miss under
    // `weakest` and had no level: re-sort them by the same rule.
    const all = [...(Array.isArray(s.weakest) ? s.weakest : []), ...(Array.isArray(s.verify) ? s.verify : [])]
      .filter((w: any) => w && typeof w.skillId === 'string')
      .map((w: any): DiagnosticWeak | null => {
        const level = weakLevelOf(Number(w.correct) || 0, Number(w.total) || 0);
        return level ? { ...w, level } : null;
      })
      .filter((w): w is DiagnosticWeak => !!w);
    return {
      v: 1,
      estimate20: typeof s.estimate20 === 'number' ? s.estimate20 : null,
      ...(s.weighted === true ? { weighted: true } : {}),
      correct: Number(s.correct) || 0,
      total: s.total,
      weakest: all.filter((w) => w.level === 'travailler'),
      verify: all.filter((w) => w.level === 'verifier'),
      at: s.at,
    };
  } catch {
    return null;
  }
}

/** True on the local calendar day the diagnostic was taken (Home's one-day payoff). */
export function isDiagnosticDay(summary: Pick<DiagnosticSummary, 'at'> | null | undefined, now: number = Date.now()): boolean {
  if (!summary) return false;
  const a = new Date(summary.at);
  const b = new Date(now);
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

/**
 * Where an "à vérifier" skill stands (R14 decision 1), from the first answer
 * recorded on it after the diagnostic (`at`):
 *   'pending'   no answer since: the daily opens with a check question of it
 *   'cleared'   that answer was right: one slip, nothing to plan
 *   'promoted'  that answer was wrong: now "à travailler"
 * A right answer flagged a guess (g) or excluded from mastery (x) does not
 * decide: the skill stays pending until a real answer. A record touched
 * since but without its attempts list (older wire format) counts as cleared.
 */
export type VerifyStatus = 'pending' | 'cleared' | 'promoted';
export function verifyStatusOf(rec: Pick<SkillRecord, 'lastAt' | 'recent'> | null | undefined, at: number): VerifyStatus {
  if (!rec || !(Number(rec.lastAt) > at)) return 'pending';
  const since = (rec.recent ?? []).filter((a) => Number(a?.t) > at).sort((a, b) => a.t - b.t);
  if (!since.length) return 'cleared';
  // R16 (3): a right answer flagged "au hasard" (g) or excluded from mastery
  // (x) proves nothing, so it leaves the chapter pending; the next real
  // answer decides. A wrong answer always decides.
  const first = since.find((a) => !a.c || !(a.g || a.x));
  if (!first) return 'pending';
  return first.c ? 'cleared' : 'promoted';
}

type SkillLike = Record<string, (Partial<SkillRecord> & { lastAt?: number }) | undefined> | null | undefined;
const recOf = (skills: SkillLike, w: DiagnosticWeak) => (skills?.[w.skillId] ?? (w.chapterId ? skills?.[w.chapterId] : undefined)) as SkillRecord | undefined;

/** The summary's "à vérifier" skills with their status (verifyStatusOf). */
export function verifyStatuses(summary: Pick<DiagnosticSummary, 'verify' | 'at' | 'unchecked'> | null | undefined, skills: SkillLike): Array<{ w: DiagnosticWeak; status: VerifyStatus }> {
  // R26: a chapter with no gradable check question anywhere left the plan.
  const gone = new Set(summary?.unchecked ?? []);
  return (summary?.verify ?? [])
    .filter((w) => !gone.has(w.chapterId ?? w.skillId))
    .map((w) => ({ w, status: verifyStatusOf(recOf(skills, w), summary!.at) }));
}

/**
 * R26: "à vérifier" chapters the daily could not check (no gradable paper or
 * course question of the unit) leave the summary's plan, so no surface keeps
 * showing "À vérifier" for a check that can never run. Pure.
 */
export function withUncheckable<T extends Pick<DiagnosticSummary, 'unchecked'>>(summary: T, ids: string[]): T {
  const next = Array.from(new Set([...(summary.unchecked ?? []), ...ids.filter(Boolean)]));
  return next.length === (summary.unchecked ?? []).length ? summary : { ...summary, unchecked: next };
}

/** withUncheckable on the stored summary (best-effort; guests too). */
export async function markVerifyUncheckable(uid: string | null | undefined, ids: string[]): Promise<void> {
  const summary = await readDiagnosticSummary(uid);
  if (!summary) return;
  const next = withUncheckable(summary, ids);
  if (next !== summary) await saveDiagnosticSummary(uid, next);
}

/**
 * The "à vérifier" chapters not answered since the diagnostic. The daily's
 * weak slots skip them (dailySkillPlan `exclude`): their check question
 * comes first instead (pendingVerifyTargets).
 */
export function pendingVerifyChapters(
  summary: Pick<DiagnosticSummary, 'verify' | 'at' | 'unchecked'> | null | undefined,
  skills: SkillLike,
): Set<string> {
  const out = new Set<string>();
  for (const { w, status } of verifyStatuses(summary, skills)) {
    const id = w.chapterId ?? w.skillId;
    if (id && status === 'pending') out.add(id);
  }
  return out;
}

export type VerifyTarget = { subject: string; chapterId: string };

/**
 * The pending "à vérifier" chapters as daily targets, weakest first (the
 * summary's order). Subject-level skills are left out (a check needs a
 * chapter). `normalize` maps the stored subject to the daily's subject keys.
 */
export function pendingVerifyTargets(
  summary: Pick<DiagnosticSummary, 'verify' | 'at' | 'unchecked'> | null | undefined,
  skills: SkillLike,
  normalize: (s: string) => string = (s) => s,
): VerifyTarget[] {
  return verifyStatuses(summary, skills)
    .filter(({ w, status }) => status === 'pending' && w.kind === 'chapter' && !!w.chapterId && !!w.subject)
    .map(({ w }) => ({ subject: normalize(w.subject!), chapterId: w.chapterId! }));
}

/**
 * The "à vérifier" chapters whose check was missed: "à travailler" now. Kept
 * while the skill model has not yet caught up on its own (state still 'new'
 * or 'weak'); once the chapter has progressed or been mastered the usual
 * weakest-first rules take over.
 */
export function promotedVerifyTargets(
  summary: Pick<DiagnosticSummary, 'verify' | 'at' | 'unchecked'> | null | undefined,
  skills: SkillLike,
  normalize: (s: string) => string = (s) => s,
  now: number = Date.now(),
): VerifyTarget[] {
  return verifyStatuses(summary, skills)
    .filter(({ w, status }) => {
      if (status !== 'promoted' || w.kind !== 'chapter' || !w.chapterId || !w.subject) return false;
      const st = skillState(recOf(skills, w), now, w.skillId);
      return st === 'new' || st === 'weak';
    })
    .map(({ w }) => ({ subject: normalize(w.subject!), chapterId: w.chapterId! }));
}

/**
 * The summary's lists as they stand now, for Home / Profil copy: a missed
 * check moves the chapter from "à vérifier" to "à travailler", a passed
 * check drops it. `weakest` keeps the diagnostic's order, promoted
 * chapters after it (level 'travailler').
 */
export function diagnosticWeakNow(
  summary: DiagnosticSummary | null | undefined,
  skills: SkillLike,
): { weakest: DiagnosticWeak[]; verify: DiagnosticWeak[] } {
  if (!summary) return { weakest: [], verify: [] };
  const st = verifyStatuses(summary, skills);
  return {
    weakest: [...summary.weakest, ...st.filter((x) => x.status === 'promoted').map((x): DiagnosticWeak => ({ ...x.w, level: 'travailler' }))],
    verify: st.filter((x) => x.status === 'pending').map((x) => x.w),
  };
}

/** One chapter (or subject) "à travailler", from the diagnostic or the skill model. */
export type WorkItem = {
  skillId: string;
  kind: 'chapter' | 'subject';
  chapterId?: string;
  subject?: string;
  /** The diagnostic's label (skill-model items have none: readers title them). */
  label?: string;
  /** The skill model's state now ('new' while it has under 3 answers). */
  state: SkillState;
  correct: number;
  total: number;
  source: 'diagnostic' | 'skill';
};

/**
 * THE "à travailler" list (R16 follow-up): Home's hero count, Home's list and
 * the Examens / Cours per-subject counts all read it, so they agree.
 *   1. the diagnostic's "à travailler" as they stand now (diagnosticWeakNow,
 *      missed checks included), kept while the skill model has not caught up
 *      on its own (state 'new' or 'weak': a chapter missed 0/2 is still 'new'
 *      under MIN_ANSWERS_FOR_STATE); dropped once it progressed
 *   2. then every skill the model calls 'weak' not already listed, weakest
 *      first (weakestSkillsOf order)
 * `verify` is the diagnostic's still-pending "à vérifier".
 */
export function workList(
  summary: DiagnosticSummary | null | undefined,
  skills: SkillLike,
  now: number = Date.now(),
): { work: WorkItem[]; verify: DiagnosticWeak[] } {
  const diag = diagnosticWeakNow(summary, skills);
  const work: WorkItem[] = [];
  const seen = new Set<string>();
  for (const w of diag.weakest) {
    const rec = recOf(skills, w);
    const state = skillState(rec, now, w.skillId);
    if (state !== 'new' && state !== 'weak') continue;
    const key = w.chapterId ?? w.skillId;
    if (seen.has(key)) continue;
    seen.add(key); seen.add(w.skillId);
    work.push({
      skillId: w.skillId, kind: w.kind, chapterId: w.chapterId, subject: w.subject, label: w.label, state,
      // R26: answered questions only ("Passer" is not a wrong answer).
      correct: rec?.n ? rec.correct ?? 0 : w.correct, total: rec?.n ? answeredOf(rec) : w.total, source: 'diagnostic',
    });
  }
  for (const s of weakestSkillsOf((skills ?? {}) as SkillMap, 1000, { now })) {
    if (s.state !== 'weak') continue;
    if (seen.has(s.skillId) || (s.chapterId && seen.has(s.chapterId))) continue;
    seen.add(s.skillId); if (s.chapterId) seen.add(s.chapterId);
    const rec = skills?.[s.skillId];
    work.push({
      skillId: s.skillId, kind: isSubjectSkillId(s.skillId) ? 'subject' : 'chapter', chapterId: s.chapterId, subject: s.subject,
      state: s.state, correct: rec?.correct ?? 0, total: s.answered, source: 'skill',
    });
  }
  return { work, verify: diag.verify };
}

/** workList's chapters "à travailler" per subject (Examens / Cours rows). */
export function workCountBySubject(
  summary: DiagnosticSummary | null | undefined,
  skills: SkillLike,
  normalize: (s: string) => string = (s) => s,
  now: number = Date.now(),
): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of workList(summary, skills, now).work) {
    if (w.kind !== 'chapter' || !w.subject) continue;
    const k = normalize(w.subject);
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

/**
 * The diagnostic's still-pending "à vérifier" per subject (R24): a scored
 * Examens / Cours row with one pending says "1 à vérifier" (amber), never
 * "À jour". Subject-level items count for their subject too.
 */
export function verifyCountBySubject(
  summary: DiagnosticSummary | null | undefined,
  skills: SkillLike,
  normalize: (s: string) => string = (s) => s,
): Map<string, number> {
  const out = new Map<string, number>();
  for (const w of diagnosticWeakNow(summary, skills).verify) {
    if (!w.subject) continue;
    const k = normalize(w.subject);
    out.set(k, (out.get(k) ?? 0) + 1);
  }
  return out;
}

export async function saveDiagnosticSummary(uid: string | null | undefined, summary: DiagnosticSummary): Promise<void> {
  try { await AsyncStorage.setItem(diagnosticSummaryKey(uid), JSON.stringify(summary)); } catch { /* best-effort */ }
}

/**
 * The student's summary: their own, else (just signed in) the one taken as a
 * guest on this phone, like the guest skills carried into the account.
 */
export async function readDiagnosticSummary(uid: string | null | undefined): Promise<DiagnosticSummary | null> {
  try {
    const own = parseDiagnosticSummary(await AsyncStorage.getItem(diagnosticSummaryKey(uid)));
    if (own || !uid) return own;
    return parseDiagnosticSummary(await AsyncStorage.getItem(diagnosticSummaryKey(null)));
  } catch {
    return null;
  }
}

/**
 * Home / Profil: the stored summary, re-read when the screen comes into focus
 * (the take flow writes it on submit). `summary` is null until the diagnostic
 * was taken on this phone; `loaded` tells "not taken" from "still reading";
 * `today` is true on the day it was taken (Home's one-day "≈ 11/20" hero).
 * Owner: `uidIn` when given, else the store's user (as the take flow writes).
 */
export function useDiagnosticSummary(uidIn?: string | null) {
  const storeUid = useStore((s: any) => s.user?.uid ?? null);
  const uid = uidIn === undefined ? storeUid : uidIn;
  const [summary, setSummary] = useState<DiagnosticSummary | null>(null);
  const [loaded, setLoaded] = useState(false);
  const read = useCallback(() => {
    let live = true;
    readDiagnosticSummary(uid).then((s) => { if (live) { setSummary(s); setLoaded(true); } });
    return () => { live = false; };
  }, [uid]);
  useEffect(read, [read]);
  useFocusEffect(React.useCallback(() => read(), [read]));
  return { summary, loaded, today: isDiagnosticDay(summary) };
}
