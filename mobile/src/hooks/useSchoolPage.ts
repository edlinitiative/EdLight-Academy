/**
 * useSchoolPage: the Mon école page's data (utils/schoolPage buildSchoolPage).
 *
 * Reads what Home already reads (the trivia profile's school, this week's
 * school collectives), plus, once the school is past the gate, the public
 * weekly entries of its top SCHOOL_PAGE_CANDIDATES students this week and last
 * week (the same leaderboards/{week}/entries docs Classement lists), to check
 * that a name may be shown and to measure progress.
 *
 * The shared goal: last week's board entries (top SCHOOL_GOAL_SCAN by XP),
 * aggregated exactly as the collectives endpoint aggregates this week, give
 * the school's last-week total. Last week is closed, so every classmate's
 * phone reads the same entries and shows the same goal: no per-device
 * storage, no server write.
 *
 * `preview` (dev only, see schoolPagePreviewOn) swaps in the obviously fake
 * sample for screenshots.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useTrivia } from './useTrivia';
import { useLeaderboard, useCollectives } from './useLeaderboard';
import { getUserWeeklyEntry, getWeeklyTop, isValidAlias, weekId, prevWeekId } from '../services/leaderboardService';
import { buildSchoolPage, schoolCandidates, schoolPagePreviewOn, previewSchoolInput, schoolLastWeekTotal, type SchoolPage, type VisibleEntry } from '../utils/schoolPage';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { SCHOOL_PAGE_MIN_ACTIVE } from '../config/schoolPage';

/**
 * How many of last week's entries (by XP) are read for the goal's base. A
 * closed week ranked by XP: every phone reads the same docs, so the goal is
 * identical everywhere; a student below this rank adds little to the total.
 */
const SCHOOL_GOAL_SCAN = 500;

export function useSchoolPage(params: { preview?: unknown; school?: unknown } = {}): { page: SchoolPage; isLoading: boolean; preview: boolean } {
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

  // Last week's school total: same entries, same aggregation as the board.
  const { data: lastWeekTotal, isLoading: lastLoading } = useQuery({
    queryKey: ['school-page-last-week-total', lastWeek, normalizeName(school ?? '')],
    enabled: !preview && open,
    staleTime: Infinity,
    queryFn: async () => {
      const rows = await getWeeklyTop(SCHOOL_GOAL_SCAN, lastWeek);
      return schoolLastWeekTotal(rows.filter((e: any) => isValidAlias(e.displayName)), school);
    },
  });

  const page = useMemo<SchoolPage>(() => {
    if (preview) return buildSchoolPage(previewSchoolInput());
    return buildSchoolPage({ school, groups, visible: entries?.visible, lastWeekXp: entries?.lastWeekXp, lastWeekTotal: lastWeekTotal ?? null });
  }, [preview, school, groups, entries, lastWeekTotal]);

  const isLoading = !preview && (triviaLoading || groupsLoading || (uids.length > 0 && entriesLoading) || (open && lastLoading));
  return { page, isLoading, preview };
}
