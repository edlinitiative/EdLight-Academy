/**
 * useSchoolInsights: Mon école's "what the school is doing" sections
 * (utils/schoolInsights). Public reads only, shared with the Classements
 * categories (same query keys): this week's top board entries, the per-game
 * records doc, this week's school collectives. No writes.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useTrivia } from './useTrivia';
import { useCollectives } from './useLeaderboard';
import { getWeeklyTop, getGameRecords, weekId } from '../services/leaderboardService';
import { CATEGORY_FETCH } from './useBoardCategories';
import { GAMES } from '../data/games';
import { myPlaceInSchool, schoolPlayerUids, schoolRecords, nearbySchools, type MyPlace, type SchoolRecord, type NearbySchool } from '../utils/schoolInsights';

export function useSchoolInsights(school: string | null): { myPlace: MyPlace | null; records: SchoolRecord[]; nearby: NearbySchool[]; myName: string | null } {
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const user = useStore((s: any) => s.user);
  const { profile } = useTrivia();
  const lb: any = (profile as any)?.leaderboard ?? {};
  const enabled = !!school && !!uid;
  const id = weekId();
  const { data: entries } = useQuery({
    queryKey: ['leaderboard-weekly', id, CATEGORY_FETCH],
    queryFn: () => getWeeklyTop(CATEGORY_FETCH, id),
    staleTime: 2 * 60 * 1000,
    enabled,
  });
  const { data: records } = useQuery({
    queryKey: ['leaderboard-records'],
    queryFn: () => getGameRecords(),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
  const { groups } = useCollectives('school', 'week', enabled);
  const gameIds = useMemo(() => GAMES.filter((g) => g.id !== 'trivia').map((g) => g.id), []);
  return useMemo(() => {
    const players = schoolPlayerUids(groups, entries as any[], school);
    const alias = typeof lb.displayName === 'string' && /\p{L}/u.test(lb.displayName) ? lb.displayName : null;
    const first = String(user?.name || user?.displayName || '').trim().split(/\s+/)[0] || null;
    return {
      myPlace: myPlaceInSchool(groups, school, uid),
      records: schoolRecords(records, players, gameIds, uid),
      nearby: nearbySchools(entries as any[], lb.city ?? null, school),
      myName: alias ?? first,
    };
  }, [groups, entries, records, school, uid, gameIds, lb.city, lb.displayName, user?.name, user?.displayName]);
}
