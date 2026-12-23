import { useCallback, useMemo, useState } from 'react';
import { useGachaBanners, useGachaProgress, useGachaRoll } from '@/hooks/useGacha';
import { t } from '@/i18n';
import type { GachaBanner, GachaResult } from '@/types';
import { hapticWarning } from '@/ui';
import { GACHA_SPIN_COST, rollErrorText } from './marketFormat';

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
    // A spin that did not happen must not leave the earlier spin looking like its result: the page
    // drops "Spin result" (that spin stays in the history). The open reveal keeps its card until it closes.
    const refuse = (message: string) => {
      setRollError(message);
      if (!revealOpen) setResult(null);
    };
    // A short-lived notice: the text is taken in the language of the moment the roll was refused.
    if (!userId) {
      refuse(t('market.errorNoAccount'));
      return;
    }
    if (!activeCode) {
      refuse(t('market.errorNoBanner'));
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
      refuse(rollErrorText(err as Error));
    }
  }, [activeCode, mutateAsync, revealOpen, userId]);

  const closeReveal = useCallback(() => {
    setRevealOpen(false);
    // A failed "Spin again" left the earlier card on the stage: it is not the result of the last try.
    if (rollError) setResult(null);
  }, [rollError]);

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
    /** What one spin costs: the figure the server took for the last spin, the known price before any. */
    spinCost: Number(history[0]?.costDeducted) || GACHA_SPIN_COST,
    rollError,
    rolling: rollMutation.isPending,
    rollOnce,
  };
}

export type GachaSession = ReturnType<typeof useGachaSession>;
