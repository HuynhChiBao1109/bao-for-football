/**
 * logic.md 5.9 SH1: what the shop sells. Items live in code, keyed by a string
 * code (the database stores the code, never an ENUM), so a new item is one new
 * entry here plus, for a new item type, one branch where items are used.
 */

export type ShopItemType = "training_card";

export type ShopItem = {
  code: string;
  type: ShopItemType;
  name: string;
  description: string;
  /** Price in team budget (the same money gacha rolls cost). */
  price: number;
  /** training_card: EXP the card gives one owned player. */
  exp: number;
  /** Order in the shop. */
  sortOrder: number;
};

export const SHOP_BALANCE = Object.freeze({
  /** SH3: most items one purchase may buy. */
  maxQuantityPerPurchase: 20,
  /** SH5: longest request id the client may send. */
  maxRequestIdLength: 64,
});

export const SHOP_ITEMS: readonly ShopItem[] = Object.freeze([
  {
    code: "training_card_s",
    type: "training_card",
    name: "Thẻ huấn luyện Đồng",
    description: "Cộng 100 EXP cho một cầu thủ, khoảng một trận rưỡi đá chính.",
    price: 2_000_000,
    exp: 100,
    sortOrder: 1,
  },
  {
    code: "training_card_m",
    type: "training_card",
    name: "Thẻ huấn luyện Bạc",
    description: "Cộng 300 EXP cho một cầu thủ.",
    price: 5_500_000,
    exp: 300,
    sortOrder: 2,
  },
  {
    code: "training_card_l",
    type: "training_card",
    name: "Thẻ huấn luyện Vàng",
    description: "Cộng 1 000 EXP cho một cầu thủ.",
    price: 16_000_000,
    exp: 1_000,
    sortOrder: 3,
  },
]);

export function findShopItem(code: string | null | undefined): ShopItem | null {
  const key = String(code ?? "").trim();
  return SHOP_ITEMS.find((item) => item.code === key) ?? null;
}
