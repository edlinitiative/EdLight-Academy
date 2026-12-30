/**
 * useBoardCategories: the Classements category boards (utils/boardCategories).
 *
 * Reads only public board data, all of it already read elsewhere in the app:
 * this week's and last week's top CATEGORY_FETCH entries, the per-game
 * records doc and the département collectives. No writes.
 */
import { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useTrivia } from './useTrivia';
import { useCollectives } from './useLeaderboard';
import { getWeeklyTop, getGameRecords, weekId, prevWeekId } from '../services/leaderboardService';
import { buildBoardCategories, type BoardCategory } from '../utils/boardCategories';
import { GAMES } from '../data/games';

export const CATEGORY_FETCH = 100;

export function useBoardCategories(enabled = true): { categories: BoardCategory[]; isLoading: boolean } {
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const { profile } = useTrivia();
  const lb: any = (profile as any)?.leaderboard ?? {};
  const thisId = weekId();
  const lastId = prevWeekId();
  const { data: thisWeek, isLoading: l1 } = useQuery({
    queryKey: ['leaderboard-weekly', thisId, CATEGORY_FETCH],
    queryFn: () => getWeeklyTop(CATEGORY_FETCH, thisId),
    staleTime: 2 * 60 * 1000,
    enabled,
  });
  const { data: lastWeek, isLoading: l2 } = useQuery({
    queryKey: ['leaderboard-weekly', lastId, CATEGORY_FETCH],
    queryFn: () => getWeeklyTop(CATEGORY_FETCH, lastId),
    staleTime: 10 * 60 * 1000,
    enabled,
  });
  const { data: records } = useQuery({
    queryKey: ['leaderboard-records'],
    queryFn: () => getGameRecords(),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
  const { groups: departments } = useCollectives('department', 'week', enabled);
  const { groups: cities } = useCollectives('city', 'week', enabled);

  const categories = useMemo(() => buildBoardCategories({
    myUid: uid,
    thisWeek: thisWeek as any[],
    lastWeek: lastWeek as any[],
    fetchSize: CATEGORY_FETCH,
    records,
    gameIds: GAMES.filter((g) => g.id !== 'trivia').map((g) => g.id),
    departments,
    cities,
    mySchool: lb.school ?? null,
    myCity: lb.city ?? null,
    myDepartment: lb.department ?? null,
  }), [uid, thisWeek, lastWeek, records, departments, cities, lb.school, lb.city, lb.department]);

  return { categories, isLoading: enabled && (l1 || l2) };
}
