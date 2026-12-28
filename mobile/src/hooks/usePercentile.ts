/**
 * "Top X %" per subject (SPEC-PERCENTILE, shared/percentile.ts).
 *
 *   publishing          services/standingPublisher usePublishStanding (from useMonBacCore)
 *   usePercentile       siteStats/percentiles (public, 12 h stale, persisted)
 *                       + the student's own Mon Bac row + 30-day trend →
 *                       per subject { value, meta, spoken } or null
 *
 * Ships dark (Ted, 2026-12-28): until a group reaches 50 eligible students the
 * aggregate has no groups and a subject shows only the student's own gain
 * ("+6 pts en 30 j") when it is ≥ 2 points, else nothing.
 */
import { useCallback, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { doc, getDoc } from 'firebase/firestore';
import useStore from '../contexts/store';
import { db } from '../services/firebase';
import { buildReadinessHistory, trendOver } from '../utils/examReadinessHistory';
import { percentileView, percentileLabel, PERCENTILES_DOC, type PercentilesDoc, type PercentileView, type PercentileLabel } from '../../../shared/percentile';
import { useMonBacCore } from './useMonBac';
import { useTrivia } from './useTrivia';

export const PERCENTILES_KEY = ['percentiles'] as const;
const TWELVE_HOURS = 12 * 60 * 60 * 1000;

export async function fetchPercentiles(): Promise<PercentilesDoc | null> {
  const snap = await getDoc(doc(db, 'siteStats', PERCENTILES_DOC));
  return snap.exists() ? (snap.data() as PercentilesDoc) : null;
}

export function usePercentilesDoc(enabled = true) {
  return useQuery({ queryKey: PERCENTILES_KEY, queryFn: fetchPercentiles, staleTime: TWELVE_HOURS, enabled });
}

export type SubjectPercentile = { view: Exclude<PercentileView, null>; label: PercentileLabel };

/** Per subject of the student's own exam: what the Top X % row shows, or null (show nothing). */
export function usePercentile(): (subject: string) => SubjectPercentile | null {
  const ht = useStore((s) => s.language) === 'ht';
  const signedIn = useStore((s) => !!s.isAuthenticated && !!s.user?.uid);
  const { exam, prep, prepInputs } = useMonBacCore();
  const bac = exam.own && exam.kind === 'bac' && !!exam.track;
  const { data: pdoc } = usePercentilesDoc(signedIn && bac);
  const { profile } = useTrivia();
  const optedIn = (profile as any)?.leaderboard?.optedIn !== false;
  const history = useMemo(() => (bac && prepInputs ? buildReadinessHistory(prepInputs).bySubject : {}), [bac, prepInputs]);
  const rows = useMemo(() => new Map(prep.rows.map((r) => [r.subject, r])), [prep.rows]);

  return useCallback((subject: string) => {
    if (!bac) return null;
    const r = rows.get(subject);
    const view = percentileView({
      doc: pdoc ?? null,
      own: r && r.pct != null ? { pct: r.pct, q: r.questions, lastAt: r.lastAt ?? 0 } : null,
      track: exam.track,
      subject,
      trend30: trendOver(history[subject] ?? [], 30),
      optedIn,
      signedIn,
    });
    const label = percentileLabel(view, { track: exam.track, ht });
    return view && label ? { view, label } : null;
  }, [bac, rows, pdoc, exam.track, history, optedIn, signedIn, ht]);
}
