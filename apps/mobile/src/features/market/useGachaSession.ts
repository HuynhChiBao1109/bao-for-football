import { useCallback, useMemo, useState } from 'react';
import { useGachaBanners, useGachaProgress, useGachaRoll } from '@/hooks/useGacha';
import type { GachaBanner, GachaResult } from '@/types';
import { hapticWarning } from '@/ui';
import { rollErrorText } from './marketFormat';

const HISTORY_LIMIT = 10;

/**
 * Everything the gacha tab remembers while the app is open: the chosen
 * banner, the last result and the rolls of this session. It lives above the
 * Gacha / Shop switch so flipping tabs does not lose the history.
 */
export function useGachaSession(userId: number) {
  const bannersQuery = useGachaBanners();
  const rollMutation = useGachaRoll();
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [result, setResult] = useState<GachaResult | null>(null);
  const [revealOpen, setRevealOpen] = useState(false);
  const [history, setHistory] = useState<GachaResult[]>([]);
  const [rollError, setRollError] = useState('');

  const banners = useMemo<GachaBanner[]>(
    () => (Array.isArray(bannersQuery.data) ? bannersQuery.data : []),
    [bannersQuery.data],
  );
  const activeBanner = banners.find((banner) => banner.id === selectedId) ?? banners[0] ?? null;
  const progressQuery = useGachaProgress(activeBanner?.bannerCode ?? null);
  const progress = progressQuery.data;

  const selectBanner = useCallback((banner: GachaBanner) => {
    setSelectedId(banner.id);
    setResult(null);
    setRollError('');
  }, []);

  const { mutateAsync } = rollMutation;
  const activeCode = activeBanner?.bannerCode ?? null;
  const rollOnce = useCallback(async () => {
    if (!userId) {
      setRollError('Chưa tải được tài khoản. Đợi vài giây rồi quay lại.');
      return;
    }
    if (!activeCode) {
      setRollError('Chọn một banner trước khi quay.');
      return;
    }
    setRollError('');
    try {
      const data = await mutateAsync({ userId, bannerCode: activeCode });
      setResult(data);
      setHistory((prev) => [data, ...prev].slice(0, HISTORY_LIMIT));
      setRevealOpen(true);
    } catch (err) {
      hapticWarning();
      setRollError(rollErrorText(err as Error));
    }
  }, [activeCode, mutateAsync, userId]);

  const closeReveal = useCallback(() => setRevealOpen(false), []);

  return {
    banners,
    bannersLoading: bannersQuery.isLoading,
    bannersError: bannersQuery.error,
    refetchBanners: bannersQuery.refetch,
    activeBanner,
    selectBanner,
    totalRolls: Number(progress?.totalRolls ?? 0),
    /** Rolls since the last special card. */
    pity: Number(progress?.rollsSinceSpecial ?? progress?.rollsSinceLastSpecial ?? 0),
    result,
    revealOpen,
    closeReveal,
    history,
    rollError,
    rolling: rollMutation.isPending,
    rollOnce,
  };
}

export type GachaSession = ReturnType<typeof useGachaSession>;
