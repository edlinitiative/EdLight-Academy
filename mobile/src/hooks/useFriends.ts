/**
 * useFriends — "Mes amis" data: the overview (friends, requests, my code,
 * privacy settings) and suggestions, keyed by the signed-in uid so another
 * account on this device never sees them (lifecycle/queryKeys.ts).
 */
import { useCallback } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { queryKeys } from '../lifecycle/queryKeys';
import { getBlockedStudents, getFriendsOverview, getFriendSuggestions } from '../services/friendsService';

export function useFriends(opts: { suggestions?: boolean } = {}) {
  const uid = useStore((s: any) => s.user?.uid ?? null) as string | null;
  const qc = useQueryClient();
  const overview = useQuery({
    queryKey: queryKeys.myFriends(uid),
    queryFn: () => getFriendsOverview(),
    enabled: !!uid,
    staleTime: 60 * 1000,
    retry: 1,
  });
  const suggestions = useQuery({
    queryKey: queryKeys.friendSuggestions(uid),
    queryFn: async () => (await getFriendSuggestions()).suggestions,
    enabled: !!uid && !!opts.suggestions,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });
  const refresh = useCallback(async () => {
    await Promise.all([
      qc.invalidateQueries({ queryKey: queryKeys.myFriends(uid) }),
      qc.invalidateQueries({ queryKey: queryKeys.friendSuggestions(uid) }),
      qc.invalidateQueries({ queryKey: queryKeys.blockedStudents(uid) }),
    ]);
  }, [qc, uid]);
  return {
    signedIn: !!uid,
    data: overview.data ?? null,
    loading: overview.isPending && !!uid,
    failed: overview.isError && !overview.data,
    suggestions: suggestions.data ?? [],
    suggestionsLoading: suggestions.isPending && !!uid && !!opts.suggestions,
    pendingCount: overview.data?.incoming.length ?? 0,
    friendCount: overview.data?.friends.length ?? 0,
    refresh,
  };
}

/** Réglages › Confidentialité › Bloqués. */
export function useBlockedStudents(enabled = true) {
  const uid = useStore((s: any) => s.user?.uid ?? null) as string | null;
  const q = useQuery({
    queryKey: queryKeys.blockedStudents(uid),
    queryFn: async () => (await getBlockedStudents()).blocked,
    enabled: !!uid && enabled,
    staleTime: 60 * 1000,
    retry: 1,
  });
  return { blocked: q.data ?? [], loading: q.isPending && !!uid && enabled, failed: q.isError && !q.data, refetch: q.refetch };
}
