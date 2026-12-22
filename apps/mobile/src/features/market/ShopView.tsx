import { useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { UseCardDialog } from '@/components/TrainingCards';
import { newShopRequestId, useBuyShopItem, useShop } from '@/hooks/useShop';
import { formatMoney } from '@/lib/playerProgress';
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
          Giá mỗi thẻ{' '}
          <Txt variant="smallStrong" tone="goldInk">
            {formatMoney(item.price)}
          </Txt>
        </Txt>
        <Txt variant="small" tone="ash">
          Đang có <Txt variant="smallStrong">{item.owned}</Txt>
        </Txt>
      </View>

      <View style={styles.buy}>
        <View accessibilityLabel="Số lượng" style={styles.quantity}>
          <IconButton
            icon="minus"
            size={20}
            label="Bớt một"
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
            label="Thêm một"
            disabled={quantity >= MAX_QUANTITY}
            onPress={() => onQuantity(quantity + 1)}
            style={styles.stepper}
          />
        </View>
        <Txt variant="figure" tone={affordable ? 'goldInk' : 'smoke'} numberOfLines={1} style={styles.total}>
          {formatMoney(total)}
        </Txt>
        <Button
          label="Mua"
          variant="dark"
          accessibilityLabel={`Mua ${quantity} ${item.name} với giá ${formatMoney(total)}`}
          disabled={!affordable || locked}
          loading={buying}
          onPress={onBuy}
        />
      </View>

      {!affordable ? (
        <Txt variant="small" tone="ash">
          Không đủ ngân sách cho số lượng này. Giảm số lượng, hoặc thắng thêm trận để có tiền.
        </Txt>
      ) : null}
      {error ? <Notice tone="error">{error}</Notice> : null}
      {bought ? (
        <Notice tone="ok">
          {bought.repeated
            ? `Lần mua này đã được xử lý trước đó: đang có ${bought.owned} ${item.name}.`
            : `Đã mua ${bought.quantity} ${item.name} (${formatMoney(bought.totalPrice)}). Đang có ${bought.owned} thẻ.`}
        </Notice>
      ) : null}
    </View>
  );
}

/** logic.md 5.9 SH6: catalogue, buying, and the cards you own. */
export function ShopView() {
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

  if (isLoading) return <Loading label="Đang tải shop…" />;

  if (!shop) {
    return (
      <EmptyState
        title="Chưa tải được shop"
        hint={`${error?.message ?? 'Máy chủ chưa trả lời.'} Kiểm tra mạng rồi tải lại.`}
        actionLabel="Tải lại"
        onAction={() => void refetch()}
      />
    );
  }

  return (
    <View style={styles.page}>
      {error ? <Notice tone="error">{error.message} Đang hiện dữ liệu shop cũ.</Notice> : null}

      <View accessibilityLabel="Danh mục" style={styles.section}>
        <Txt variant="h2" accessibilityRole="header">
          Thẻ huấn luyện
        </Txt>
        {items.length === 0 ? (
          <Txt variant="small" tone="ash">
            Shop chưa bán thẻ nào. Quay lại sau khi có hàng mới.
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

      <View accessibilityLabel="Kho thẻ" style={styles.section}>
        <Txt variant="h2" accessibilityRole="header">
          Kho thẻ của bạn
        </Txt>
        {owned.length === 0 ? (
          <Txt variant="small" tone="ash">
            Chưa có thẻ nào. Mua thẻ ở danh mục bên trên.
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
                    Có {item.owned} thẻ, mỗi thẻ +{formatMoney(item.exp)} EXP
                  </Txt>
                </View>
                <Button
                  label="Dùng"
                  variant="quiet"
                  accessibilityLabel={`Dùng ${item.name} cho một cầu thủ`}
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
