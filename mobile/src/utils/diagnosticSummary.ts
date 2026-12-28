/**
 * The diagnostic's payoff (R10): a small summary written on this phone when
 * "Mesurer mon niveau" is submitted, read by Home and Profil (W2) for the
 * "≈ 11/20 / 3 chapitres à travailler" moment and guest "Mes progrès".
 *
 *   estimate20  right answers over all questions, on 20 (sessionSummary
 *               estimateOn20; null under its minimum)
 *   correct / total
 *   weakest     up to 3 skills of the run with a miss, weakest first
 *               (rate of right answers, then the most asked): chapters
 *               first, then a subject for untagged questions (`kind` says
 *               which, so copy never calls a subject a chapter)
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

export type DiagnosticWeak = {
  skillId: string;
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
  weakest: DiagnosticWeak[];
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
  const weakest = Array.from(groups.entries())
    .filter(([, g]) => g.ok < g.n)
    .sort(([a, x], [b, y]) => Number(isSubjectSkillId(a)) - Number(isSubjectSkillId(b))
      || x.ok / x.n - y.ok / y.n
      || y.n - x.n
      || x.first - y.first)
    .slice(0, Math.max(0, max))
    .map(([id, g]): DiagnosticWeak => {
      const subjectLevel = isSubjectSkillId(id);
      return {
        skillId: id,
        kind: subjectLevel ? 'subject' : 'chapter',
        ...(subjectLevel ? {} : { chapterId: id }),
        ...(g.row.subject || subjectLevel ? { subject: g.row.subject || id.slice(SUBJECT_SKILL_PREFIX.length) } : {}),
        label: labelOf(id, g.row),
        correct: g.ok,
        total: g.n,
      };
    });
  const c = Math.max(0, Math.round(correct));
  return { v: 1, estimate20: estimateOn20(c, total), correct: c, total, weakest, at };
}

/** A stored summary, or null when it is missing or unreadable. */
export function parseDiagnosticSummary(raw: string | null | undefined): DiagnosticSummary | null {
  if (!raw) return null;
  try {
    const s = JSON.parse(raw);
    if (!s || typeof s !== 'object' || typeof s.at !== 'number' || typeof s.total !== 'number') return null;
    return {
      v: 1,
      estimate20: typeof s.estimate20 === 'number' ? s.estimate20 : null,
      correct: Number(s.correct) || 0,
      total: s.total,
      weakest: Array.isArray(s.weakest) ? s.weakest.filter((w: any) => w && typeof w.skillId === 'string') : [],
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
