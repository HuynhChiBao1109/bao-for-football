import { useRef, useState } from 'react';
import { newShopRequestId, useBuyShopItem, useShop } from '../hooks/useShop';
import { UseCardDialog } from '../components/shop/TrainingCards';
import { formatMoney } from '../lib/playerProgress';
import type { ShopItem, ShopPurchaseResult } from '../types';

const MAX_QUANTITY = 20;

/** logic.md 5.9 SH6: catalogue, budget, buying, and the cards you own. */
export function ShopPage() {
  const { data: shop, isLoading, error } = useShop();
  const buy = useBuyShopItem();
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [bought, setBought] = useState<{ item: ShopItem; result: ShopPurchaseResult } | null>(null);
  const [buyError, setBuyError] = useState('');
  const [usingItem, setUsingItem] = useState<ShopItem | null>(null);
  // SH5: a retry of the same click (same item and quantity) sends the same id.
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
    setBuyError('');
    setBought(null);
    try {
      const result = await buy.mutateAsync({ itemCode: item.code, quantity, requestId });
      intentIds.current.delete(key);
      setBought({ item, result });
    } catch (err) {
      setBuyError((err as Error).message);
    }
  }

  return (
    <div className="space-y-6">
      <section className="game-panel game-panel--accent overflow-hidden p-5 sm:p-6">
        <div className="game-panel__content flex flex-wrap items-end justify-between gap-4">
          <div>
            <h2 className="game-title text-4xl font-bold text-white">Shop</h2>
            <p className="game-copy mt-2 max-w-2xl text-base">
              Mua thẻ huấn luyện bằng ngân sách đội, rồi dùng để cộng EXP cho cầu thủ.
            </p>
          </div>
          <div className="text-right">
            <p className="text-sm font-semibold text-slate-400">Ngân sách</p>
            <p className="game-title text-3xl font-bold text-[var(--rl-gold)]">{formatMoney(budget)}</p>
          </div>
        </div>
      </section>

      {isLoading && <div className="game-notice game-notice--muted">Đang tải shop...</div>}
      {error && <div className="game-notice game-notice--error">{error.message}</div>}
      {buyError && <div className="game-notice game-notice--error">{buyError}</div>}
      {bought && (
        <div className="game-notice game-notice--success" role="status">
          {bought.result.repeated
            ? `Lần mua này đã được xử lý trước đó: đang có ${bought.result.owned} ${bought.item.name}.`
            : `Đã mua ${bought.result.quantity} ${bought.item.name} (${formatMoney(bought.result.totalPrice)}). Đang có ${bought.result.owned} thẻ.`}
        </div>
      )}

      <section aria-label="Danh mục">
        <h3 className="mb-3 text-lg font-semibold text-slate-200">Thẻ huấn luyện</h3>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => {
            const quantity = quantityOf(item.code);
            const total = item.price * quantity;
            const affordable = total <= budget;
            return (
              <article key={item.code} className="game-panel p-4">
                <div className="game-panel__content space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-lg font-semibold text-white">{item.name}</h4>
                    <span className="game-chip">+{item.exp} EXP</span>
                  </div>
                  <p className="text-sm text-slate-400">{item.description}</p>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-slate-400">Giá</span>
                    <strong className="text-[var(--rl-gold)]">{formatMoney(item.price)}</strong>
                  </div>
                  <div className="flex items-baseline justify-between gap-2 text-sm">
                    <span className="text-slate-400">Đang có</span>
                    <strong className="text-slate-100">{item.owned}</strong>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-1" role="group" aria-label="Số lượng">
                      <button
                        type="button"
                        className="game-button-ghost min-h-10 min-w-10"
                        aria-label="Bớt một"
                        disabled={quantity <= 1}
                        onClick={() => setQuantity(item.code, quantity - 1)}
                      >
                        −
                      </button>
                      <span className="w-8 text-center font-semibold text-slate-100" aria-live="polite">
                        {quantity}
                      </span>
                      <button
                        type="button"
                        className="game-button-ghost min-h-10 min-w-10"
                        aria-label="Thêm một"
                        disabled={quantity >= MAX_QUANTITY}
                        onClick={() => setQuantity(item.code, quantity + 1)}
                      >
                        +
                      </button>
                    </div>
                    <button
                      type="button"
                      className="game-button-secondary min-h-10 flex-1 px-3"
                      disabled={!affordable || buy.isPending}
                      onClick={() => void purchase(item)}
                    >
                      Mua · {formatMoney(total)}
                    </button>
                  </div>
                  {!affordable && (
                    <p className="text-xs text-slate-400">Không đủ ngân sách cho số lượng này.</p>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>

      <section aria-label="Kho thẻ">
        <h3 className="mb-3 text-lg font-semibold text-slate-200">Kho thẻ của bạn</h3>
        {owned.length === 0 ? (
          <div className="game-notice game-notice--muted">Chưa có thẻ nào. Mua thẻ ở danh mục bên trên.</div>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {owned.map((item) => (
              <li key={item.code} className="game-panel p-4">
                <div className="game-panel__content flex items-center justify-between gap-3">
                  <span className="text-slate-100">
                    <strong>{item.name}</strong>
                    <small className="block text-slate-400">
                      ×{item.owned} · +{item.exp} EXP mỗi thẻ
                    </small>
                  </span>
                  <button
                    type="button"
                    className="game-button-secondary min-h-10 px-4"
                    onClick={() => setUsingItem(item)}
                  >
                    Dùng
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {usingItem && <UseCardDialog item={usingItem} onClose={() => setUsingItem(null)} />}
    </div>
  );
}
