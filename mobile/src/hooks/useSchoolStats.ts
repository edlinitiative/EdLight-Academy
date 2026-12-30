/**
 * useSchoolStats: the school's public aggregates for Mon école
 * (services/schoolStatsService, utils/schoolStatsView), plus the student's
 * "Apparaître parmi les meilleurs de mon école" switch.
 *
 * The document changes once a night, so it is cached for 30 minutes. Hiding
 * drops the student's own row locally at once (the server removes it from the
 * document too); showing again waits for the next nightly run.
 */
import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { getSchoolStats, getShowInSchoolTop, setShowInSchoolTop } from '../services/schoolStatsService';
import { schoolStatsId, type SchoolStatsDoc } from '../../../shared/schoolStats';
import { schoolPagePreviewOn } from '../utils/schoolPage';
import { schoolStatsView, type SchoolStatsView } from '../utils/schoolStatsView';

export const schoolStatsKey = (school: string | null | undefined) => ['school-stats', schoolStatsId(school)] as const;
export const schoolTopPrefKey = (uid: string | null) => ['school-top-pref', uid] as const;

export function useShowInSchoolTop(): { show: boolean; loading: boolean; setShow: (v: boolean) => Promise<boolean>; saving: boolean } {
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const qc = useQueryClient();
  const { data, isLoading } = useQuery({
    queryKey: schoolTopPrefKey(uid),
    queryFn: () => getShowInSchoolTop(uid),
    enabled: !!uid,
    staleTime: 10 * 60 * 1000,
  });
  const m = useMutation({
    mutationFn: (v: boolean) => setShowInSchoolTop(uid as string, v),
    onMutate: (v: boolean) => { qc.setQueryData(schoolTopPrefKey(uid), v); },
    onSuccess: (ok: boolean, v: boolean) => { if (!ok) qc.setQueryData(schoolTopPrefKey(uid), !v); },
  });
  return { show: data !== false, loading: !!uid && isLoading, setShow: (v: boolean) => m.mutateAsync(v), saving: m.isPending };
}

/** Dev preview only (edlight://ecole?preview=1): obviously sample numbers, never shipped data. */
export function previewSchoolStats(): SchoolStatsDoc {
  return {
    v: 1, key: 'exemple', label: 'École exemple', weekId: 'preview', updatedAt: 0, minN: 5, activeThisWeek: 24,
    byClass: { '9e': 5, NS2: 6, NS3: 8, NS4: 11 }, bacPrep: 11,
    topSubjects: [{ subject: 'MATH', students: 14 }, { subject: 'PHYS', students: 9 }, { subject: 'CHEM', students: 6 }],
    topGames: [{ game: 'calcul', players: 12 }, { game: 'memoire', players: 8 }],
    popularTournaments: [{ id: 'demo', title: 'Tournoi exemple', players: 7 }],
    regional: { department: 'Ouest', departmentId: 'ouest', rank: 3, of: 12, activeInDepartment: 140 },
    topStudents: [
      { tag: 'p1', alias: 'Exemple A.', xpWeek: 1240, records: 2, streak: 6 },
      { tag: 'p2', alias: 'Exemple B.', xpWeek: 980, records: 0, streak: 4 },
      { tag: 'p3', alias: 'Exemple C.', xpWeek: 610, records: 1, streak: 0 },
    ],
  };
}

export function useSchoolStats(school: string | null, opts: { preview?: unknown } = {}): { view: SchoolStatsView | null; isLoading: boolean; hideMe: () => Promise<boolean> } {
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const lang = useStore((s: any) => s.language) === 'ht' ? 'ht' : 'fr';
  const preview = schoolPagePreviewOn(typeof __DEV__ !== 'undefined' && __DEV__, opts.preview);
  const enabled = !preview && !!schoolStatsId(school);
  const { data: live, isLoading } = useQuery({
    queryKey: schoolStatsKey(school),
    queryFn: () => getSchoolStats(school),
    enabled,
    staleTime: 30 * 60 * 1000,
  });
  const data = preview ? previewSchoolStats() : live;
  const pref = useShowInSchoolTop();
  const view = useMemo(() => {
    const v = schoolStatsView(data, { uid, lang });
    // Hidden by the switch: never show the student's own row, even before the night.
    if (v && !pref.show && v.meListed) {
      const top = v.top.filter((s) => !s.mine).map((s, i) => ({ ...s, place: i + 1 }));
      return { ...v, top, meListed: false };
    }
    return v;
  }, [data, uid, lang, pref.show]);
  return { view, isLoading: enabled && isLoading, hideMe: () => pref.setShow(false) };
}
