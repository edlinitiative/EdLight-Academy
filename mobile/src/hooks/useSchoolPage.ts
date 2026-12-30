/**
 * useSchoolPage: the Mon école page's data (utils/schoolPage buildSchoolPage).
 *
 * Reads what Home already reads (the trivia profile's school, this week's
 * school collectives), plus, once the school is past the gate, the public
 * weekly entries of its top SCHOOL_PAGE_CANDIDATES students this week and last
 * week (the same leaderboards/{week}/entries docs Classement lists), to check
 * that a name may be shown and to measure progress.
 *
 * The shared goal: last week's school collectives, from the same endpoint
 * that gives this week's progress (?week=<prevWeekId>: the closed week's
 * snapshot, one doc server-side), give the school's last-week total. Same
 * source, same scope as the progress, and the same number on every phone.
 * If the endpoint cannot answer for last week, the goal is hidden.
 *
 * `preview` (dev only, see schoolPagePreviewOn) swaps in the obviously fake
 * sample for screenshots.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useTrivia } from './useTrivia';
import { useLeaderboard, useCollectives } from './useLeaderboard';
import { getUserWeeklyEntry, getClosedWeekCollectives, isValidAlias, weekId, prevWeekId } from '../services/leaderboardService';
import { buildSchoolPage, schoolCandidates, schoolPagePreviewOn, previewSchoolInput, schoolTotalIn, type SchoolPage, type VisibleEntry } from '../utils/schoolPage';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { SCHOOL_PAGE_MIN_ACTIVE } from '../config/schoolPage';

export function useSchoolPage(params: { preview?: unknown; school?: unknown } = {}): { page: SchoolPage; isLoading: boolean; preview: boolean; myWeekXp: number; school: string | null } {
  const dev = typeof __DEV__ !== 'undefined' && __DEV__;
  const preview = schoolPagePreviewOn(dev, params.preview);
  // Dev only: look at a real school's live week without its account (screenshots).
  const devSchool = dev && typeof params.school === 'string' && params.school.trim() ? params.school.trim() : null;
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const { profile: triviaProfile, isLoading: triviaLoading } = useTrivia();
  const { myEntry } = useLeaderboard(25);
  const { groups, isLoading: groupsLoading } = useCollectives('school', 'week', (!!uid || !!devSchool) && !preview);

  // Same source and order as Home's Mon école row.
  const school: string | null = devSchool ?? (uid
    ? (((triviaProfile as any)?.leaderboard?.school || (myEntry as any)?.school || null) as string | null)
    : null);

  const group = (groups ?? []).find((g: any) => g.key === normalizeName(school ?? ''));
  const open = !!group && Number(group.members) >= SCHOOL_PAGE_MIN_ACTIVE;
  const uids = useMemo(() => (open ? schoolCandidates(groups, school) : []), [open, groups, school]);
  const thisWeek = weekId();
  const lastWeek = prevWeekId();

  const { data: entries, isLoading: entriesLoading } = useQuery({
    queryKey: ['school-page-entries', thisWeek, lastWeek, uids.join(',')],
    enabled: !preview && uids.length > 0,
    staleTime: 2 * 60 * 1000,
    queryFn: async () => {
      const rows = await Promise.all(uids.map(async (id) => {
        const [now, before] = await Promise.all([getUserWeeklyEntry(id, thisWeek), getUserWeeklyEntry(id, lastWeek)]);
        return { id, now, before };
      }));
      const visible: Record<string, VisibleEntry | null> = {};
      const lastWeekXp: Record<string, number> = {};
      for (const r of rows) {
        const e: any = r.now;
        visible[r.id] = e && e.hidden !== true && isValidAlias(e.displayName)
          ? { alias: String(e.displayName), avatar: typeof e.avatar === 'string' ? e.avatar : undefined, activeDays: typeof e.activeDays === 'number' ? e.activeDays : null }
          : null;
        // Only a student whose current entry was read counts as checked.
        if (e) lastWeekXp[r.id] = Math.max(0, Number((r.before as any)?.xp) || 0);
      }
      return { visible, lastWeekXp };
    },
  });

  // Last week's school collectives: one request, same endpoint and scope as
  // `groups`. A closed week never changes, so it is read once per session.
  const { data: lastWeekGroups, isLoading: lastLoading } = useQuery({
    queryKey: ['leaderboard-collectives-closed', 'school', lastWeek],
    enabled: !preview && open,
    staleTime: Infinity,
    queryFn: () => getClosedWeekCollectives('school', lastWeek),
  });
  const lastWeekTotal = lastWeekGroups ? schoolTotalIn(lastWeekGroups, school) : null;

  // "Ta contribution": the student's own entry THIS week (one doc read; the
  // board's myEntry is top-25 only and can be last week's fallback).
  const { data: myWeek } = useQuery({
    queryKey: ['school-page-mine', thisWeek, uid],
    enabled: !preview && !devSchool && !!uid && !!school,
    staleTime: 2 * 60 * 1000,
    queryFn: () => getUserWeeklyEntry(uid as string, thisWeek),
  });
  const myWeekXp = preview ? 0 : Math.max(0, Number((myWeek as any)?.xp) || 0);

  const page = useMemo<SchoolPage>(() => {
    if (preview) return buildSchoolPage(previewSchoolInput());
    return buildSchoolPage({ school, groups, visible: entries?.visible, lastWeekXp: entries?.lastWeekXp, lastWeekTotal: lastWeekTotal ?? null });
  }, [preview, school, groups, entries, lastWeekTotal]);

  const isLoading = !preview && (triviaLoading || groupsLoading || (uids.length > 0 && entriesLoading) || (open && lastLoading));
  return { page, isLoading, preview, myWeekXp, school: preview ? null : school };
}
