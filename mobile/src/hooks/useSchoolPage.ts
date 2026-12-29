/**
 * useSchoolPage: the Mon école page's data (utils/schoolPage buildSchoolPage).
 *
 * Reads what Home already reads (the trivia profile's school, this week's
 * school collectives), plus, once the school is past the gate, the public
 * weekly entries of its top SCHOOL_PAGE_CANDIDATES students this week and last
 * week (the same leaderboards/{week}/entries docs Classement lists), to check
 * that a name may be shown and to measure progress.
 *
 * `preview` (dev only, see schoolPagePreviewOn) swaps in the obviously fake
 * sample for screenshots.
 */
import { useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useTrivia } from './useTrivia';
import { useLeaderboard, useCollectives } from './useLeaderboard';
import { getUserWeeklyEntry, isValidAlias, weekId, prevWeekId } from '../services/leaderboardService';
import { buildSchoolPage, schoolCandidates, schoolPagePreviewOn, previewSchoolInput, freezeGoalTarget, type SchoolPage, type VisibleEntry, type FrozenGoal } from '../utils/schoolPage';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { SCHOOL_PAGE_MIN_ACTIVE } from '../config/schoolPage';

const GOAL_KEY = 'edlight:school-goal';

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

  // The week's goal, fixed at the first target computed this week (utils/schoolPage freezeGoalTarget).
  const [stored, setStored] = useState<FrozenGoal | null | undefined>(undefined);
  useEffect(() => {
    let on = true;
    AsyncStorage.getItem(GOAL_KEY).then((raw) => { if (on) setStored(raw ? JSON.parse(raw) : null); }).catch(() => { if (on) setStored(null); });
    return () => { on = false; };
  }, []);

  const page = useMemo<SchoolPage>(() => {
    if (preview) return buildSchoolPage(previewSchoolInput());
    const built = buildSchoolPage({ school, groups, visible: entries?.visible, lastWeekXp: entries?.lastWeekXp });
    if (built.state !== 'open' || !school || stored === undefined) return built;
    const fz = freezeGoalTarget(stored, school, thisWeek, built.goal?.target ?? null);
    return { ...built, goal: fz ? { target: fz.target, done: built.weekXp } : null };
  }, [preview, school, groups, entries, stored, thisWeek]);

  const toStore = page.state === 'open' && school && stored !== undefined && entries
    ? freezeGoalTarget(stored, school, thisWeek, page.goal?.target ?? null)?.store ?? null : null;
  useEffect(() => {
    if (!toStore) return;
    setStored(toStore);
    AsyncStorage.setItem(GOAL_KEY, JSON.stringify(toStore)).catch(() => {});
  }, [toStore?.school, toStore?.week, toStore?.target]); // eslint-disable-line react-hooks/exhaustive-deps

  const isLoading = !preview && (triviaLoading || groupsLoading || (uids.length > 0 && entriesLoading));
  return { page, isLoading, preview };
}
