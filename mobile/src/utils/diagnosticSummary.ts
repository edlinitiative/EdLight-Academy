/**
 * The diagnostic's payoff (R10): a small summary written on this phone when
 * "Mesurer mon niveau" is submitted, read by Home and Profil (W2) for the
 * "≈ 11/20 / 3 chapitres à travailler" moment and guest "Mes progrès".
 *
 *   estimate20  right answers over all questions, on 20 (sessionSummary
 *               estimateOn20; null under its minimum)
 *   correct / total
 *   weakest     up to 3 skills "à travailler", weakest first (rate of
 *               right answers, then the most asked): chapters first, then a
 *               subject for untagged questions (`kind` says which, so copy
 *               never calls a subject a chapter)
 *   verify      up to 3 skills "à vérifier": one miss is not a weakness
 *               (R12 decision 2). Each gets a 5-question check set
 *               (prepareDiagnosticCheck) and stays out of the daily's weak
 *               slots until it was worked again (pendingVerifyChapters)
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
import { estimateOn20, primarySkillId, type SessionRow } from './sessionSummary';
import { isSubjectSkillId, SUBJECT_SKILL_PREFIX } from './skills';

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
  correct: number;
  total: number;
  /** "À travailler" only (weakLevelOf), weakest first. */
  weakest: DiagnosticWeak[];
  /** "À vérifier": a single miss, weakest first. */
  verify: DiagnosticWeak[];
  at: number;
};

export const DIAGNOSTIC_WEAKEST = 3;

export const diagnosticSummaryKey = (uid: string | null | undefined) => `edlight:diagnostic-summary:${uid || 'guest'}`;

/** Build the summary from the graded rows of the diagnostic. */
export function buildDiagnosticSummary({ rows, correct, total, labelOf, at = Date.now(), max = DIAGNOSTIC_WEAKEST }: {
  rows: SessionRow[];
  /** Right answers over the whole set (unanswered count as not right). */
  correct: number;
  total: number;
  labelOf: (skillId: string, row: SessionRow) => string;
  at?: number;
  max?: number;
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
  return { v: 1, estimate20: estimateOn20(c, total), correct: c, total, weakest, verify, at };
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
 * The "à vérifier" chapters not worked since the diagnostic: no answer in the
 * skill model after `summary.at` (the check set, a daily, anything). The
 * daily keeps them out of its weak slots until then (utils/dailyPractice
 * dailySkillPlan `exclude`), so one slip never becomes a week of the plan.
 */
export function pendingVerifyChapters(
  summary: Pick<DiagnosticSummary, 'verify' | 'at'> | null | undefined,
  skills: Record<string, { lastAt?: number } | undefined> | null | undefined,
): Set<string> {
  const out = new Set<string>();
  for (const w of summary?.verify ?? []) {
    const id = w.chapterId ?? w.skillId;
    if (!id) continue;
    const last = Number(skills?.[w.skillId]?.lastAt ?? skills?.[id]?.lastAt) || 0;
    if (last <= summary!.at) out.add(id);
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
