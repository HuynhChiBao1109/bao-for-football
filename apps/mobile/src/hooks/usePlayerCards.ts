import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import { useAuth } from './useAuth';
import type { PlayerMatchTotals, UserPlayerCard } from '../types';
import { DEFAULT_STATS, STAT_KEYS } from '../lib/constants';
import { emitTutorialSignal } from '../tutorial/tutorialSignals';

function toNumber(value: unknown): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) ? parsed : 0;
}

function normalizeStats(input: unknown) {
  const source = (input ?? {}) as Record<string, unknown>;
  return STAT_KEYS.reduce((acc, key) => ({ ...acc, [key]: toNumber(source[key]) }), {
    ...DEFAULT_STATS,
  });
}

function normalizeMatchTotals(input: unknown): PlayerMatchTotals {
  const source = (input ?? {}) as Record<string, unknown>;
  return {
    matches: toNumber(source.matches),
    goals: toNumber(source.goals),
    assists: toNumber(source.assists),
    passes: toNumber(source.passes),
    passesCompleted: toNumber(source.passesCompleted),
    dribbles: toNumber(source.dribbles),
  };
}

function normalizePlayerCard(input: unknown): UserPlayerCard {
  const card = (input ?? {}) as Record<string, unknown>;
  const baseStats = normalizeStats(card.baseStats);
  const bonusStats = normalizeStats(card.bonusStats);
  const totalStats =
    card.totalStats && typeof card.totalStats === 'object'
      ? normalizeStats(card.totalStats)
      : STAT_KEYS.reduce(
          (acc, key) => ({ ...acc, [key]: toNumber(baseStats[key]) + toNumber(bonusStats[key]) }),
          { ...DEFAULT_STATS },
        );

  return {
    ...(card as UserPlayerCard),
    userPlayerId: toNumber(card.userPlayerId),
    templateId: toNumber(card.templateId ?? card.playerTemplateId),
    level: Math.max(1, toNumber(card.level)),
    maxLevel: toNumber(card.maxLevel) || 30,
    currentExp: toNumber(card.currentExp ?? card.exp),
    expToNextLevel: toNumber(card.expToNextLevel),
    totalExp: toNumber(card.totalExp),
    currentPoints: toNumber(card.currentPoints),
    baseStats,
    bonusStats,
    growthStats: normalizeStats(card.growthStats),
    totalStats,
    shirtNumber: toNumber(card.shirtNumber) || null,
    matchTotals: normalizeMatchTotals(card.matchTotals),
    positions: Array.isArray(card.positions)
      ? card.positions.map((item) => ({
          position: String((item as Record<string, unknown>)?.position ?? ''),
          effect: toNumber((item as Record<string, unknown>)?.effect ?? 1),
        }))
      : [],
  };
}

export function usePlayerCards() {
  const { token } = useAuth();

  return useQuery<UserPlayerCard[]>({
    queryKey: ['playerCards', token],
    queryFn: async () => {
      const payload = await apiClient('/api/v1/players', { token });
      return Array.isArray(payload) ? payload.map((item) => normalizePlayerCard(item)) : [];
    },
    enabled: Boolean(token),
  });
}

/** logic.md 5.8 G7: spends points on one player: engine stat → points. */
export function useAllocateStats() {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<UserPlayerCard, Error, { playerId: number; spend: Record<string, number> }>({
    mutationFn: async ({ playerId, spend }) => {
      const payload = await apiClient(`/api/v1/players/${playerId}/allocate`, {
        method: 'POST',
        token,
        body: spend,
      });
      return normalizePlayerCard(payload);
    },
    onSuccess: (updated) => {
      qc.setQueryData<UserPlayerCard[]>(
        ['playerCards', token],
        (prev) =>
          prev?.map((card) => (card.userPlayerId === updated.userPlayerId ? updated : card)) ?? [],
      );
      emitTutorialSignal('stats-upgraded');
    },
  });
}

/** logic.md 5.8 G9: the auto spread of every free point of the squad. */
export function useAutoAllocate() {
  const { token } = useAuth();
  const qc = useQueryClient();

  return useMutation<{ players: number; points: number }, Error, void>({
    mutationFn: async () =>
      apiClient('/api/v1/players/auto-allocate', { method: 'POST', token }) as Promise<{
        players: number;
        points: number;
      }>,
    onSuccess: async () => {
      emitTutorialSignal('stats-upgraded');
      await qc.invalidateQueries({ queryKey: ['playerCards', token] });
    },
  });
}
