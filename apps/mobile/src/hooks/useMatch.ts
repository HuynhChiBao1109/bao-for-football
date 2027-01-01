import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import { useAuth } from './useAuth';
import type { MatchNextTickResponse, MatchStartResponse, MatchState, Tactics } from '../types';
import { normalizeTacticsResponse } from './useTactics';
import type { PlayerInstructions } from '../lib/playerInstructions';

export function useStartCampaignMatch() {
  const { token } = useAuth();

  return useMutation<MatchStartResponse, Error, { campainMatchId: number | string }>({
    mutationFn: async ({ campainMatchId }) => {
      return apiClient('/api/v1/matches/campaign/start', {
        method: 'POST',
        token,
        body: { campainMatchId },
      }) as Promise<MatchStartResponse>;
    },
  });
}

export function useMatch(matchId: string | undefined) {
  const { token } = useAuth();

  return useQuery<MatchState>({
    queryKey: ['match', token, matchId],
    enabled: Boolean(token && matchId),
    queryFn: async () => {
      return apiClient(`/api/v1/matches/${matchId}`, { token }) as Promise<MatchState>;
    },
  });
}

export function useGetNextMatchTick(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<MatchNextTickResponse, Error>({
    mutationFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      return apiClient(`/api/v1/matches/${matchId}/next-tick`, {
        method: 'POST',
        token,
      }) as Promise<MatchNextTickResponse>;
    },
  });
}

export function useStartAutoMatchTick(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<{ matchId: string; autoTicking: boolean }, Error>({
    mutationFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      return apiClient(`/api/v1/matches/${matchId}/auto-tick/start`, {
        method: 'POST',
        token,
      }) as Promise<{ matchId: string; autoTicking: boolean }>;
    },
  });
}

export function useStopAutoMatchTick(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<{ matchId: string; autoTicking: boolean }, Error>({
    mutationFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      return apiClient(`/api/v1/matches/${matchId}/auto-tick/stop`, {
        method: 'POST',
        token,
      }) as Promise<{ matchId: string; autoTicking: boolean }>;
    },
  });
}

/** logic.md 21.4 TD1, TD3: x1 or x2, for everybody who watches the match; the server says who may choose. */
export function useSetMatchSpeed(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<{ matchId: string; speed: number }, Error, 1 | 2>({
    mutationFn: async (speed) => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      return apiClient(`/api/v1/matches/${matchId}/speed`, {
        method: 'POST',
        token,
        body: { speed },
      }) as Promise<{ matchId: string; speed: number }>;
    },
  });
}

export function useResetMatch(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<MatchState, Error>({
    mutationFn: async () => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      return apiClient(`/api/v1/matches/${matchId}/reset`, {
        method: 'POST',
        token,
      }) as Promise<MatchState>;
    },
  });
}

/** What the server answers to an accepted in-match command (logic.md 7.8 PI9). */
export type MatchInstructionsReceipt = {
  userPlayerId: number;
  instructions: PlayerInstructions | null;
  /** The frame the command takes effect at, or a later one. */
  acceptedFrameId: number | null;
};

/**
 * logic.md 7.8 PI9 / IU5: replaces every instruction of one player on the pitch
 * from the next tick (null clears them); the team's saved instructions stay as
 * they are. A refusal is thrown with the server's reason as its message and
 * the HTTP status in `status` (429: one command per five ticks).
 */
export function useUpdateMatchInstructions(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<
    MatchInstructionsReceipt,
    Error & { status?: number },
    { userPlayerId: number; instructions: PlayerInstructions | null }
  >({
    mutationFn: async ({ userPlayerId, instructions }) => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      const receipt = await apiClient(`/api/v1/matches/${matchId}/instructions`, {
        method: 'PATCH',
        token,
        body: { userPlayerId, instructions },
      });
      const acceptedFrameId = Number(receipt?.acceptedFrameId);
      return {
        userPlayerId,
        instructions,
        acceptedFrameId: Number.isFinite(acceptedFrameId) ? acceptedFrameId : null,
      };
    },
  });
}

export function useUpdateMatchTactics(matchId: string | undefined) {
  const { token } = useAuth();
  const queryClient = useQueryClient();

  return useMutation<Tactics & { teamId: number; side: 'home' | 'away' }, Error, Tactics>({
    mutationFn: async (tactics) => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      const payload = await apiClient(`/api/v1/matches/${matchId}/tactics`, {
        method: 'PATCH',
        token,
        body: {
          mentality: tactics.mentality,
          defensiveWidth: tactics.defensiveWidth,
          defensiveDepth: tactics.defensiveDepth,
          buildUpPlay: tactics.buildUpPlay,
          chanceCreation: tactics.chanceCreation,
          attackingWidth: tactics.attackingWidth,
          playersInBox: tactics.playersInBox,
          corners: tactics.corners,
          freeKicks: tactics.freeKicks,
          playStyle: tactics.playStyle ?? null,
        },
      });

      return {
        ...normalizeTacticsResponse({ ...tactics, ...payload }),
        teamId: Number(payload.teamId),
        side: payload.side === 'away' ? 'away' : 'home',
      };
    },
    onSuccess: (updated) => {
      queryClient.setQueryData(['tactics', `team-${updated.teamId}`], updated);
      void queryClient.invalidateQueries({ queryKey: ['match', token, matchId] });
    },
  });
}

/** A substitution order: one player off and one on, or the assistant switch (logic.md 7.9 LA5). */
export type MatchSubstitutionOrder =
  | { offUserPlayerId: number; onUserPlayerId: number }
  | { assistant: boolean };

/** What the server answers to an accepted substitution command (logic.md 7.9 LA). */
export type MatchSubstitutionReceipt = {
  commandId: string;
  /** The frame that came next when the order was accepted; it is applied there or at a later dead ball. */
  acceptedFrameId: number | null;
  /** LA3: waiting orders this one replaced (they named the same player, TN7). */
  replacedCommandIds: string[];
};

/**
 * logic.md 7.9 LA: one pair for the next dead ball, or the assistant switched
 * on or off. A refusal is thrown with the server's words as its message and
 * the HTTP status in `status`; the reason code itself only comes over the
 * socket (lib/substitutions.ts finds it from the words).
 */
export function useSubmitMatchSubstitution(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<MatchSubstitutionReceipt, Error & { status?: number }, MatchSubstitutionOrder>({
    mutationFn: async (order) => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      const receipt = await apiClient(`/api/v1/matches/${matchId}/substitutions`, {
        method: 'POST',
        token,
        body: order,
      });
      const acceptedFrameId = Number(receipt?.acceptedFrameId);
      return {
        commandId: String(receipt?.commandId ?? ''),
        acceptedFrameId: Number.isFinite(acceptedFrameId) ? acceptedFrameId : null,
        replacedCommandIds: Array.isArray(receipt?.replacedCommandIds)
          ? receipt.replacedCommandIds.map((id: unknown) => String(id))
          : [],
      };
    },
  });
}

/**
 * logic.md 7.9 LA3: takes back a substitution that still waits for a dead
 * ball. One that was already made (or dropped) is refused: `command_not_found`.
 */
export function useCancelMatchCommand(matchId: string | undefined) {
  const { token } = useAuth();

  return useMutation<{ commandId: string }, Error & { status?: number }, string>({
    mutationFn: async (commandId) => {
      if (!matchId) {
        throw new Error('Missing match id');
      }

      await apiClient(`/api/v1/matches/${matchId}/commands/${encodeURIComponent(commandId)}`, {
        method: 'DELETE',
        token,
      });
      return { commandId };
    },
  });
}
