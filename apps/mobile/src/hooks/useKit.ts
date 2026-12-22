/**
 * logic.md 6.6: kits and shirt numbers, the server calls.
 * Written for mobile (there was no web version of this feature).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import type { MatchAppearance, ShirtNumberChange, TeamKitResponse, TeamKits, UserPlayerCard } from '../types';
import { useAuth } from './useAuth';

/** KT2: the manager's own kits, the goalkeeper shirt and the defaults. */
export function useTeamKit(teamId: number) {
  const { token } = useAuth();

  return useQuery<TeamKitResponse>({
    queryKey: ['teamKit', token, teamId],
    enabled: Boolean(token && teamId > 0),
    queryFn: async () => apiClient(`/api/v1/teams/${teamId}/kit`, { token }) as Promise<TeamKitResponse>,
  });
}

/** KT4: save both kits. A kit that breaks a rule is refused with the reason. */
export function useSaveTeamKit(teamId: number) {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<TeamKitResponse, Error, TeamKits>({
    mutationFn: async (kits) =>
      apiClient(`/api/v1/teams/${teamId}/kit`, { method: 'PUT', token, body: kits }) as Promise<TeamKitResponse>,
    onSuccess: (saved) => {
      qc.setQueryData(['teamKit', token, teamId], saved);
      // The kits a finished or running match was dressed in may be these.
      void qc.invalidateQueries({ queryKey: ['matchAppearance'] });
    },
  });
}

/**
 * KT6 + SN7: what both teams wear in one match. Kits and numbers do not change
 * during a match, so this is asked once and kept; the frames of the match carry
 * none of it.
 */
export function useMatchAppearance(matchId: string | undefined) {
  const { token } = useAuth();

  return useQuery<MatchAppearance>({
    queryKey: ['matchAppearance', token, matchId],
    enabled: Boolean(token && matchId),
    staleTime: Infinity,
    queryFn: async () =>
      apiClient(`/api/v1/teams/matches/${matchId}/appearance`, { token }) as Promise<MatchAppearance>,
  });
}

/** SN6: give a player a number; a taken number is traded with its holder. */
export function useChangeShirtNumber() {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<ShirtNumberChange, Error, { userPlayerId: number; number: number }>({
    mutationFn: async ({ userPlayerId, number }) =>
      apiClient(`/api/v1/players/${userPlayerId}/shirt-number`, {
        method: 'PATCH',
        token,
        body: { number },
      }) as Promise<ShirtNumberChange>,
    onSuccess: (change) => {
      qc.setQueryData<UserPlayerCard[]>(['playerCards', token], (cards) =>
        cards?.map((card) =>
          card.userPlayerId === change.userPlayerId
            ? { ...card, shirtNumber: change.shirtNumber }
            : change.swappedWith && card.userPlayerId === change.swappedWith.userPlayerId
              ? { ...card, shirtNumber: change.swappedWith.shirtNumber }
              : card,
        ),
      );
      void qc.invalidateQueries({ queryKey: ['matchAppearance'] });
    },
  });
}
