/** logic.md 1.10: the ten clubs whose starting XI has the highest overall. */
import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import type { Leaderboard } from '../types';
import { useAuth } from './useAuth';

export function useLeaderboard() {
  const { token } = useAuth();

  return useQuery<Leaderboard>({
    queryKey: ['leaderboard', token],
    enabled: Boolean(token),
    // A lineup saved since the last visit changes the order.
    refetchOnMount: 'always',
    queryFn: async () => apiClient('/api/v1/teams/leaderboard', { token }) as Promise<Leaderboard>,
  });
}
