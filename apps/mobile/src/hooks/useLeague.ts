/** logic.md 1.11: the football league: the season of the club, its rounds, and its matches. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import type { LeagueRound, LeagueView, MatchStartResponse } from '../types';
import { useAuth } from './useAuth';

// Under ['gameModes']: whatever refreshes the modes after a match refreshes the league too.
const viewKey = (token: string, teamId: number) => ['gameModes', 'league', 'view', token, teamId];

/** The newest season with its table and fixtures, the season that can be entered, and the past ones. */
export function useLeague(teamId: number) {
  const { token } = useAuth();

  return useQuery<LeagueView>({
    queryKey: viewKey(token, teamId),
    queryFn: async () => apiClient(`/api/v1/leagues/team/${teamId}`, { token }) as Promise<LeagueView>,
    enabled: Boolean(token && teamId > 0),
  });
}

/** Enters the next season (LG10). While one is running the server answers with that one. */
export function useStartLeagueSeason(teamId: number) {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<LeagueView, Error, void>({
    mutationFn: async () =>
      apiClient(`/api/v1/leagues/team/${teamId}/seasons`, { method: 'POST', token }) as Promise<LeagueView>,
    onSuccess: (data) => {
      qc.setQueryData(viewKey(token, teamId), data);
    },
  });
}

/** The ten matches of one round, with who scored and assisted once they are over. */
export function useLeagueRound(seasonId: number, round: number) {
  const { token } = useAuth();

  return useQuery<LeagueRound>({
    queryKey: ['gameModes', 'league', 'round', token, seasonId, round],
    queryFn: async () =>
      apiClient(`/api/v1/leagues/seasons/${seasonId}/rounds/${round}`, { token }) as Promise<LeagueRound>,
    enabled: Boolean(token && seasonId > 0 && round > 0),
  });
}

/** Starts the club's match of the current round, or gives back the one that was left before its end (LG6). */
export function useStartLeagueMatch() {
  const { token } = useAuth();

  return useMutation<MatchStartResponse, Error, { fixtureId: number | string }>({
    mutationFn: async ({ fixtureId }) =>
      apiClient('/api/v1/matches/league/start', {
        method: 'POST',
        token,
        body: { fixtureId: Number(fixtureId) },
      }) as Promise<MatchStartResponse>,
  });
}
