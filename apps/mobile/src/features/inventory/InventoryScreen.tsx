import { useQueryClient } from '@tanstack/react-query';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { UseCardDialog } from '@/components/TrainingCards';
import { useShop } from '@/hooks/useShop';
import { formatMoney, useT } from '@/i18n';
import { color, glow, radius, space, type ColorName } from '@/theme';
import type { ShopItem } from '@/types';
import { Button, EmptyState, Enter, hapticTap, Icon, Loading, Notice, Screen, ScreenHeader, Txt } from '@/ui';

const COLUMNS = 3;
/** A bag shows its free places too: at least this many. */
const MIN_SLOTS = 9;

/** The metal of a training card, by the last letter of its code (shop.catalogue.ts on the server). */
function metalOf(item: ShopItem): ColorName {
  if (item.code.endsWith('_l')) return 'gold';
  return item.code.endsWith('_m') ? 'frost' : 'bronze';
}

function ItemSlot({ item, selected, onSelect }: { item: ShopItem; selected: boolean; onSelect: (code: string) => void }) {
  const t = useT();
  const metal = metalOf(item);
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={t('inventory.itemA11y', { name: item.name, count: item.owned })}
      onPress={() => {
        hapticTap();
        onSelect(item.code);
      }}
      style={({ pressed }) => [
        styles.slot,
        styles.slotFull,
        selected ? styles.slotSelected : null,
        pressed ? styles.slotPressed : null,
      ]}
    >
      <Icon name="cards" size={46} tone={metal} />
      <View style={[styles.metal, { backgroundColor: color[metal] }]} />
      <View style={styles.count}>
        <Txt variant="figureSm" tone="white">
          ×{item.owned}
        </Txt>
      </View>
    </Pressable>
  );
}

/** The bag: everything the club owns and can use. What it can buy is in the Shop (logic.md 5.9 SH6). */
export function InventoryScreen() {
  const t = useT();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { data: shop, isLoading, error, refetch } = useShop();
  const [selectedCode, setSelectedCode] = useState<string | null>(null);
  const [usingItem, setUsingItem] = useState<ShopItem | null>(null);
  const firstFocus = useRef(true);

  // Cards are won in matches and used on the player screen: refresh when coming back.
  useFocusEffect(
    useCallback(() => {
      if (firstFocus.current) {
        firstFocus.current = false;
        return;
      }
      void queryClient.invalidateQueries({ queryKey: ['shop'] });
    }, [queryClient]),
  );

  const owned = (shop?.items ?? []).filter((item) => item.owned > 0);
  const selected = owned.find((item) => item.code === selectedCode) ?? owned[0] ?? null;
  const places = Math.max(MIN_SLOTS, Math.ceil(owned.length / COLUMNS) * COLUMNS);
  const openShop = () => router.push({ pathname: '/market', params: { tab: 'shop' } });

  return (
    <Screen
      dock
      header={<ScreenHeader root title={t('inventory.title')} hint={t('inventory.hint')} />}
      footer={
        selected ? (
          <View style={styles.detail}>
            <View>
              <Txt variant="h3" numberOfLines={1}>
                {selected.name}
              </Txt>
              <Txt variant="smallStrong" tone="cyanInk">
                {t('inventory.exp', { exp: formatMoney(selected.exp) })}
              </Txt>
              {selected.description ? (
                <Txt variant="small" tone="ash" numberOfLines={2}>
                  {selected.description}
                </Txt>
              ) : null}
            </View>
            <View style={styles.actions}>
              <Button label={t('inventory.buyMore')} variant="quiet" size="lg" onPress={openShop} />
              <Button
                label={t('market.use')}
                size="lg"
                accessibilityLabel={t('market.useA11y', { name: selected.name })}
                onPress={() => setUsingItem(selected)}
                style={styles.grow}
              />
            </View>
          </View>
        ) : undefined
      }
    >
      {isLoading ? (
        <Loading label={t('inventory.loading')} />
      ) : !shop ? (
        <EmptyState
          title={t('inventory.loadFailed')}
          hint={t('common.errorThenReload', { message: error?.message ?? t('market.serverSilent') })}
          actionLabel={t('common.reload')}
          onAction={() => void refetch()}
        />
      ) : owned.length === 0 ? (
        <EmptyState
          title={t('inventory.emptyTitle')}
          hint={t('inventory.emptyHint')}
          actionLabel={t('inventory.openShop')}
          onAction={openShop}
        />
      ) : (
        <View style={styles.page}>
          {error ? <Notice tone="error">{t('inventory.stale', { message: error.message })}</Notice> : null}
          <View accessibilityRole="radiogroup" accessibilityLabel={t('inventory.gridA11y')} style={styles.grid}>
            {Array.from({ length: places }, (_, index) => {
              const item = owned[index];
              return (
                <View key={item?.code ?? `free-${index}`} style={styles.place}>
                  {item ? (
                    <Enter from="pop" delay={index * 60}>
                      <ItemSlot item={item} selected={item.code === selected?.code} onSelect={setSelectedCode} />
                    </Enter>
                  ) : (
                    <View style={styles.slot} />
                  )}
                </View>
              );
            })}
          </View>
        </View>
      )}

      {usingItem ? <UseCardDialog item={usingItem} onClose={() => setUsingItem(null)} /> : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.lg, paddingTop: space.sm },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -space.xs },
  place: { width: `${100 / COLUMNS}%`, padding: space.xs },
  slot: {
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.blueWash,
    overflow: 'hidden',
  },
  slotFull: { backgroundColor: color.mist, borderColor: color.line },
  slotSelected: { backgroundColor: color.blueWash, borderColor: color.cyan, boxShadow: glow.cyan },
  slotPressed: { backgroundColor: color.fog },
  // The foot of the slot is in the metal of the card.
  metal: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 4 },
  count: {
    position: 'absolute',
    right: 0,
    top: 0,
    minWidth: 30,
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderBottomLeftRadius: radius.md,
    backgroundColor: color.deep,
  },
  detail: { gap: space.md },
  actions: { flexDirection: 'row', gap: space.md },
  grow: { flex: 1 },
});
