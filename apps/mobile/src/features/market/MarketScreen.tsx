import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTeam } from '@/hooks/useTeam';
import { formatMoney, useT, type TKey } from '@/i18n';
import { DOCK_HEIGHT, space } from '@/theme';
import { Screen, ScreenHeader, Segmented, Txt } from '@/ui';
import { GachaReveal } from './GachaReveal';
import { bannerNameOf, GachaRollBar, GachaView } from './GachaView';
import { ShopView } from './ShopView';
import { useGachaSession } from './useGachaSession';

export type MarketTab = 'gacha' | 'shop';

// Gacha and Shop are the same words in both languages.
const TABS: { value: MarketTab; label: string }[] = [
  { value: 'gacha', label: 'Gacha' },
  { value: 'shop', label: 'Shop' },
];

/** Keys, not texts: the hint is read when it is shown. */
const HINTS: Record<MarketTab, TKey> = {
  gacha: 'market.hintGacha',
  shop: 'market.hintShop',
};

/**
 * Gacha and Shop behind one dock tab. `requestedTab` is what the route asked
 * for (`/market?tab=`); without one the screen stays where the manager left it.
 */
export function MarketScreen({ requestedTab }: { requestedTab: MarketTab | null }) {
  const t = useT();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const team = useTeam();
  const gacha = useGachaSession(team.userId);
  const [tab, setTab] = useState<MarketTab>(requestedTab ?? 'gacha');
  const firstFocus = useRef(true);

  useEffect(() => {
    if (requestedTab) setTab(requestedTab);
  }, [requestedTab]);

  // Money moves in matches, and cards are used from the player screen: refresh when coming back.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['session'] });
      void queryClient.invalidateQueries({ queryKey: ['shop'] });
      void queryClient.invalidateQueries({ queryKey: ['gacha-banners'] });
      void queryClient.invalidateQueries({ queryKey: ['gacha-progress'] });
    }, [queryClient]),
  );

  // The address follows the switch, so a later link to the other tab is seen as a change.
  const showTab = useCallback(
    (next: MarketTab) => {
      setTab(next);
      router.setParams({ tab: next });
    },
    [router],
  );
  const rollBar = tab === 'gacha' && gacha.activeBanner ? <GachaRollBar session={gacha} /> : undefined;

  return (
    <Screen
      dock
      bleed
      scroll={false}
      contentStyle={styles.flush}
      header={
        <View>
          <ScreenHeader
            root
            title={t('market.title')}
            hint={t(HINTS[tab])}
            right={
              <View
                accessible
                accessibilityLabel={t('market.budgetA11y', { amount: formatMoney(team.budget) })}
                style={styles.budget}
              >
                <Txt variant="small" tone="ash">
                  {t('market.budget')}
                </Txt>
                <Txt variant="figure" tone="goldInk" numberOfLines={1}>
                  {formatMoney(team.budget)}
                </Txt>
              </View>
            }
          />
          <View style={styles.tabs}>
            <Segmented options={TABS} value={tab} onChange={showTab} />
          </View>
        </View>
      }
      footer={rollBar}
    >
      {/* One scroller per tab: each opens at its own top. */}
      <ScrollView
        key={tab}
        style={styles.fill}
        contentContainerStyle={{
          paddingHorizontal: space.xl,
          paddingBottom: rollBar ? space.xl : DOCK_HEIGHT + insets.bottom + space.xl,
        }}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {tab === 'gacha' ? <GachaView session={gacha} onOpenShop={() => showTab('shop')} /> : <ShopView />}
      </ScrollView>

      <GachaReveal
        visible={gacha.revealOpen}
        result={gacha.result}
        bannerName={gacha.result ? bannerNameOf(gacha.banners, gacha.result.bannerCode) : undefined}
        error={gacha.rollError}
        rolling={gacha.rolling}
        onRollAgain={() => void gacha.rollOnce()}
        onClose={gacha.closeReveal}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  flush: { paddingBottom: 0 },
  fill: { flex: 1 },
  budget: { alignItems: 'flex-end', maxWidth: 150 },
  tabs: { paddingHorizontal: space.xl, paddingBottom: space.sm },
});
