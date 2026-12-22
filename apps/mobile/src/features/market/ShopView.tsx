import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { UseCardDialog } from '@/components/TrainingCards';
import { newShopRequestId, useBuyShopItem, useShop } from '@/hooks/useShop';
import { formatMoney, useT } from '@/i18n';
import { color, radius, space } from '@/theme';
import type { ShopItem, ShopPurchaseResult } from '@/types';
import { Button, EmptyState, hapticSuccess, hapticWarning, IconButton, Loading, Notice, Txt } from '@/ui';

const MAX_QUANTITY = 20;

type CatalogueRowProps = {
  item: ShopItem;
  quantity: number;
  budget: number;
  /** Another purchase is on its way: no second one until it answers. */
  locked: boolean;
  buying: boolean;
  error: string;
  bought: ShopPurchaseResult | null;
  onQuantity: (value: number) => void;
  onBuy: () => void;
};

function CatalogueRow({ item, quantity, budget, locked, buying, error, bought, onQuantity, onBuy }: CatalogueRowProps) {
  const t = useT();
  const total = item.price * quantity;
  const affordable = total <= budget;

  return (
    <View style={styles.item}>
      <View style={styles.itemHead}>
        <Txt variant="title" numberOfLines={2} style={styles.itemName}>
          {item.name}
        </Txt>
        <Txt variant="figure">+{formatMoney(item.exp)} EXP</Txt>
      </View>
      {item.description ? (
        <Txt variant="small" tone="ash">
          {item.description}
        </Txt>
      ) : null}
      <View style={styles.itemFacts}>
        <Txt variant="small" tone="ash">
          {t('market.pricePerCard')}{' '}
          <Txt variant="smallStrong" tone="goldInk">
            {formatMoney(item.price)}
          </Txt>
        </Txt>
        <Txt variant="small" tone="ash">
          {t('market.owned')} <Txt variant="smallStrong">{item.owned}</Txt>
        </Txt>
      </View>

      <View style={styles.buy}>
        <View accessibilityLabel={t('market.quantityA11y')} style={styles.quantity}>
          <IconButton
            icon="minus"
            size={20}
            label={t('market.quantityLessA11y')}
            disabled={quantity <= 1}
            onPress={() => onQuantity(quantity - 1)}
            style={styles.stepper}
          />
          <Txt variant="figure" center accessibilityLiveRegion="polite" style={styles.quantityValue}>
            {quantity}
          </Txt>
          <IconButton
            icon="plus"
            size={20}
            label={t('market.quantityMoreA11y')}
            disabled={quantity >= MAX_QUANTITY}
            onPress={() => onQuantity(quantity + 1)}
            style={styles.stepper}
          />
        </View>
        <Txt variant="figure" tone={affordable ? 'goldInk' : 'smoke'} numberOfLines={1} style={styles.total}>
          {formatMoney(total)}
        </Txt>
        <Button
          label={t('market.buy')}
          variant="dark"
          accessibilityLabel={t('market.buyA11y', { quantity, name: item.name, price: formatMoney(total) })}
          disabled={!affordable || locked}
          loading={buying}
          onPress={onBuy}
        />
      </View>

      {!affordable ? (
        <Txt variant="small" tone="ash">
          {t('market.cannotAfford')}
        </Txt>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {bought ? (
        <Notice tone="ok">
          {bought.repeated
            ? t('market.boughtRepeated', { owned: bought.owned, name: item.name })
            : t('market.bought', {
                quantity: bought.quantity,
                name: item.name,
                price: formatMoney(bought.totalPrice),
                count: bought.owned,
              })}
        </Notice>
      ) : null}
    </View>
  );
}

/** logic.md 5.9 SH6: catalogue, buying, and the cards you own. */
export function ShopView() {
  const t = useT();
  const { data: shop, isLoading, error, refetch } = useShop();
  const buy = useBuyShopItem();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [bought, setBought] = useState<{ code: string; result: ShopPurchaseResult } | null>(null);
  const [buyError, setBuyError] = useState<{ code: string; text: string } | null>(null);
  const [usingItem, setUsingItem] = useState<ShopItem | null>(null);
  // SH5: a retry of the same press (same item and quantity) sends the same id.
  const intentIds = useRef(new Map<string, string>());

  const budget = Number(shop?.budget ?? 0);
  const items = shop?.items ?? [];
  const owned = items.filter((item) => item.owned > 0);

  function quantityOf(code: string) {
    return quantities[code] ?? 1;
  }

  function setQuantity(code: string, value: number) {
    setQuantities((prev) => ({ ...prev, [code]: Math.min(MAX_QUANTITY, Math.max(1, value)) }));
  }

  async function purchase(item: ShopItem) {
    const quantity = quantityOf(item.code);
    const key = `${item.code}:${quantity}`;
    const requestId = intentIds.current.get(key) ?? newShopRequestId();
    intentIds.current.set(key, requestId);
    setBuyError(null);
    setBought(null);
    try {
      const result = await buy.mutateAsync({ itemCode: item.code, quantity, requestId });
      intentIds.current.delete(key);
      setBought({ code: item.code, result });
      hapticSuccess();
    } catch (err) {
      hapticWarning();
      setBuyError({ code: item.code, text: (err as Error).message });
    }
  }

  if (isLoading) return <Loading label={t('market.shopLoading')} />;

  if (!shop) {
    return (
      <EmptyState
        title={t('market.shopLoadFailed')}
        hint={t('common.errorThenReload', { message: error?.message ?? t('market.serverSilent') })}
        actionLabel={t('common.reload')}
        onAction={() => void refetch()}
      />
    );
  }

  return (
    <View style={styles.page}>
      {error ? <Notice tone="error">{t('market.shopStale', { message: error.message })}</Notice> : null}

      <View accessibilityLabel={t('market.catalogueA11y')} style={styles.section}>
        <Txt variant="h2" accessibilityRole="header">
          {t('market.trainingCards')}
        </Txt>
        {items.length === 0 ? (
          <Txt variant="small" tone="ash">
            {t('market.catalogueEmpty')}
          </Txt>
        ) : (
          <View>
            {items.map((item) => (
              <CatalogueRow
                key={item.code}
                item={item}
                quantity={quantityOf(item.code)}
                budget={budget}
                locked={buy.isPending}
                buying={buy.isPending && buy.variables?.itemCode === item.code}
                error={buyError?.code === item.code ? buyError.text : ''}
                bought={bought?.code === item.code ? bought.result : null}
                onQuantity={(value) => setQuantity(item.code, value)}
                onBuy={() => void purchase(item)}
              />
            ))}
          </View>
        )}
      </View>

      <View accessibilityLabel={t('market.inventoryA11y')} style={styles.section}>
        <Txt variant="h2" accessibilityRole="header">
          {t('market.inventoryTitle')}
        </Txt>
        {owned.length === 0 ? (
          <Txt variant="small" tone="ash">
            {t('market.inventoryEmpty')}
          </Txt>
        ) : (
          <View>
            {owned.map((item) => (
              <View key={item.code} style={styles.owned}>
                <View style={styles.ownedText}>
                  <Txt variant="bodyStrong" numberOfLines={1}>
                    {item.name}
                  </Txt>
                  <Txt variant="small" tone="ash">
                    {t('market.ownedLine', { count: item.owned, exp: formatMoney(item.exp) })}
                  </Txt>
                </View>
                <Button
                  label={t('market.use')}
                  variant="quiet"
                  accessibilityLabel={t('market.useA11y', { name: item.name })}
                  onPress={() => setUsingItem(item)}
                />
              </View>
            ))}
          </View>
        )}
      </View>

      {usingItem ? <UseCardDialog item={usingItem} onClose={() => setUsingItem(null)} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { gap: space.xxl, paddingTop: space.lg },
  section: { gap: space.md },
  item: { gap: space.sm, paddingVertical: space.lg, borderTopWidth: 1, borderTopColor: color.line },
  itemHead: { flexDirection: 'row', alignItems: 'baseline', gap: space.md },
  itemName: { flex: 1 },
  itemFacts: { flexDirection: 'row', justifyContent: 'space-between', gap: space.md },
  buy: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingTop: space.xs },
  quantity: { flexDirection: 'row', alignItems: 'center' },
  quantityValue: { width: 40 },
  stepper: { backgroundColor: color.fog, borderRadius: radius.sm },
  total: { flex: 1, textAlign: 'right' },
  owned: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 64,
    borderTopWidth: 1,
    borderTopColor: color.line,
  },
  ownedText: { flex: 1, gap: 1 },
});
