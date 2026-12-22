import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../lib/apiClient';
import { useAuth } from './useAuth';
import type { ItemUseResult, ShopPurchaseResult, ShopState } from '../types';

/** logic.md 5.9 SH5: one id per click; a retry of the same click sends the same id. */
export function newShopRequestId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

export function useShop() {
  const { token } = useAuth();
  return useQuery<ShopState, Error>({
    queryKey: ['shop', token],
    queryFn: async () => {
      const payload = (await apiClient('/api/v1/shop', { token })) as ShopState | null;
      return {
        budget: Number(payload?.budget ?? 0),
        items: (payload?.items ?? []).map((item) => ({
          ...item,
          price: Number(item.price ?? 0),
          exp: Number(item.exp ?? 0),
          owned: Number(item.owned ?? 0),
        })),
      };
    },
    enabled: Boolean(token),
  });
}

export function useBuyShopItem() {
  const { token } = useAuth();
  const qc = useQueryClient();
  return useMutation<
    ShopPurchaseResult,
    Error,
    { itemCode: string; quantity: number; requestId: string }
  >({
    mutationFn: async (body) =>
      (await apiClient('/api/v1/shop/buy', { method: 'POST', token, body })) as ShopPurchaseResult,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shop', token] });
      void qc.invalidateQueries({ queryKey: ['session', token] });
    },
  });
}

export function useUseTrainingCard() {
  const { token } = useAuth();
  const qc = useQueryClient();
  return useMutation<
    ItemUseResult,
    Error,
    { itemCode: string; userPlayerId: number; requestId: string }
  >({
    mutationFn: async (body) =>
      (await apiClient('/api/v1/shop/use', { method: 'POST', token, body })) as ItemUseResult,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['shop', token] });
      void qc.invalidateQueries({ queryKey: ['playerCards', token] });
    },
  });
}
